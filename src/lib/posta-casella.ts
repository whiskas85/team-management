import { ImapFlow, type MessageAddressObject, type MessageStructureObject } from 'imapflow';
import nodemailer from 'nodemailer';
import MailComposer from 'nodemailer/lib/mail-composer';
import type { AccessoCasella, CasellaPosta, DominioPosta } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { prisma } from './db';
import { decifra } from './segreti';

/**
 * Le caselle del dominio della squadra, lette e usate dal gestionale.
 *
 * Le email **restano sul server di posta**: qui non se ne salva nessuna. Si
 * legge via IMAP quando si apre la pagina, si manda via SMTP con la casella di
 * chi scrive. Nel database ci sono solo le credenziali, cifrate.
 *
 * Un account è della squadra, e lo usa chi l'admin ha scelto: ogni lettura
 * passa da `miaCasella`, che cerca **fra quelli assegnati alla persona**. Non
 * c'è un permesso per leggere la posta di un altro, nemmeno per l'admin.
 */

export type Casella = CasellaPosta & {
  dominio: DominioPosta;
  mittente: { email: string } | null;
};
/** Un account visto da chi lo usa: cosa può farci, la sua firma, i suoi avvisi. */
export type MiaCasella = Casella & { accesso: AccessoCasella };
type Accesso = { email: string; utente?: string | null; password: string; dominio: DominioPosta };

export const CON_SERVER = {
  dominio: true,
  mittente: { select: { email: true } },
} as const;

/** Gli account assegnati a una persona, quelli da leggere per primi. */
export async function mieCaselle(userId: string): Promise<MiaCasella[]> {
  const accessi = await prisma.accessoCasella.findMany({
    where: { userId },
    include: { casella: { include: CON_SERVER } },
    orderBy: [{ leggere: 'desc' }, { casella: { creatoIl: 'asc' } }],
  });
  return accessi.map(({ casella, ...accesso }) => ({ ...casella, accesso }));
}

/** Uno dei suoi account, solo se può farci quella cosa. */
export async function miaCasella(
  userId: string,
  id: string,
  per: 'leggere' | 'mandare',
): Promise<MiaCasella | null> {
  const c = (await mieCaselle(userId)).find((x) => x.id === id);
  return c && (per === 'mandare' || c.accesso.leggere) ? c : null;
}

// ------------------------------------------------------------ collegamento

/** Il server ha rifiutato la password: riprovare non serve, va riscritta. */
export class PasswordRifiutata extends Error {
  constructor() {
    super('Il server non accetta più la password di questa casella: riscrivila in «Le mie email».');
  }
}

/** Assegnata, ma la password non l'ha ancora messa nessuno. */
class DaCollegare extends Error {
  constructor() {
    super('Questo account non è ancora collegato: manca la password.');
  }
}

const apri = (a: Accesso) => {
  const c = new ImapFlow({
    host: a.dominio.imapHost,
    port: a.dominio.imapPorta,
    secure: a.dominio.imapPorta === 993,
    // fuori dalla 993 si passa a TLS dopo il saluto: se non c'è, ci si ferma
    ...(a.dominio.imapPorta === 993 ? {} : { doSTARTTLS: true }),
    auth: { user: a.utente ?? a.email, pass: a.password },
    logger: false,
    disableAutoIdle: true,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 90_000,
  });
  // senza un ascoltatore, un collegamento caduto fermerebbe il server
  c.on('error', () => {});
  return c;
};

/** Rifiutata davvero: un guasto passeggero del server non è una password sbagliata. */
const rifiutata = (e: unknown) => {
  const x = e as { authenticationFailed?: boolean; serverResponseCode?: string };
  return (
    !!x?.authenticationFailed &&
    !['UNAVAILABLE', 'INUSE', 'LIMIT', 'SERVERBUG', 'CONTACTADMIN'].includes(
      x.serverResponseCode ?? '',
    )
  );
};

/**
 * I «no» di fila per casella. Qualche server risponde così anche quando è solo
 * sovraccarico: si scollega al terzo, non al primo.
 */
const MAX_RIFIUTI = 3;

/** I collegamenti aperti, uno per casella: aprirne uno a ogni clic costa un secondo. */
type Aperti = {
  aperti: Map<string, { client: ImapFlow; chiave: string; timer: NodeJS.Timeout }>;
  /** Quelli che si stanno aprendo: due richieste insieme usano lo stesso. */
  inApertura: Map<string, Promise<ImapFlow>>;
  /** I «no» di fila per casella (vedi MAX_RIFIUTI). */
  rifiuti: Map<string, number>;
};
// uno solo per tutto il server: le pagine e il giro degli avvisi caricano
// ognuno la propria copia di questo file
const g = globalThis as { zdPosta?: Aperti };
const { aperti, inApertura, rifiuti } = (g.zdPosta ??= {
  aperti: new Map(),
  inApertura: new Map(),
  rifiuti: new Map(),
});
const INATTIVO = 75_000;

export function chiudiCasella(id: string) {
  const v = aperti.get(id);
  if (!v) return;
  clearTimeout(v.timer);
  aperti.delete(id);
  v.client.close();
}

async function collegamento(c: Casella): Promise<ImapFlow> {
  const v = aperti.get(c.id);
  if (v && v.client.usable && v.chiave === c.passwordCifrata) {
    v.timer.refresh();
    return v.client;
  }
  if (!c.passwordCifrata) throw new DaCollegare();
  if (c.errore) throw new PasswordRifiutata();
  if (!c.dominio.imapHost) throw new Error('Con questo fornitore si può solo mandare.');
  const chiave = `${c.id} ${c.passwordCifrata}`;
  const gia = inApertura.get(chiave);
  if (gia) return gia;
  const nuovo = nuovoCollegamento(c).finally(() => inApertura.delete(chiave));
  inApertura.set(chiave, nuovo);
  return nuovo;
}

async function nuovoCollegamento(c: Casella): Promise<ImapFlow> {
  chiudiCasella(c.id);
  const chiave = c.passwordCifrata ?? '';
  const client = apri({ ...c, password: decifra(chiave) });
  try {
    await client.connect();
  } catch (e) {
    client.close();
    if (rifiutata(e)) {
      const n = (rifiuti.get(c.id) ?? 0) + 1;
      rifiuti.set(c.id, n);
      if (n < MAX_RIFIUTI)
        throw new Error('Il server non ha accettato la password: riprova, o riscrivila in «Le mie email».');
      rifiuti.delete(c.id);
      await prisma.casellaPosta.updateMany({
        where: { id: c.id, passwordCifrata: c.passwordCifrata },
        data: { errore: 'Password non accettata dal server.' },
      });
      throw new PasswordRifiutata();
    }
    throw new Error('Il server di posta non risponde: riprova fra un momento.');
  }
  rifiuti.delete(c.id);
  const timer = setTimeout(() => chiudiCasella(c.id), INATTIVO);
  timer.unref();
  aperti.set(c.id, { client, chiave, timer });
  return client;
}

/** Fa un lavoro dentro una cartella. Se il collegamento era morto, riprova una volta. */
async function dentro<T>(
  c: Casella,
  cartella: string,
  lavoro: (client: ImapFlow) => Promise<T>,
): Promise<T> {
  const giro = async () => {
    const client = await collegamento(c);
    const lucchetto = await client.getMailboxLock(cartella);
    try {
      // la cartella può essere aperta da prima: senza chiederglielo, il server
      // risponde coi numeri di allora e la posta nuova non si vede
      await client.noop();
      return await lavoro(client);
    } finally {
      lucchetto.release();
    }
  };
  const vivo = aperti.get(c.id)?.client;
  try {
    return await giro();
  } catch (e) {
    if (!vivo || vivo.usable) throw e;
    return giro();
  }
}

const trasporto = (a: Accesso) =>
  nodemailer.createTransport({
    host: a.dominio.smtpHost,
    port: a.dominio.smtpPorta,
    secure: a.dominio.smtpSicuro,
    requireTLS: !a.dominio.smtpSicuro,
    auth: { user: a.utente ?? a.email, pass: a.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
  });

/**
 * La casella esiste davvero? L'unica prova che vale è entrarci: il server
 * riconosce indirizzo e password, per leggere e per mandare. Il motivo, se no.
 */
export async function provaCasella(a: Accesso): Promise<string | null> {
  // un fornitore da cui si può solo mandare: si prova solo quello
  const client = a.dominio.imapHost ? apri(a) : null;
  try {
    await client?.connect();
    await client?.logout();
  } catch (e) {
    client?.close();
    return rifiutata(e)
      ? `${a.email} non esiste, o la password non è giusta: il server di posta non la riconosce.`
      : `Il server di posta (${a.dominio.imapHost}) non risponde: riprova fra un momento.`;
  }
  try {
    await trasporto(a).verify();
  } catch {
    return !client
      ? `${a.dominio.smtpHost} non accetta ${a.email} con questa password.`
      : `La casella si legge, ma il server per mandare (${a.dominio.smtpHost}) non la accetta: controlla che l’invio SMTP sia attivo.`;
  }
  return null;
}

// ----------------------------------------------------------------- cartelle

export type Cartella = { path: string; nome: string; uso: string | null };

const NOMI: Record<string, string> = {
  '\\Inbox': 'In arrivo',
  '\\Sent': 'Inviate',
  '\\Drafts': 'Bozze',
  '\\Archive': 'Archivio',
  '\\All': 'Tutte',
  '\\Flagged': 'Speciali',
  '\\Junk': 'Spam',
  '\\Trash': 'Cestino',
};
const ORDINE = Object.keys(NOMI);

export async function cartelle(c: Casella): Promise<Cartella[]> {
  const client = await collegamento(c);
  const tutte = (await client.list()).filter((x) => !x.flags.has('\\Noselect'));
  const uso = (x: (typeof tutte)[number]) =>
    x.path.toUpperCase() === 'INBOX' ? '\\Inbox' : (x.specialUse ?? null);
  const posto = (u: string | null) => (u && ORDINE.includes(u) ? ORDINE.indexOf(u) : ORDINE.length);
  return tutte
    .map((x) => ({ path: x.path, nome: NOMI[uso(x) ?? ''] ?? x.name, uso: uso(x) }))
    .sort((a, b) => posto(a.uso) - posto(b.uso) || a.nome.localeCompare(b.nome, 'it'));
}

const cartellaPer = async (c: Casella, uso: string) =>
  (await cartelle(c)).find((x) => x.uso === uso)?.path ?? null;

// ------------------------------------------------------------------- elenco

export type Indirizzo = { nome: string; email: string };
export type RigaPosta = {
  uid: number;
  da: Indirizzo[];
  a: Indirizzo[];
  oggetto: string;
  quando: Date | null;
  letta: boolean;
  risposta: boolean;
  allegati: boolean;
};

const persone = (v?: MessageAddressObject[]): Indirizzo[] =>
  (v ?? [])
    .filter((x) => x.address)
    .map((x) => ({ nome: x.name?.trim() ?? '', email: x.address!.toLowerCase() }));

const quando = (v: Date | string | undefined) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

const foglie = (n?: MessageStructureObject): MessageStructureObject[] =>
  !n ? [] : n.childNodes?.length ? n.childNodes.flatMap(foglie) : [n];

/** Una parte da scaricare, e non il testo dell'email né un'immagine del suo HTML. */
const eAllegato = (n: MessageStructureObject) =>
  n.disposition === 'attachment' ||
  (!/^text\/(plain|html)$/.test(n.type) && !(n.id && n.type.startsWith('image/')));

export const PER_PAGINA = 30;

export async function elencoPosta(
  c: Casella,
  cartella: string,
  { cerca = '', pagina = 1 }: { cerca?: string; pagina?: number } = {},
): Promise<{ righe: RigaPosta[]; totale: number }> {
  return dentro(c, cartella, async (client) => {
    const campi = { envelope: true, flags: true, bodyStructure: true, internalDate: true } as const;
    let righe;
    let totale: number;
    if (cerca) {
      const uids = ((await client.search({ text: cerca }, { uid: true })) || []) as number[];
      uids.sort((a, b) => b - a);
      totale = uids.length;
      const questi = uids.slice((pagina - 1) * PER_PAGINA, pagina * PER_PAGINA);
      righe = questi.length ? await client.fetchAll(questi.join(','), campi, { uid: true }) : [];
    } else {
      totale = client.mailbox ? client.mailbox.exists : 0;
      const alto = totale - (pagina - 1) * PER_PAGINA;
      righe = alto > 0 ? await client.fetchAll(`${Math.max(1, alto - PER_PAGINA + 1)}:${alto}`, campi) : [];
    }
    return {
      totale,
      righe: righe
        .sort((a, b) => b.uid - a.uid)
        .map((m) => ({
          uid: m.uid,
          da: persone(m.envelope?.from),
          a: persone(m.envelope?.to),
          oggetto: m.envelope?.subject?.trim() || '(senza oggetto)',
          quando: quando(m.internalDate) ?? quando(m.envelope?.date),
          letta: !!m.flags?.has('\\Seen'),
          risposta: !!m.flags?.has('\\Answered'),
          allegati: foglie(m.bodyStructure).some(eAllegato),
        })),
    };
  });
}

// ---------------------------------------------------------------- messaggio

export type Allegato = { parte: string; nome: string; tipo: string; byte: number };
export type Messaggio = RigaPosta & {
  cc: Indirizzo[];
  rispondiA: Indirizzo[];
  messageId: string | null;
  riferimenti: string;
  testo: string;
  html: string | null;
  file: Allegato[];
};

/** Un testo più lungo di così non lo legge nessuno, e terrebbe occupato il server. */
const MAX_TESTO = 2 * 1024 * 1024;
const MAX_IMMAGINI = 5 * 1024 * 1024;

async function scarica(client: ImapFlow, uid: number, parte: string, maxBytes?: number) {
  const d = await client.download(String(uid), parte, { uid: true, maxBytes });
  if (!d.content) return null;
  const pezzi: Buffer[] = [];
  for await (const p of d.content) pezzi.push(p as Buffer);
  return Buffer.concat(pezzi);
}

const nomeFile = (n: MessageStructureObject) =>
  (n.dispositionParameters?.filename || n.parameters?.name || '').replace(/[\r\n/\\]/g, '_').trim() ||
  `allegato-${n.part ?? 1}.${n.type === 'message/rfc822' ? 'eml' : (n.type.split('/')[1] ?? 'bin').replace(/[^a-z0-9]/gi, '')}`;

export async function leggiMessaggio(
  c: Casella,
  cartella: string,
  uid: number,
): Promise<Messaggio | null> {
  return dentro(c, cartella, async (client) => {
    const m = await client.fetchOne(
      String(uid),
      {
        envelope: true,
        flags: true,
        bodyStructure: true,
        internalDate: true,
        headers: ['references'],
      },
      { uid: true },
    );
    if (!m) return null;
    const parti = foglie(m.bodyStructure);
    // un'email di un pezzo solo non numera le parti: è la «1»
    const di = (n: MessageStructureObject) => n.part ?? '1';
    const testi = parti.filter((n) => !eAllegato(n));
    const leggi = async (tipo: string) => {
      const pezzi: string[] = [];
      for (const n of testi.filter((x) => x.type === tipo)) {
        const b = await scarica(client, uid, di(n), MAX_TESTO);
        if (b) pezzi.push(b.toString('utf8'));
      }
      return pezzi;
    };
    const testo = (await leggi('text/plain')).join('\n\n');
    let html: string | null = (await leggi('text/html')).join('<hr>') || null;

    // le immagini dentro il testo (cid:) si portano dietro, le altre no
    let peso = 0;
    if (html) {
      for (const n of parti.filter((x) => x.id && /^image\/(png|jpe?g|gif|webp|bmp)$/.test(x.type))) {
        const cid = n.id!.replace(/^<|>$/g, '');
        if (!html.includes(`cid:${cid}`) || (peso += n.size ?? 0) > MAX_IMMAGINI) continue;
        const b = await scarica(client, uid, di(n));
        if (b) html = html.replaceAll(`cid:${cid}`, `data:${n.type};base64,${b.toString('base64')}`);
      }
    }
    const riferimenti = (m.headers?.toString('utf8') ?? '')
      .replace(/^references:/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      uid: m.uid,
      da: persone(m.envelope?.from),
      a: persone(m.envelope?.to),
      cc: persone(m.envelope?.cc),
      rispondiA: persone(m.envelope?.replyTo),
      oggetto: m.envelope?.subject?.trim() || '(senza oggetto)',
      quando: quando(m.internalDate) ?? quando(m.envelope?.date),
      letta: !!m.flags?.has('\\Seen'),
      risposta: !!m.flags?.has('\\Answered'),
      allegati: parti.some(eAllegato),
      messageId: m.envelope?.messageId ?? null,
      riferimenti,
      testo,
      html,
      file: parti.filter(eAllegato).map((n) => ({
        parte: di(n),
        nome: nomeFile(n),
        tipo: n.type,
        // in base64 pesa un terzo in più di quello che è
        byte: Math.round((n.size ?? 0) * (n.encoding === 'base64' ? 0.74 : 1)),
      })),
    };
  });
}

/** Un allegato, solo se la parte è davvero un allegato di quell'email. */
export async function scaricaAllegato(c: Casella, cartella: string, uid: number, parte: string) {
  return dentro(c, cartella, async (client) => {
    const m = await client.fetchOne(String(uid), { bodyStructure: true }, { uid: true });
    if (!m) return null;
    const n = foglie(m.bodyStructure).find((x) => eAllegato(x) && (x.part ?? '1') === parte);
    if (!n) return null;
    const contenuto = await scarica(client, uid, parte);
    return contenuto && { nome: nomeFile(n), tipo: n.type, contenuto };
  });
}

// ------------------------------------------------------------------- azioni

/** Quante non lette ci sono adesso, per il pallino nel menu. */
export async function contaNonLette(c: Casella) {
  const client = await collegamento(c);
  await client.noop();
  const s = await client.status('INBOX', { unseen: true });
  if (!s) return c.nonLette;
  const nonLette = s.unseen ?? 0;
  if (nonLette !== c.nonLette)
    await prisma.casellaPosta.updateMany({ where: { id: c.id }, data: { nonLette } });
  return nonLette;
}

export const segnaLetta = (c: Casella, cartella: string, uid: number, letta: boolean) =>
  dentro(c, cartella, (client) =>
    letta
      ? client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true })
      : client.messageFlagsRemove(String(uid), ['\\Seen'], { uid: true }),
  );

export async function spostaMessaggio(c: Casella, da: string, uid: number, verso: string) {
  if (!(await cartelle(c)).some((x) => x.path === verso)) return false;
  return !!(await dentro(c, da, (client) => client.messageMove(String(uid), verso, { uid: true })));
}

/** Nel cestino; se ci sta già (o la casella non ne ha uno), via per sempre. */
export async function cestinaMessaggio(c: Casella, da: string, uid: number) {
  const cestino = await cartellaPer(c, '\\Trash');
  if (cestino && cestino !== da) return spostaMessaggio(c, da, uid, cestino);
  return dentro(c, da, (client) => client.messageDelete(String(uid), { uid: true }));
}

// -------------------------------------------------------------------- invio

export type DaMandare = {
  a: string[];
  cc: string[];
  ccn: string[];
  oggetto: string;
  testo: string;
  html: string;
  allegati: { nome: string; tipo?: string; contenuto: Buffer }[];
  /** L'email a cui si risponde: tiene insieme la conversazione. */
  risponde?: { messageId: string; riferimenti: string };
};

/**
 * Manda dalla casella e ne tiene una copia fra le inviate. Gmail la copia la
 * fa da sé: metterne un'altra le farebbe vedere doppie.
 */
export async function mandaDaCasella(
  c: Casella,
  m: DaMandare,
  /** Una copia fra le inviate: per una prova non serve. */
  tieniCopia = true,
): Promise<{ errore?: string; copia: boolean }> {
  if (!c.passwordCifrata) return { copia: false, errore: new DaCollegare().message };
  const da = c.mittente?.email ?? c.email;
  const email = {
    messageId: `<${randomUUID()}@${c.dominio.dominio}>`,
    from: c.nomeMittente ? { name: c.nomeMittente, address: da } : da,
    to: m.a,
    cc: m.cc,
    bcc: m.ccn,
    subject: m.oggetto,
    text: m.testo,
    html: m.html,
    inReplyTo: m.risponde?.messageId,
    references: m.risponde
      ? `${m.risponde.riferimenti} ${m.risponde.messageId}`.trim()
      : undefined,
    attachments: m.allegati.map((a) => ({
      filename: a.nome,
      content: a.contenuto,
      contentType: a.tipo || undefined,
    })),
  };
  const raw = await new MailComposer(email).compile().build();
  try {
    await trasporto({ ...c, password: decifra(c.passwordCifrata) }).sendMail({
      envelope: { from: da, to: [...m.a, ...m.cc, ...m.ccn] },
      raw,
    });
  } catch (e) {
    const err = e as { code?: string; response?: string };
    return {
      copia: false,
      errore:
        err.code === 'EAUTH'
          ? 'Il server non accetta la password della casella: riscrivila in «Le mie email».'
          : err.response
            ? `Il server di posta l’ha rifiutata: ${err.response.slice(0, 200)}`
            : 'Il server di posta non risponde: riprova fra un momento.',
    };
  }
  if (!tieniCopia || c.dominio.smtpHost === 'smtp.gmail.com' || !c.dominio.imapHost) return { copia: true };
  // è già partita: se la copia non riesce non è un invio fallito
  try {
    const inviate = await cartellaPer(c, '\\Sent');
    if (!inviate) return { copia: false };
    const client = await collegamento(c);
    await client.append(inviate, raw, ['\\Seen']);
    return { copia: true };
  } catch {
    return { copia: false };
  }
}

export const segnaRisposta = (c: Casella, cartella: string, uid: number) =>
  dentro(c, cartella, (client) =>
    client.messageFlagsAdd(String(uid), ['\\Answered'], { uid: true }),
  );

// ------------------------------------------------------------- posta nuova

/**
 * Cosa è arrivato dall'ultima volta. La prima volta non avvisa di niente: fa
 * solo il punto, se no collegando la casella arriverebbero mille notifiche.
 */
export async function postaNuova(c: Casella): Promise<RigaPosta[]> {
  return dentro(c, 'INBOX', async (client) => {
    const s = await client.status('INBOX', { uidNext: true, uidValidity: true, unseen: true });
    if (!s) return [];
    const ultimoUid = Math.max(0, (s.uidNext ?? 1) - 1);
    const uidValidity = String(s.uidValidity ?? '');
    const nonLette = s.unseen ?? 0;
    const primaVolta = c.uidValidity !== uidValidity;
    let nuove: RigaPosta[] = [];
    if (!primaVolta && ultimoUid > c.ultimoUid) {
      const arrivate = await client.fetchAll(
        `${c.ultimoUid + 1}:${ultimoUid}`,
        { envelope: true, flags: true },
        { uid: true },
      );
      nuove = arrivate
        // «12:*» su certi server restituisce comunque l'ultima, anche se vecchia
        .filter((m) => m.uid > c.ultimoUid && !m.flags?.has('\\Seen'))
        .map((m) => ({
          uid: m.uid,
          da: persone(m.envelope?.from),
          a: [],
          oggetto: m.envelope?.subject?.trim() || '(senza oggetto)',
          quando: null,
          letta: false,
          risposta: false,
          allegati: false,
        }));
    }
    if (primaVolta || ultimoUid !== c.ultimoUid || nonLette !== c.nonLette) {
      // solo se nessun altro giro l'ha già fatto: la stessa email non avvisa due volte
      const { count } = await prisma.casellaPosta.updateMany({
        where: { id: c.id, ultimoUid: c.ultimoUid, uidValidity: c.uidValidity },
        data: { ultimoUid, uidValidity, nonLette },
      });
      if (count === 0) return [];
    }
    return nuove;
  });
}
