'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { cifra } from '@/lib/segreti';
import { bool, enumVal, intOpt, str, type StatoForm } from '@/lib/form';
import { markdownInHtml } from '@/lib/email-corpo';
import { emailValida } from '@/lib/rubrica';
import { FORNITORI_CASELLE, dominioDi } from '@/lib/posta-domini';
import { linkPosta } from '@/lib/posta-link';
import {
  cestinaMessaggio,
  chiudiCasella,
  contaNonLette,
  leggiMessaggio,
  mandaDaCasella,
  miaCasella,
  provaCasella,
  scaricaAllegato,
  segnaLetta,
  segnaRisposta,
  spostaMessaggio,
} from '@/lib/posta-casella';

const NEGATO = 'Non hai i permessi per usare la posta.';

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
  if (!HOST.test(server.imapHost) || !HOST.test(server.smtpHost))
    return { errore: 'Scrivi i due server: quello per leggere (IMAP) e quello per mandare (SMTP).' };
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
        errore: `Ci sono caselle collegate su ${prima.dominio}: il nome non si cambia, aggiungi un dominio nuovo.`,
      };
    await prisma.dominioPosta.update({ where: { id }, data: { dominio, fornitore, ...server } });
    prima.caselle.forEach((c) => chiudiCasella(c.id));
  } else await prisma.dominioPosta.create({ data: { dominio, fornitore, ...server } });
  revalidatePath('/admin/posta');
  revalidatePath('/profilo');
  return { ok: id ? 'Dominio salvato.' : 'Dominio aggiunto: ora ognuno collega la sua casella dal profilo.' };
}

export async function togliDominioPosta(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.posta')) return { errore: 'I domini li gestisce l’admin.' };
  const d = await prisma.dominioPosta.findUnique({
    where: { id: str(fd, 'id') },
    include: { caselle: { select: { id: true } } },
  });
  if (!d) return { errore: 'Dominio non trovato: ricarica la pagina.' };
  // le caselle collegate se ne vanno con lui, password comprese
  await prisma.dominioPosta.delete({ where: { id: d.id } });
  d.caselle.forEach((c) => chiudiCasella(c.id));
  revalidatePath('/', 'layout');
  return { ok: 'Dominio tolto, con le caselle collegate.' };
}

// ------------------------------------------------------ la casella (dal profilo)

/**
 * Le prove sbagliate di fila: senza un freno, da qui si potrebbero provare
 * password a ripetizione sulle caselle degli altri.
 */
const sbagliate = new Map<string, { n: number; finoA: number }>();
const MAX_PROVE = 5;
const PAUSA = 15 * 60_000;

/** Collega una casella: del dominio della squadra, e che esista davvero. */
export async function collegaCasella(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'posta.usa')) return { errore: NEGATO };
  const id = str(fd, 'id');
  const prima = id
    ? await prisma.casellaPosta.findFirst({ where: { id, userId: me.id } })
    : null;
  if (id && !prima) return { errore: 'Casella non trovata: ricarica la pagina.' };

  // l'indirizzo di una casella collegata non si cambia: se ne collega un'altra
  const email = prima?.email ?? str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '').trim();
  const dati = {
    nomeMittente: str(fd, 'nomeMittente').replace(/[\r\n"<>]/g, '').slice(0, 100),
    firma: str(fd, 'firma').slice(0, 2000),
    avvisi: bool(fd, 'avvisi'),
  };
  if (prima && !password) {
    await prisma.casellaPosta.update({ where: { id: prima.id }, data: dati });
    revalidatePath('/profilo');
    return { ok: 'Casella salvata.' };
  }

  if (!emailValida(email)) return { errore: 'Scrivi l’indirizzo della casella per intero.' };
  if (!password) return { errore: 'Scrivi la password della casella.' };
  const domini = await prisma.dominioPosta.findMany();
  const dominio = domini.find((d) => d.dominio === dominioDi(email));
  if (!dominio)
    return {
      errore: `La casella deve essere della squadra: ${domini.map((d) => `@${d.dominio}`).join(' o ')}.`,
    };
  if (!prima && (await prisma.casellaPosta.findFirst({ where: { userId: me.id, email } })))
    return { errore: `${email} è già collegata.` };

  const freno = sbagliate.get(me.id);
  if (freno && freno.n >= MAX_PROVE && freno.finoA > Date.now())
    return { errore: 'Troppe prove sbagliate: riprova fra un quarto d’ora.' };
  const errore = await provaCasella({ email, password, dominio });
  if (errore) {
    const n = freno && freno.finoA > Date.now() ? freno.n + 1 : 1;
    sbagliate.set(me.id, { n, finoA: Date.now() + PAUSA });
    return { errore };
  }
  sbagliate.delete(me.id);

  const accesso = { passwordCifrata: cifra(password), errore: null };
  if (prima) {
    chiudiCasella(prima.id);
    await prisma.casellaPosta.update({ where: { id: prima.id }, data: { ...dati, ...accesso } });
  } else {
    const nuova = await prisma.casellaPosta.create({
      data: { userId: me.id, dominioId: dominio.id, email, ...dati, ...accesso },
      include: { dominio: true },
    });
    await contaNonLette(nuova).catch(() => null);
  }
  revalidatePath('/', 'layout');
  return { ok: prima ? 'Casella salvata: la password va bene.' : 'Casella collegata: la trovi in «Posta».' };
}

export async function scollegaCasella(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const c = await prisma.casellaPosta.findFirst({ where: { id: str(fd, 'id'), userId: me.id } });
  if (!c) return { errore: 'Casella non trovata: ricarica la pagina.' };
  chiudiCasella(c.id);
  await prisma.casellaPosta.delete({ where: { id: c.id } });
  revalidatePath('/', 'layout');
  return { ok: 'Casella scollegata: la password è cancellata. Le email restano dal fornitore.' };
}

// ------------------------------------------------------------------- le email

/** La casella, la cartella e l'email di cui parla un modulo: solo se sono sue. */
async function diChi(fd: FormData) {
  const me = await requireUser();
  const id = str(fd, 'c');
  if (!puo(me, 'posta.usa') || !id) return null;
  const casella = await miaCasella(me.id, id);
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
  const x = await diChi(fd);
  if (!x) return { errore: NEGATO };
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

  const modo = str(fd, 'modo');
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
