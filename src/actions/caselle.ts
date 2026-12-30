'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { cifra } from '@/lib/segreti';
import { bool, enumVal, intOpt, str, type StatoForm } from '@/lib/form';
import { markdownInHtml } from '@/lib/email-corpo';
import { emailValida, vociScelte } from '@/lib/rubrica';
import { FORNITORI_CASELLE, TIPI_AUTOMATICI, dominioDi } from '@/lib/posta-domini';
import { linkPosta } from '@/lib/posta-link';
import { inDemo } from '@/lib/ambiente';
import { NO_IN_DEMO } from '@/lib/demo';
import { avvisa } from '@/lib/push';
import { marchio } from '@/lib/mia-squadra';
import type { DominioPosta } from '@prisma/client';
import {
  CON_SERVER,
  cestinaMessaggio,
  chiudiCasella,
  contaNonLette,
  leggiMessaggio,
  mandaDaCasella,
  miaCasella,
  mieCaselle,
  provaCasella,
  scaricaAllegato,
  segnaLetta,
  segnaRisposta,
  spostaMessaggio,
} from '@/lib/posta-casella';

const NEGATO = 'Questo account non è assegnato a te.';
const NEGATO_ADMIN = 'Gli account email li gestisce l’admin.';

// ------------------------------------------------------ i domini (chi amministra)

const HOST = /^(?=.{4,200}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

export async function salvaDominioPosta(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: 'I domini li gestisce l’admin.' };
  const id = str(fd, 'id');
  const dominio = str(fd, 'dominio').toLowerCase().replace(/^.*@/, '');
  if (!HOST.test(dominio)) return { errore: 'Scrivi il dominio, per esempio lamiasquadra.it.' };
  const fornitore = enumVal(fd, 'fornitore', ['aruba', 'gmail', 'altro'] as const, 'aruba');
  const noto = FORNITORI_CASELLE.find((f) => f.id === fornitore);
  const server = noto
    ? {
        imapHost: noto.imapHost,
        imapPorta: noto.imapPorta,
        smtpHost: noto.smtpHost,
        smtpPorta: noto.smtpPorta,
        smtpSicuro: noto.smtpSicuro,
      }
    : {
        imapHost: str(fd, 'imapHost').toLowerCase(),
        imapPorta: intOpt(fd, 'imapPorta') ?? 993,
        smtpHost: str(fd, 'smtpHost').toLowerCase(),
        smtpPorta: intOpt(fd, 'smtpPorta') ?? 465,
        smtpSicuro: (intOpt(fd, 'smtpPorta') ?? 465) === 465,
      };
  if (!HOST.test(server.smtpHost) || (server.imapHost && !HOST.test(server.imapHost)))
    return { errore: 'Controlla i server: quello per mandare (SMTP) ci vuole; senza quello per leggere (IMAP) si può solo mandare.' };
  if ([server.imapPorta, server.smtpPorta].some((p) => p < 1 || p > 65535))
    return { errore: 'Porta non valida.' };

  const altro = await prisma.dominioPosta.findUnique({ where: { dominio } });
  if (altro && altro.id !== id) return { errore: `${dominio} c’è già.` };
  if (id) {
    const prima = await prisma.dominioPosta.findUnique({
      where: { id },
      include: { caselle: { select: { id: true } } },
    });
    if (!prima) return { errore: 'Dominio non trovato: ricarica la pagina.' };
    if (prima.dominio !== dominio && prima.caselle.length)
      return {
        errore: `Ci sono account su ${prima.dominio}: il nome non si cambia, aggiungi un dominio nuovo.`,
      };
    await prisma.dominioPosta.update({ where: { id }, data: { dominio, fornitore, ...server } });
    prima.caselle.forEach((c) => chiudiCasella(c.id));
  } else await prisma.dominioPosta.create({ data: { dominio, fornitore, ...server } });
  revalidatePath('/admin/posta');
  revalidatePath('/profilo');
  return { ok: id ? 'Dominio salvato.' : 'Dominio aggiunto: ora puoi aggiungere gli account.' };
}

export async function togliDominioPosta(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: 'I domini li gestisce l’admin.' };
  const d = await prisma.dominioPosta.findUnique({
    where: { id: str(fd, 'id') },
    include: { caselle: { select: { id: true } } },
  });
  if (!d) return { errore: 'Dominio non trovato: ricarica la pagina.' };
  // i suoi account se ne vanno con lui, password comprese
  await prisma.dominioPosta.delete({ where: { id: d.id } });
  d.caselle.forEach((c) => chiudiCasella(c.id));
  revalidatePath('/', 'layout');
  return { ok: 'Dominio tolto, con i suoi account.' };
}

// ------------------------------------------------ gli account (chi amministra)

/**
 * Le prove sbagliate di fila: senza un freno, da qui si potrebbero provare
 * password a ripetizione sulle caselle degli altri.
 */
const sbagliate = new Map<string, { n: number; finoA: number }>();
const MAX_PROVE = 5;
const PAUSA = 15 * 60_000;

/** La password è giusta? Il motivo, se no. */
async function verifica(
  meId: string,
  c: { email: string; utente?: string | null; dominio: DominioPosta },
  password: string,
): Promise<string | null> {
  if (inDemo) return NO_IN_DEMO;
  const freno = sbagliate.get(meId);
  const attivo = freno && freno.finoA > Date.now() ? freno : null;
  if (attivo && attivo.n >= MAX_PROVE)
    return 'Troppe prove sbagliate: riprova fra un quarto d’ora.';
  const errore = await provaCasella({ ...c, password });
  if (errore) sbagliate.set(meId, { n: (attivo?.n ?? 0) + 1, finoA: Date.now() + PAUSA });
  else sbagliate.delete(meId);
  return errore;
}

/** Una password nuova riparte da capo: cartella, avvisi, errori. */
const collegata = (password: string) => ({ passwordCifrata: cifra(password), errore: null });

const leggiPassword = (fd: FormData) => String(fd.get('password') ?? '').trim();

export async function salvaAccount(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: NEGATO_ADMIN };
  const id = str(fd, 'id');
  const prima = id
    ? await prisma.casellaPosta.findUnique({ where: { id }, include: { dominio: true } })
    : null;
  if (id && !prima) return { errore: 'Account non trovato: ricarica la pagina.' };

  // l'indirizzo non si cambia: sarebbe un'altra casella
  const email = prima?.email ?? str(fd, 'email').toLowerCase();
  if (!emailValida(email)) return { errore: 'Scrivi l’indirizzo per intero.' };
  const domini = await prisma.dominioPosta.findMany();
  const dominio = prima?.dominio ?? domini.find((d) => d.dominio === dominioDi(email));
  if (!dominio)
    return {
      errore: domini.length
        ? `L’indirizzo deve essere della squadra: ${domini.map((d) => `@${d.dominio}`).join(' o ')}. Un altro dominio si aggiunge in fondo alla pagina.`
        : 'Prima aggiungi il dominio della squadra, in fondo alla pagina.',
    };
  if (!prima && (await prisma.casellaPosta.findUnique({ where: { email } })))
    return { errore: `${email} c’è già.` };

  const password = leggiPassword(fd);
  if (password) {
    const errore = await verifica(me.id, { email, utente: prima?.utente, dominio }, password);
    if (errore) return { errore };
  }
  const dati = {
    nomeMittente: str(fd, 'nomeMittente').replace(/[\r\n"<>]/g, '').slice(0, 100),
    mittenteId: (await vociScelte(fd, 'mittenteId'))[0]?.id ?? null,
    ...(password ? collegata(password) : {}),
  };
  if (prima) {
    if (password) chiudiCasella(prima.id);
    await prisma.casellaPosta.update({ where: { id: prima.id }, data: dati });
  } else await prisma.casellaPosta.create({ data: { ...dati, email, dominioId: dominio.id } });
  revalidatePath('/', 'layout');
  return {
    ok: prima
      ? 'Account salvato.'
      : password
        ? 'Account collegato: ora assegnalo a chi lo usa.'
        : 'Account aggiunto: la password la può mettere chi lo legge, da «Le mie email».',
  };
}

export async function eliminaAccount(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: NEGATO_ADMIN };
  const c = await prisma.casellaPosta.findUnique({ where: { id: str(fd, 'id') } });
  if (!c) return { errore: 'Account non trovato: ricarica la pagina.' };
  await prisma.casellaPosta.delete({ where: { id: c.id } });
  chiudiCasella(c.id);
  revalidatePath('/', 'layout');
  return { ok: `${c.email} tolto, password compresa. Le email restano dal fornitore.` };
}

/** Chi usa un account, e per cosa. */
export async function assegnaAccount(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: NEGATO_ADMIN };
  const c = await prisma.casellaPosta.findUnique({
    where: { id: str(fd, 'id') },
    include: { dominio: true, accessi: true },
  });
  if (!c) return { errore: 'Account non trovato: ricarica la pagina.' };
  const persona = await prisma.user.findFirst({
    where: { id: str(fd, 'userId'), stato: { notIn: ['DISABILITATO', 'RIFIUTATO'] } },
    select: { id: true, nome: true, cognome: true, callsign: true },
  });
  if (!persona) return { errore: 'Scegli la persona.' };
  const leggere = str(fd, 'cosa') === 'leggere';
  if (leggere && !c.dominio.imapHost)
    return { errore: 'Con questo fornitore si può solo mandare.' };

  // darsi da soli la lettura della posta di un altro no: serve la password,
  // cioè averla avuta da chi la usa
  const giaLegge = c.accessi.some((a) => a.userId === persona.id && a.leggere);
  if (leggere && !giaLegge && persona.id === me.id && c.passwordCifrata) {
    const password = leggiPassword(fd);
    if (!password)
      return { errore: 'Per leggere tu questa posta serve la password della casella.' };
    const errore = await verifica(me.id, c, password);
    if (errore) return { errore };
  }
  const chiave = { casellaId: c.id, userId: persona.id };
  await prisma.accessoCasella.upsert({
    where: { casellaId_userId: chiave },
    create: { ...chiave, leggere },
    update: { leggere },
  });
  const nome = persona.callsign || `${persona.nome} ${persona.cognome}`;
  // chi la leggeva già deve sapere che non è più solo
  const altri = c.accessi.filter((a) => a.leggere && a.userId !== persona.id && a.userId !== me.id);
  after(async () => {
    if (persona.id !== me.id)
      await avvisa([persona.id], {
        titolo: 'Un’email della squadra per te',
        testo: `${c.email}: ${leggere ? 'puoi leggere e rispondere' : 'puoi mandare da qui'}.`,
        url: '/posta/account',
        tag: `account-${c.id}`,
      });
    if (leggere && !giaLegge && altri.length)
      await avvisa(
        altri.map((a) => a.userId),
        {
          titolo: c.email,
          testo: `Ora la legge anche ${nome}.`,
          url: '/posta/account',
          tag: `account-${c.id}`,
        },
      );
  });
  revalidatePath('/', 'layout');
  return { ok: `${nome} ${leggere ? 'legge e risponde' : 'può mandare'} da ${c.email}.` };
}

export async function togliAccesso(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: NEGATO_ADMIN };
  await prisma.accessoCasella.deleteMany({ where: { id: str(fd, 'id') } });
  revalidatePath('/', 'layout');
  return { ok: 'Tolto: non usa più questo account.' };
}

/** Un'email di prova da un account, all'indirizzo di chi la chiede. */
export async function provaAccount(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');
  const c = puo(me, 'sistema.posta')
    ? await prisma.casellaPosta.findUnique({ where: { id }, include: CON_SERVER })
    : await miaCasella(me.id, id, 'mandare');
  if (!c) return { errore: NEGATO };
  const io = await prisma.user.findUnique({ where: { id: me.id }, select: { email: true } });
  if (!io?.email) return { errore: 'Il tuo profilo non ha un’email a cui mandarla.' };
  const { nomeGestionale } = await marchio();
  const testo = `Questa è un'email di prova del gestionale ${nomeGestionale}, mandata da ${c.email}.`;
  const esito = await mandaDaCasella(
    c,
    {
      a: [io.email],
      cc: [],
      ccn: [],
      oggetto: `${nomeGestionale}: prova della posta`,
      testo,
      html: `<p>${testo}</p>`,
      allegati: [],
    },
    false,
  );
  return esito.errore
    ? { errore: `Non è partita: ${esito.errore}` }
    : { ok: `Mandata a ${io.email}: controlla la casella (anche lo spam).` };
}

/** Da quale account partono le email automatiche: un tipo per campo. */
export async function salvaMittenti(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const admin = puo(me, 'sistema.posta');
  const [ora, mie] = await Promise.all([
    prisma.mittenteAutomatico.findMany(),
    admin ? prisma.casellaPosta.findMany({ select: { id: true } }) : mieCaselle(me.id),
  ]);
  for (const t of TIPI_AUTOMATICI) {
    if (!fd.has(t.tipo) || !(admin || puo(me, t.permesso))) continue;
    const scelta = str(fd, t.tipo);
    const prima = ora.find((x) => x.tipo === t.tipo)?.casellaId ?? '';
    if (scelta === prima) continue;
    if (!scelta) await prisma.mittenteAutomatico.deleteMany({ where: { tipo: t.tipo } });
    else if (!mie.some((c) => c.id === scelta))
      return { errore: `${t.nome}: scegli fra gli account che usi.` };
    else
      await prisma.mittenteAutomatico.upsert({
        where: { tipo: t.tipo },
        create: { tipo: t.tipo, casellaId: scelta },
        update: { casellaId: scelta },
      });
  }
  revalidatePath('/', 'layout');
  return { ok: 'Mittenti salvati.' };
}

// -------------------------------------------------- le mie email (chi le usa)

export async function salvaMiaEmail(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const c = await miaCasella(me.id, str(fd, 'id'), 'mandare');
  if (!c) return { errore: NEGATO };
  // la password la tocca solo chi la posta la legge: chi manda e basta no
  const password = c.accesso.leggere ? leggiPassword(fd) : '';
  if (password) {
    const errore = await verifica(me.id, c, password);
    if (errore) return { errore };
    chiudiCasella(c.id);
    await prisma.casellaPosta.update({ where: { id: c.id }, data: collegata(password) });
  }
  await prisma.accessoCasella.update({
    where: { id: c.accesso.id },
    data: {
      firma: str(fd, 'firma').slice(0, 2000),
      ...(c.accesso.leggere ? { avvisi: bool(fd, 'avvisi') } : {}),
    },
  });
  if (password) {
    const nuova = await miaCasella(me.id, c.id, 'leggere');
    if (nuova) await contaNonLette(nuova).catch(() => null);
  }
  revalidatePath('/', 'layout');
  return { ok: password ? 'Collegata: la password va bene.' : 'Salvata.' };
}

// ------------------------------------------------------------------- le email

/** La casella, la cartella e l'email di cui parla un modulo: solo se sono sue. */
async function diChi(fd: FormData, per: 'leggere' | 'mandare' = 'leggere') {
  const me = await requireUser();
  const id = str(fd, 'c');
  const casella = id ? await miaCasella(me.id, id, per) : null;
  const uid = Number(str(fd, 'u'));
  return casella && { me, casella, cartella: str(fd, 'f') || 'INBOX', uid };
}

const guasto = (e: unknown): StatoForm => ({
  errore: e instanceof Error ? e.message : 'Il server di posta non risponde: riprova.',
});

/** Aperta un'email, è letta. La chiama la pagina appena si vede. */
export async function segnaEmailLetta(c: string, f: string, u: number) {
  const fd = new FormData();
  fd.set('c', String(c));
  fd.set('f', String(f));
  fd.set('u', String(u));
  const x = await diChi(fd);
  if (!x || !Number.isInteger(x.uid) || x.uid < 1) return;
  try {
    await segnaLetta(x.casella, x.cartella, x.uid, true);
    await contaNonLette(x.casella);
  } catch {
    return;
  }
  revalidatePath('/', 'layout');
}

export async function segnaEmailNonLetta(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const x = await diChi(fd);
  if (!x) return { errore: NEGATO };
  try {
    await segnaLetta(x.casella, x.cartella, x.uid, false);
    await contaNonLette(x.casella);
  } catch (e) {
    return guasto(e);
  }
  revalidatePath('/', 'layout');
  redirect(linkPosta('', { c: x.casella.id, f: x.cartella }));
}

export async function spostaEmail(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const x = await diChi(fd);
  if (!x) return { errore: NEGATO };
  const verso = str(fd, 'verso');
  if (!verso) return { errore: 'Scegli la cartella.' };
  try {
    if (!(await spostaMessaggio(x.casella, x.cartella, x.uid, verso)))
      return { errore: 'Non sono riuscito a spostarla: ricarica la pagina.' };
    await contaNonLette(x.casella);
  } catch (e) {
    return guasto(e);
  }
  revalidatePath('/', 'layout');
  redirect(linkPosta('', { c: x.casella.id, f: x.cartella }));
}

export async function eliminaEmail(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const x = await diChi(fd);
  if (!x) return { errore: NEGATO };
  try {
    if (!(await cestinaMessaggio(x.casella, x.cartella, x.uid)))
      return { errore: 'Non sono riuscito a toglierla: ricarica la pagina.' };
    await contaNonLette(x.casella);
  } catch (e) {
    return guasto(e);
  }
  revalidatePath('/', 'layout');
  redirect(linkPosta('', { c: x.casella.id, f: x.cartella }));
}

const MAX_ALLEGATI = 20 * 1024 * 1024;
const MAX_DESTINATARI = 100;

export async function mandaEmail(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const modo = str(fd, 'modo');
  // rispondere e inoltrare vuol dire leggere l'originale
  const x = await diChi(fd, modo ? 'leggere' : 'mandare');
  if (!x) return { errore: NEGATO };
  if (inDemo) return { errore: NO_IN_DEMO };
  const { casella, cartella, uid } = x;

  const leggi = (k: string) => [
    ...new Set(
      str(fd, k)
        .split(/[\s,;]+/)
        .map((e) => e.toLowerCase())
        .filter(Boolean),
    ),
  ];
  const [a, cc, ccn] = [leggi('a'), leggi('cc'), leggi('ccn')];
  const tutti = [...a, ...cc, ...ccn];
  const storto = tutti.find((e) => !emailValida(e));
  if (storto) return { errore: `«${storto}» non è un indirizzo email.` };
  if (a.length === 0) return { errore: 'Scrivi a chi mandarla.' };
  if (tutti.length > MAX_DESTINATARI)
    return { errore: `Al massimo ${MAX_DESTINATARI} destinatari per email.` };
  const oggetto = str(fd, 'oggetto').replace(/[\r\n]+/g, ' ').slice(0, 300);
  const testo = String(fd.get('testo') ?? '').trim();
  if (!oggetto) return { errore: 'Scrivi l’oggetto.' };
  if (!testo) return { errore: 'Il messaggio è vuoto.' };
  if (testo.length > 200_000) return { errore: 'Il messaggio è troppo lungo.' };

  const allegati: { nome: string; tipo?: string; contenuto: Buffer }[] = [];
  let risponde: { messageId: string; riferimenti: string } | undefined;
  try {
    for (const f of fd.getAll('file'))
      if (f instanceof File && f.size > 0)
        allegati.push({
          nome: f.name,
          tipo: f.type,
          contenuto: Buffer.from(await f.arrayBuffer()),
        });
    if (modo === 'inoltra' && uid > 0)
      // gli allegati dell'originale, quelli lasciati spuntati
      for (const p of fd.getAll('originale').map(String).slice(0, 50)) {
        const f = await scaricaAllegato(casella, cartella, uid, p);
        if (!f) return { errore: 'Un allegato dell’email originale non c’è più.' };
        allegati.push(f);
      }
    if (modo === 'rispondi' && uid > 0) {
      const m = await leggiMessaggio(casella, cartella, uid);
      if (m?.messageId) risponde = { messageId: m.messageId, riferimenti: m.riferimenti };
    }
  } catch (e) {
    return guasto(e);
  }
  if (allegati.reduce((t, f) => t + f.contenuto.length, 0) > MAX_ALLEGATI)
    return { errore: 'Gli allegati insieme pesano troppo: al massimo 20 MB.' };

  const esito = await mandaDaCasella(casella, {
    a,
    cc,
    ccn,
    oggetto,
    testo,
    html: `<!doctype html><html><head><meta charset="utf-8"></head><body style="color:#1a1a1a;font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">${markdownInHtml(testo)}</body></html>`,
    allegati,
    risponde,
  });
  if (esito.errore) return { errore: esito.errore };
  if (risponde) await segnaRisposta(casella, cartella, uid).catch(() => null);
  revalidatePath('/posta', 'layout');
  redirect(linkPosta('', { c: casella.id, mandata: esito.copia ? 1 : 2 }));
}
