'use server';

import { randomUUID } from 'crypto';
import path from 'path';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { fmtDateTime } from '@/lib/format';
import { requireUser } from '@/lib/auth';
import { vociScelte } from '@/lib/rubrica';
import { mandaIscrizioni, puo } from '@/lib/permessi';
import { bool, data, enumVal, num, str, strOpt, type StatoForm } from '@/lib/form';
import {
  UPLOAD_DIR,
  copiaAllegato,
  percorsoAssoluto,
  salvaAllegato,
  type RegoleFile,
} from '@/lib/storage';
import {
  CAMPI_DATI,
  CAMPI_DI_SERIE,
  campiDi,
  importoVoce,
  avvisaInvito,
  registra,
  includePratica,
  stagioneIscrizioni,
  verificaPratica,
  type RegolaCampo,
} from '@/lib/rinnovi';
import { campiDelPdf, markdownDaDocx } from '@/lib/rinnovi-pdf';
import { creaOrdineIscrizione, scelteDaForm, verificaScelte } from '@/lib/merch-iscrizione';
import { pdfDelPasso } from '@/lib/rinnovi-documento';
import { creaPratiche, partiInvio, testoEsito, type GruppoInvio } from '@/lib/rinnovi-invio';

const GESTIONE = 'nuovi.iscrizioni' as const;

const aggiorna = () => {
  revalidatePath('/admin/rinnovi');
  revalidatePath('/dashboard');
};

async function gestore() {
  const me = await requireUser();
  return puo(me, GESTIONE) ? me : null;
}

/** Chi può mandarle: chi le gestisce, o chi ha solo il permesso di mandarle. */
async function mittente() {
  const me = await requireUser();
  return mandaIscrizioni(me) ? me : null;
}

// ------------------------------------------------------------------ anno

/** L'anno delle iscrizioni: una stagione che c'è, o una nuova creata qui. */
export async function impostaAnnoIscrizioni(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'L’anno lo sceglie chi gestisce le iscrizioni.' };
  let stagioneId = str(fd, 'stagioneId');
  if (stagioneId === 'nuova') {
    const nome = str(fd, 'nome');
    const inizio = data(fd, 'inizio');
    const fine = data(fd, 'fine');
    if (!nome || !inizio || !fine)
      return { errore: 'Per un anno nuovo servono nome, inizio e fine.' };
    if (fine <= inizio) return { errore: 'La fine viene dopo l’inizio.' };
    if (await prisma.stagione.findUnique({ where: { nome } }))
      return { errore: `C’è già una stagione «${nome}»: sceglila dall’elenco.` };
    stagioneId = (await prisma.stagione.create({ data: { nome, inizio, fine } })).id;
  }
  if (!(await prisma.stagione.findUnique({ where: { id: stagioneId } })))
    return { errore: 'Scegli l’anno.' };
  await prisma.impostazioni.upsert({
    where: { id: 'app' },
    create: { stagioneIscrizioniId: stagioneId },
    update: { stagioneIscrizioniId: stagioneId },
  });
  aggiorna();
  revalidatePath('/admin/stagioni');
  return { ok: 'Anno delle iscrizioni impostato.' };
}

// ------------------------------------------------------------------ modelli

export async function salvaModello(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'I modelli li prepara chi gestisce le iscrizioni.' };
  const id = str(fd, 'id');
  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Dai un nome al modello (es. «Reiscrizione tesserati»).' };
  const campi: Record<string, RegolaCampo> = {};
  for (const c of CAMPI_DATI) {
    const v = str(fd, `campo_${c.chiave}`);
    if (v === 'obbligatorio' || v === 'facoltativo') campi[c.chiave] = v;
  }
  // un modello nuovo parte coi dati del tesseramento: poi si tolgono
  if (!id && Object.keys(campi).length === 0) Object.assign(campi, CAMPI_DI_SERIE);
  // il logo dell'intestazione: PNG o JPG, com'è (il PDF li prende solo così)
  let logo: { logoPath: string | null } | null = null;
  const fileLogo = fd.get('logo');
  if (fileLogo instanceof File && fileLogo.size > 0) {
    if (fileLogo.size > 3 * 1024 * 1024) return { errore: 'Logo troppo grande: massimo 3 MB.' };
    const b = Buffer.from(await fileLogo.arrayBuffer());
    const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e;
    const jpg = b[0] === 0xff && b[1] === 0xd8;
    if (!png && !jpg) return { errore: 'Il logo deve essere un PNG o un JPG.' };
    await mkdir(path.join(UPLOAD_DIR, 'rinnovi', 'loghi'), { recursive: true });
    const rel = path.posix.join('rinnovi', 'loghi', `${randomUUID()}${png ? '.png' : '.jpg'}`);
    await writeFile(percorsoAssoluto(rel), b);
    logo = { logoPath: rel };
  } else if (bool(fd, 'togliLogo')) logo = { logoPath: null };
  const valori = {
    nome,
    descrizione: strOpt(fd, 'descrizione'),
    tipo: enumVal(fd, 'tipo', ['ISCRIZIONE', 'REISCRIZIONE'] as const, 'REISCRIZIONE'),
    attivo: id ? bool(fd, 'attivo') : true,
    campi: campi as Prisma.InputJsonValue,
    inoltroOggetto: strOpt(fd, 'inoltroOggetto'),
    inoltroTesto: strOpt(fd, 'inoltroTesto'),
    ...(fd.has('messaggioFine') ? { messaggioFine: strOpt(fd, 'messaggioFine') } : {}),
    ...(fd.has('intestazione') ? { intestazione: strOpt(fd, 'intestazione') } : {}),
    ...(fd.has('causale') ? { causale: strOpt(fd, 'causale') } : {}),
    ...(logo ?? {}),
  };
  const [inoltroA, inoltroCc, inoltroCcn] = await Promise.all([
    vociScelte(fd, 'inoltroA'),
    vociScelte(fd, 'inoltroCc'),
    vociScelte(fd, 'inoltroCcn'),
  ]);
  if (inoltroA.length === 0 && inoltroCc.length + inoltroCcn.length > 0)
    return { errore: 'Per l’inoltro scegli almeno un indirizzo in «A».' };
  if (id) {
    await prisma.modelloIscrizione.update({
      where: { id },
      data: {
        ...valori,
        inoltroA: { set: inoltroA },
        inoltroCc: { set: inoltroCc },
        inoltroCcn: { set: inoltroCcn },
      },
    });
    aggiorna();
    revalidatePath(`/admin/rinnovi/modelli/${id}`);
    return { ok: 'Modello salvato.' };
  }
  const ultimo = await prisma.modelloIscrizione.aggregate({ _max: { ordine: true } });
  const m = await prisma.modelloIscrizione.create({
    data: {
      ...valori,
      inoltroA: { connect: inoltroA },
      inoltroCc: { connect: inoltroCc },
      inoltroCcn: { connect: inoltroCcn },
      ordine: (ultimo._max.ordine ?? -1) + 1,
    },
  });
  aggiorna();
  redirect(`/admin/rinnovi/modelli/${m.id}`);
}

/**
 * Duplica un modello in tutto: i dati da chiedere, i passi coi loro testi e i
 * PDF dei moduli (copiati, non condivisi: cambiarne uno non tocca l'altro), il
 * logo e l'intestazione, le voci della quota, l'inoltro e il ringraziamento.
 * Le pratiche no: la copia nasce senza.
 */
export async function duplicaModello(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const m = await prisma.modelloIscrizione.findUnique({
    where: { id: str(fd, 'id') },
    include: {
      passi: true,
      quote: true,
      inoltroA: { select: { id: true } },
      inoltroCc: { select: { id: true } },
      inoltroCcn: { select: { id: true } },
    },
  });
  if (!m) return { errore: 'Modello non trovato.' };
  const copia = async (rel: string | null, cartella: string) =>
    rel ? await copiaAllegato(rel, cartella).catch(() => null) : null;
  const [logoPath, pdf] = await Promise.all([
    copia(m.logoPath, 'rinnovi/loghi'),
    Promise.all(m.passi.map((p) => copia(p.pdfPath, 'rinnovi/modelli'))),
  ]);
  const ultimo = await prisma.modelloIscrizione.aggregate({ _max: { ordine: true } });
  const nuovo = await prisma.modelloIscrizione.create({
    data: {
      nome: `${m.nome} (copia)`,
      descrizione: m.descrizione,
      tipo: m.tipo,
      attivo: m.attivo,
      ordine: (ultimo._max.ordine ?? -1) + 1,
      campi: m.campi as Prisma.InputJsonValue,
      inoltroA: { connect: m.inoltroA },
      inoltroCc: { connect: m.inoltroCc },
      inoltroCcn: { connect: m.inoltroCcn },
      inoltroOggetto: m.inoltroOggetto,
      inoltroTesto: m.inoltroTesto,
      logoPath,
      intestazione: m.intestazione,
      messaggioFine: m.messaggioFine,
      causale: m.causale,
      passi: {
        create: m.passi.map((p, i) => ({
          ordine: p.ordine,
          tipo: p.tipo,
          titolo: p.titolo,
          testo: p.testo,
          obbligatorio: p.obbligatorio,
          inoltra: p.inoltra,
          pdfPath: pdf[i],
          pdfNome: pdf[i] ? p.pdfNome : null,
          mappaCampi: p.mappaCampi as Prisma.InputJsonValue,
        })),
      },
      quote: {
        create: m.quote.map((v) => ({
          ordine: v.ordine,
          tariffaId: v.tariffaId,
          nome: v.nome,
          importo: v.importo,
          cassaId: v.cassaId,
        })),
      },
    },
  });
  aggiorna();
  redirect(`/admin/rinnovi/modelli/${nuovo.id}`);
}

/** Il nome e la descrizione di un modello, da soli: «Rinomina». */
export async function rinominaModello(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const id = str(fd, 'id');
  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Scrivi il nome del modello.' };
  await prisma.modelloIscrizione.update({
    where: { id },
    data: { nome, descrizione: strOpt(fd, 'descrizione') },
  });
  aggiorna();
  revalidatePath(`/admin/rinnovi/modelli/${id}`);
  return { ok: 'Modello rinominato.' };
}

export async function eliminaModello(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const id = str(fd, 'id');
  const usato = await prisma.praticaIscrizione.count({ where: { modelloId: id } });
  if (usato > 0) {
    await prisma.modelloIscrizione.update({ where: { id }, data: { attivo: false } });
    aggiorna();
    return { ok: 'Il modello ha già delle pratiche: l’ho disattivato invece di cancellarlo.' };
  }
  await prisma.modelloIscrizione.delete({ where: { id } });
  aggiorna();
  redirect('/admin/rinnovi?scheda=modelli');
}

// ------------------------------------------------------------------ passi

const REGOLE_PDF: RegoleFile = {
  estensioni: ['.pdf'],
  tipoDa: () => 'application/pdf',
  spiegazione: 'Serve un PDF.',
};

export async function salvaPasso(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const id = str(fd, 'id');
  const modelloId = str(fd, 'modelloId');
  const titolo = str(fd, 'titolo');
  if (!titolo) return { errore: 'Dai un titolo al passo (es. «Liberatoria foto»).' };
  const tipo = enumVal(fd, 'tipo', ['LETTURA', 'FIRMA'] as const, 'LETTURA');
  const testo = str(fd, 'testo');

  const prima = id ? await prisma.passoIscrizione.findUnique({ where: { id } }) : null;
  let pdf: { pdfPath: string | null; pdfNome: string | null } | null = null;
  const file = fd.get('pdf');
  if (file instanceof File && file.size > 0) {
    try {
      // il PDF di un modulo non si alleggerisce: i campi devono restare quelli
      const buffer = Buffer.from(await file.arrayBuffer());
      if (!buffer.subarray(0, 5).toString().startsWith('%PDF')) return { errore: 'Serve un PDF.' };
      const dir = path.join(UPLOAD_DIR, 'rinnovi', 'modelli');
      await mkdir(dir, { recursive: true });
      const rel = path.posix.join('rinnovi', 'modelli', `${randomUUID()}.pdf`);
      await writeFile(percorsoAssoluto(rel), buffer);
      pdf = { pdfPath: rel, pdfNome: file.name.slice(0, 200) };
    } catch (e) {
      return { errore: (e as Error).message };
    }
  } else if (bool(fd, 'togliPdf')) pdf = { pdfPath: null, pdfNome: null };

  if (tipo === 'LETTURA' && !testo) return { errore: 'Scrivi il testo da leggere.' };
  if (tipo === 'FIRMA' && !testo && !(pdf?.pdfPath ?? prima?.pdfPath))
    return { errore: 'Per un documento da firmare serve il testo o un PDF con i campi.' };

  // l'abbinamento campo del PDF → dato: «mappa_<campo>»
  const mappa: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith('mappa_') && typeof v === 'string' && v) mappa[k.slice(6)] = v;
  }

  const valori = {
    tipo,
    titolo,
    testo,
    obbligatorio: bool(fd, 'obbligatorio'),
    inoltra: tipo === 'FIRMA' && bool(fd, 'inoltra'),
    mappaCampi: mappa as Prisma.InputJsonValue,
    ...(pdf ?? {}),
  };
  if (id) await prisma.passoIscrizione.update({ where: { id }, data: valori });
  else {
    const ultimo = await prisma.passoIscrizione.aggregate({
      where: { modelloId },
      _max: { ordine: true },
    });
    await prisma.passoIscrizione.create({
      data: { ...valori, modelloId, ordine: (ultimo._max.ordine ?? -1) + 1 },
    });
  }
  aggiorna();
  revalidatePath(`/admin/rinnovi/modelli/${modelloId}`);
  return { ok: pdf?.pdfPath ? 'Salvato: ora abbina i campi del PDF ai dati.' : 'Passo salvato.' };
}

/**
 * Copia in fondo a un modello i passi scelti da altri modelli (es. i documenti
 * del rinnovo nella nuova iscrizione): testo, impostazioni e PDF con i campi,
 * ognuno con la sua copia del file, così cambiarne uno non tocca l'altro.
 */
export async function copiaPassi(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const modelloId = str(fd, 'modelloId');
  const ids = fd.getAll('passo').filter((v): v is string => typeof v === 'string' && !!v);
  if (!ids.length) return { errore: 'Scegli almeno un passo da copiare.' };
  const [modello, passi] = await Promise.all([
    prisma.modelloIscrizione.findUnique({ where: { id: modelloId }, select: { id: true } }),
    prisma.passoIscrizione.findMany({
      where: { id: { in: ids }, modelloId: { not: modelloId } },
      orderBy: [{ modelloId: 'asc' }, { ordine: 'asc' }],
    }),
  ]);
  if (!modello) return { errore: 'Modello non trovato.' };
  if (!passi.length) return { errore: 'Nessuno dei passi scelti esiste più.' };
  // nell'ordine in cui sono stati spuntati i modelli, e dentro ognuno nel suo ordine
  passi.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const pdf = await Promise.all(
    passi.map((p) =>
      p.pdfPath ? copiaAllegato(p.pdfPath, 'rinnovi/modelli').catch(() => null) : null,
    ),
  );
  const ultimo = await prisma.passoIscrizione.aggregate({
    where: { modelloId },
    _max: { ordine: true },
  });
  const base = (ultimo._max.ordine ?? -1) + 1;
  await prisma.passoIscrizione.createMany({
    data: passi.map((p, i) => ({
      modelloId,
      ordine: base + i,
      tipo: p.tipo,
      titolo: p.titolo,
      testo: p.testo,
      obbligatorio: p.obbligatorio,
      inoltra: p.inoltra,
      pdfPath: pdf[i],
      pdfNome: pdf[i] ? p.pdfNome : null,
      mappaCampi: p.mappaCampi as Prisma.InputJsonValue,
    })),
  });
  const persi = passi.filter((p, i) => p.pdfPath && !pdf[i]).map((p) => `«${p.titolo}»`);
  aggiorna();
  revalidatePath(`/admin/rinnovi/modelli/${modelloId}`);
  if (persi.length)
    return {
      ok: `Copiati ${passi.length} passi, ma il PDF di ${persi.join(', ')} non si è trovato: ricaricalo nel passo.`,
    };
  return { ok: passi.length === 1 ? 'Passo copiato.' : `Copiati ${passi.length} passi.` };
}

export async function eliminaPasso(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const p = await prisma.passoIscrizione.delete({ where: { id: str(fd, 'id') } });
  revalidatePath(`/admin/rinnovi/modelli/${p.modelloId}`);
  return { ok: 'Passo tolto.' };
}

export async function riordinaPassi(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const ids = str(fd, 'ids').split(',').filter(Boolean);
  await prisma.$transaction(
    ids.map((id, i) => prisma.passoIscrizione.update({ where: { id }, data: { ordine: i } })),
  );
  revalidatePath(`/admin/rinnovi/modelli/${str(fd, 'id')}`);
  return {};
}

/** Il testo di un .docx, in Markdown: la base da cui fare il documento. */
export async function leggiDocx(fd: FormData): Promise<{ testo?: string; errore?: string }> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const file = fd.get('docx');
  if (!(file instanceof File) || !file.size) return { errore: 'Scegli un file .docx.' };
  if (file.size > 10 * 1024 * 1024) return { errore: 'File troppo grande.' };
  try {
    return { testo: await markdownDaDocx(Buffer.from(await file.arrayBuffer())) };
  } catch (e) {
    return { errore: (e as Error).message || 'Non riesco a leggere il file.' };
  }
}

/** I campi del PDF di un passo, per abbinarli. */
export async function campiPdfPasso(passoId: string): Promise<string[]> {
  if (!(await gestore())) return [];
  const p = await prisma.passoIscrizione.findUnique({ where: { id: passoId } });
  if (!p?.pdfPath) return [];
  return campiDelPdf(await readFile(percorsoAssoluto(p.pdfPath))).catch(() => []);
}

// ------------------------------------------------------------------ invio

/** I due gruppi del modulo d'invio: chi è spuntato, ognuno col modello del suo gruppo. */
async function gruppiDalModulo(fd: FormData): Promise<{ gruppi?: GruppoInvio[]; errore?: string }> {
  const gruppi = [
    {
      gruppo: 'squadra' as const,
      modelloId: str(fd, 'modelloSquadra'),
      persone: fd.getAll('squadra').map(String),
    },
    {
      gruppo: 'nuovi' as const,
      modelloId: str(fd, 'modelloNuovi'),
      persone: fd.getAll('nuovi').map(String),
    },
  ].filter((g) => g.persone.length > 0);
  if (gruppi.length === 0) return { errore: 'Spunta almeno una persona.' };
  for (const g of gruppi)
    if (
      !g.modelloId ||
      !(await prisma.modelloIscrizione.findFirst({ where: { id: g.modelloId, attivo: true } }))
    )
      return { errore: 'Scegli il modello per ogni gruppo con persone spuntate.' };
  return { gruppi };
}

/** L'ora dell'invio programmato: dev'essere più avanti di adesso. */
function quandoDalModulo(fd: FormData): { quando?: Date; errore?: string } {
  const quando = data(fd, 'quando');
  if (!quando || isNaN(quando.getTime())) return { errore: 'Scegli il giorno e l’ora dell’invio.' };
  if (quando.getTime() < Date.now() + 60_000)
    return {
      errore:
        'L’invio programmato va messo più avanti di adesso. Per mandarle ora scegli «Adesso».',
    };
  if (quando.getFullYear() > new Date().getFullYear() + 2)
    return { errore: `L’anno ${quando.getFullYear()} non sembra giusto: controlla la data.` };
  return { quando };
}

/**
 * Manda le pratiche, subito o a una data: «Adesso» le crea qui, «Programma»
 * mette l'invio in calendario e partono da sole all'ora scelta.
 */
export async function inviaPratiche(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await mittente();
  if (!me) return { errore: 'Non hai il permesso di mandare le iscrizioni.' };
  const stagione = await stagioneIscrizioni();
  const { gruppi, errore } = await gruppiDalModulo(fd);
  if (!gruppi) return { errore };

  if (str(fd, 'modo') === 'programma') {
    const q = quandoDalModulo(fd);
    if (!q.quando) return { errore: q.errore };
    await prisma.invioIscrizioni.create({
      data: {
        stagioneId: stagione.id,
        quando: q.quando,
        gruppi: gruppi as Prisma.InputJsonValue,
        creatoDaId: me.id,
      },
    });
    aggiorna();
    const quante = gruppi.reduce((t, g) => t + g.persone.length, 0);
    return {
      ok: `Programmato: ${quante} ${quante === 1 ? 'pratica partirà' : 'pratiche partiranno'} il ${fmtDateTime(q.quando)}.`,
    };
  }

  const esito = await creaPratiche(stagione.id, gruppi, me.id);
  // la notifica e l'email a ognuno: dopo la risposta, chi gestisce non aspetta
  after(() => avvisaInvito(esito.avvisati).catch(() => null));
  aggiorna();
  return {
    ok:
      esito.mandate === 0
        ? 'Avevano già tutti una pratica per quest’anno.'
        : `${testoEsito(esito)} per il ${stagione.nome}.`,
  };
}

/** Un invio programmato si cambia finché non è partito: quando, chi, con che modello. */
export async function salvaInvioProgrammato(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await mittente();
  if (!me) return { errore: 'Non hai il permesso di mandare le iscrizioni.' };
  const id = str(fd, 'invioId');
  const { gruppi, errore } = await gruppiDalModulo(fd);
  if (!gruppi) return { errore };
  const q = quandoDalModulo(fd);
  if (!q.quando) return { errore: q.errore };
  const fatto = await prisma.invioIscrizioni.updateMany({
    where: { id, inviatoIl: null },
    data: { quando: q.quando, gruppi: gruppi as Prisma.InputJsonValue },
  });
  if (fatto.count === 0) return { errore: 'Questo invio è già partito: non si cambia più.' };
  aggiorna();
  return { ok: `Invio aggiornato: parte il ${fmtDateTime(q.quando)}.` };
}

/** «Manda ora»: l'invio programmato parte adesso, invece che alla sua ora. */
export async function mandaOraInvio(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await mittente();
  if (!me) return { errore: 'Non hai il permesso di mandare le iscrizioni.' };
  const esito = await partiInvio(str(fd, 'id'));
  aggiorna();
  if (!esito) return { errore: 'Questo invio è già partito.' };
  return { ok: testoEsito(esito) + '.' };
}

/** Toglie un invio programmato che non è ancora partito. */
export async function eliminaInvioProgrammato(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await mittente();
  if (!me) return { errore: 'Non hai il permesso di mandare le iscrizioni.' };
  const tolto = await prisma.invioIscrizioni.deleteMany({
    where: { id: str(fd, 'id'), inviatoIl: null },
  });
  aggiorna();
  if (tolto.count === 0) return { errore: 'Questo invio è già partito.' };
  return { ok: 'Invio programmato tolto: non partirà.' };
}

/**
 * Chi gestisce rimanda una pratica rifiutata: torna nel riquadro d'oro della
 * persona, da accettare, e le arriva di nuovo la notifica. Quello che aveva
 * già fatto (dati, letture, firme) resta.
 */
export async function rimandaPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await gestore();
  if (!me) return { errore: 'Le iscrizioni le rimanda chi le gestisce.' };
  const pr = await prisma.praticaIscrizione.findUnique({
    where: { id: str(fd, 'id') },
    include: { stagione: { select: { nome: true } } },
  });
  if (!pr) return { errore: 'Pratica non trovata.' };
  if (pr.stato !== 'RIFIUTATA') return { errore: 'Si rimanda solo una pratica rifiutata.' };
  await prisma.$transaction(async (tx) => {
    await tx.praticaIscrizione.update({
      where: { id: pr.id },
      data: {
        stato: 'INVIATA',
        inviataIl: new Date(),
        inviataDaId: me.id,
        rifiutataIl: null,
        motivoRifiuto: null,
      },
    });
    await registra(pr.id, 'INVIATA', 'Rimandata dopo il rifiuto', me.id, tx);
  });
  after(() => avvisaInvito([pr.id], true).catch(() => null));
  aggiorna();
  revalidatePath(`/admin/rinnovi/pratiche/${pr.id}`);
  return { ok: 'Pratica rimandata: la ritrova nel riquadro d’oro.' };
}

/** Chi gestisce toglie una pratica non completata (mandata per sbaglio). */
export async function togliPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const pr = await prisma.praticaIscrizione.findUnique({
    where: { id: str(fd, 'id') },
  });
  if (!pr) return { errore: 'Pratica non trovata.' };
  if (pr.stato === 'COMPLETATA') return { errore: 'È completata: la persona è già in squadra.' };
  await prisma.$transaction(async (tx) => {
    await togliQuoteNonPagate(tx, pr.id);
    await tx.praticaIscrizione.delete({ where: { id: pr.id } });
  });
  aggiorna();
  return { ok: 'Pratica tolta.' };
}

/** Le quote di una pratica ancora da pagare (e non toccate) spariscono. */
async function togliQuoteNonPagate(tx: Prisma.TransactionClient, praticaId: string) {
  await tx.payment.deleteMany({
    where: { praticaId, status: 'DA_PAGARE', pagato: 0, dichiaratoIl: null },
  });
}

// ------------------------------------------------------------------ quote del modello

/**
 * Una voce della quota: dal listino (la tariffa scelta) o a mano (nome,
 * importo, cassa).
 */
export async function aggiungiVoceQuota(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const modelloId = str(fd, 'modelloId');
  const tariffaId = str(fd, 'tariffaId');
  let dati: { nome: string; importo: number; cassaId: string | null; tariffaId: string | null };
  if (tariffaId) {
    const t = await prisma.tariffa.findUnique({ where: { id: tariffaId } });
    if (!t) return { errore: 'Voce del listino non trovata.' };
    dati = { nome: t.nome, importo: Number(t.importo), cassaId: t.cassaId, tariffaId: t.id };
  } else {
    const nome = str(fd, 'nome');
    const importo = num(fd, 'importo');
    if (!nome) return { errore: 'Scrivi come si chiama la voce (es. «Tesseramento FIGT»).' };
    if (importo == null || importo <= 0) return { errore: 'Scrivi l’importo.' };
    const cassaId = str(fd, 'cassaId') || null;
    if (cassaId && !(await prisma.cassa.findUnique({ where: { id: cassaId } })))
      return { errore: 'Cassa non trovata.' };
    dati = { nome, importo, cassaId, tariffaId: null };
  }
  const ultimo = await prisma.voceQuotaModello.aggregate({
    where: { modelloId },
    _max: { ordine: true },
  });
  await prisma.voceQuotaModello.create({
    data: { ...dati, modelloId, ordine: (ultimo._max.ordine ?? -1) + 1 },
  });
  revalidatePath(`/admin/rinnovi/modelli/${modelloId}`);
  aggiorna();
  return { ok: 'Voce aggiunta.' };
}

export async function eliminaVoceQuota(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const v = await prisma.voceQuotaModello.delete({ where: { id: str(fd, 'id') } });
  revalidatePath(`/admin/rinnovi/modelli/${v.modelloId}`);
  return { ok: 'Voce tolta.' };
}

// ------------------------------------------------------------------ operatore

async function miaPratica(id: string) {
  const me = await requireUser();
  const pr = await prisma.praticaIscrizione.findUnique({ where: { id }, include: includePratica });
  if (!pr || pr.userId !== me.id) return { me, pr: null };
  return { me, pr };
}

/** Accetto: la pratica si apre, e nasce la quota da pagare. */
export async function accettaPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, pr } = await miaPratica(str(fd, 'id'));
  if (!pr) return { errore: 'Pratica non trovata.' };
  if (pr.stato !== 'INVIATA' && pr.stato !== 'RIFIUTATA') return { errore: 'L’hai già accettata.' };
  // il merchandising spuntato accettando: si controlla prima, un articolo
  // finito si dice subito e l'iscrizione resta da accettare
  const merch = await verificaScelte(pr.modelloId, scelteDaForm(fd));
  if (merch.errore) return { errore: merch.errore };
  await prisma.$transaction(async (tx) => {
    // una quota per voce, ognuna nella sua cassa: le voci dal listino prendono
    // importo, nome e cassa della tariffa di adesso
    const gia = await tx.payment.count({
      where: { praticaId: pr.id, status: { not: 'ANNULLATO' } },
    });
    if (gia === 0) {
      for (const v of pr.modello.quote) {
        const t = v.tariffa?.attiva ? v.tariffa : null;
        const importo = importoVoce(v);
        if (importo <= 0) continue;
        await tx.payment.create({
          data: {
            userId: me.id,
            tipo: 'ISCRIZIONE',
            descrizione: `${t?.nome ?? v.nome} · ${pr.stagione.nome}`,
            importo,
            status: 'DA_PAGARE',
            cassaId: t ? t.cassaId : v.cassaId,
            praticaId: pr.id,
            recordedById: pr.inviataDaId,
          },
        });
      }
    }
    await tx.praticaIscrizione.update({
      where: { id: pr.id },
      data: { stato: 'ACCETTATA', accettataIl: new Date(), rifiutataIl: null, motivoRifiuto: null },
    });
    await registra(pr.id, 'ACCETTATA', null, me.id, tx);
    const ordinato = await creaOrdineIscrizione(me.id, pr.id, merch.righe ?? [], tx);
    if (ordinato) await registra(pr.id, 'ORDINE', ordinato, me.id, tx);
  });
  aggiorna();
  redirect(`/iscrizione/${pr.id}`);
}

/**
 * Il merchandising spuntato dopo aver accettato, o a iscrizione finita: ne
 * nasce un ordine come dal carrello, con la sua quota fra i pagamenti.
 */
export async function ordinaDaPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, pr } = await miaPratica(str(fd, 'id'));
  if (!pr) return { errore: 'Pratica non trovata.' };
  if (pr.stato !== 'ACCETTATA' && pr.stato !== 'COMPLETATA')
    return { errore: 'Prima accetta l’iscrizione.' };
  const scelte = scelteDaForm(fd);
  if (!scelte.length) return { errore: 'Spunta almeno un articolo.' };
  const merch = await verificaScelte(pr.modelloId, scelte);
  if (merch.errore) return { errore: merch.errore };
  const ordinato = await creaOrdineIscrizione(me.id, pr.id, merch.righe ?? []);
  if (ordinato) await registra(pr.id, 'ORDINE', ordinato, me.id);
  aggiorna();
  revalidatePath(`/iscrizione/${pr.id}`);
  revalidatePath('/admin/ordini');
  revalidatePath('/pagamenti');
  return { ok: `Ordinato: ${ordinato}. La quota è fra i tuoi pagamenti.` };
}

/** Gli articoli del merchandising che un modello propone (le spunte di chi gestisce). */
export async function salvaArticoliModello(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const modelloId = str(fd, 'modelloId');
  const voci = fd.getAll('voce').filter((v): v is string => typeof v === 'string' && !!v);
  const valide = await prisma.voceAnnuncio.findMany({
    where: { id: { in: voci }, annuncio: { ufficiale: true } },
    select: { id: true },
  });
  const ok = voci.filter((v) => valide.some((x) => x.id === v));
  await prisma.$transaction([
    prisma.articoloModello.deleteMany({ where: { modelloId, voceId: { notIn: ok } } }),
    ...ok.map((voceId, i) =>
      prisma.articoloModello.upsert({
        where: { modelloId_voceId: { modelloId, voceId } },
        create: { modelloId, voceId, ordine: i },
        update: { ordine: i },
      }),
    ),
  ]);
  revalidatePath(`/admin/rinnovi/modelli/${modelloId}`);
  return {
    ok: ok.length
      ? `Proposti ${ok.length} articoli del merchandising.`
      : 'Nessun articolo proposto.',
  };
}

/** Rifiuto: la pratica si chiude, e la quota non pagata sparisce. */
export async function rifiutaPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { pr } = await miaPratica(str(fd, 'id'));
  if (!pr) return { errore: 'Pratica non trovata.' };
  if (pr.stato === 'COMPLETATA') return { errore: 'È già completata.' };
  await prisma.$transaction(async (tx) => {
    await togliQuoteNonPagate(tx, pr.id);
    await tx.praticaIscrizione.update({
      where: { id: pr.id },
      data: { stato: 'RIFIUTATA', rifiutataIl: new Date(), motivoRifiuto: strOpt(fd, 'motivo') },
    });
    await registra(pr.id, 'RIFIUTATA', strOpt(fd, 'motivo'), pr.userId, tx);
  });
  aggiorna();
  redirect('/dashboard');
}

/** «Ok» sul riquadro d'oro della pratica completata: non si mostra più. */
export async function chiudiRiquadroPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me } = await miaPratica(str(fd, 'id'));
  await prisma.praticaIscrizione.updateMany({
    where: { id: str(fd, 'id'), userId: me.id, stato: 'COMPLETATA' },
    data: { vistaIl: new Date() },
  });
  revalidatePath('/dashboard');
  return {};
}

/** I dati personali: quelli che il modello chiede, obbligatori dove deve. */
export async function salvaDatiPratica(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, pr } = await miaPratica(str(fd, 'id'));
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  const campi = campiDi(pr.modello.campi);
  const dati: Record<string, string | Date | null> = {};
  for (const c of CAMPI_DATI) {
    const regola = campi[c.chiave];
    if (!regola) continue;
    const v = str(fd, c.chiave);
    if (regola === 'obbligatorio' && !v) return { errore: `Manca: ${c.etichetta}.` };
    if (c.tipo === 'data') dati[c.chiave] = v ? data(fd, c.chiave) : null;
    else if (c.tipo === 'cf') {
      if (v && !/^[A-Z0-9]{16}$/i.test(v)) return { errore: 'Il codice fiscale ha 16 caratteri.' };
      dati[c.chiave] = v ? v.toUpperCase() : null;
    } else if (c.tipo === 'prov') dati[c.chiave] = v ? v.toUpperCase().slice(0, 2) : null;
    else dati[c.chiave] = v || null;
  }
  if (campi.nome && !dati.nome) delete dati.nome;
  if (campi.cognome && !dati.cognome) delete dati.cognome;
  await prisma.$transaction([
    prisma.user.update({ where: { id: me.id }, data: dati }),
    prisma.praticaIscrizione.update({ where: { id: pr.id }, data: { datiIl: new Date() } }),
  ]);
  await registra(pr.id, 'DATI', pr.datiIl ? 'Dati aggiornati' : 'Dati confermati', me.id);
  await verificaPratica(pr.id);
  aggiorna();
  // fatto un passo si va al prossimo da fare
  redirect(`/iscrizione/${pr.id}`);
}

/** Una lettura: «sì» (accetto) o «no» (solo dove è facoltativo). */
export async function rispondiLettura(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { pr } = await miaPratica(str(fd, 'id'));
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  const passo = pr.modello.passi.find((p) => p.id === str(fd, 'passoId'));
  if (!passo) return { errore: 'Passo non trovato.' };
  const accettato = str(fd, 'accetto') === '1';
  if (!accettato && passo.obbligatorio) return { errore: 'Questo va accettato per iscriversi.' };
  await prisma.rispostaPasso.upsert({
    where: { praticaId_passoId: { praticaId: pr.id, passoId: passo.id } },
    create: { praticaId: pr.id, passoId: passo.id, accettato },
    update: { accettato, fattoIl: new Date() },
  });
  await registra(
    pr.id,
    'LETTURA',
    `${accettato ? 'Accettato' : 'Non accettato'} «${passo.titolo}»`,
    pr.userId,
  );
  await verificaPratica(pr.id);
  aggiorna();
  redirect(`/iscrizione/${pr.id}`);
}

async function salvaPdf(bytes: Uint8Array) {
  const dir = path.join(UPLOAD_DIR, 'rinnovi', 'firmati');
  await mkdir(dir, { recursive: true });
  const rel = path.posix.join('rinnovi', 'firmati', `${randomUUID()}.pdf`);
  await writeFile(percorsoAssoluto(rel), bytes);
  return rel;
}

/** Firma col dito: il PDF firmato lo facciamo noi. */
export async function firmaColDito(
  praticaId: string,
  passoId: string,
  png: string,
): Promise<{ ok?: string; errore?: string }> {
  const { pr } = await miaPratica(praticaId);
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  const passo = pr.modello.passi.find((p) => p.id === passoId && p.tipo === 'FIRMA');
  if (!passo) return { errore: 'Documento non trovato.' };
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png) || png.length > 2_000_000)
    return { errore: 'Firma non valida: riprova.' };
  const bytes = await pdfDelPasso(pr, passo, { png, quando: new Date() });
  const rel = await salvaPdf(bytes);
  await prisma.rispostaPasso.upsert({
    where: { praticaId_passoId: { praticaId: pr.id, passoId } },
    create: {
      praticaId: pr.id,
      passoId,
      modo: 'DITO',
      filePath: rel,
      fileNome: `${passo.titolo}.pdf`,
      fileTipo: 'application/pdf',
      accettato: true,
    },
    update: {
      modo: 'DITO',
      filePath: rel,
      fileNome: `${passo.titolo}.pdf`,
      fileTipo: 'application/pdf',
      accettato: true,
      fattoIl: new Date(),
    },
  });
  await registra(pr.id, 'FIRMA', `Firmato col dito «${passo.titolo}»`, pr.userId);
  await verificaPratica(pr.id);
  aggiorna();
  return { ok: `«${passo.titolo}» è firmato.` };
}

const REGOLE_FIRMATO: RegoleFile = {
  estensioni: ['.pdf', '.jpg', '.jpeg', '.png', '.webp'],
  tipoDa: (e) =>
    e === '.pdf'
      ? 'application/pdf'
      : e === '.png'
        ? 'image/png'
        : e === '.webp'
          ? 'image/webp'
          : 'image/jpeg',
  estensioneDa: (t) =>
    t === 'application/pdf'
      ? '.pdf'
      : t === 'image/png'
        ? '.png'
        : t.startsWith('image/')
          ? '.jpg'
          : null,
  maxBytes: 15 * 1024 * 1024,
  spiegazione: 'Carica il documento firmato come PDF o foto (JPG, PNG).',
};

/** Firmato a mano: si carica il PDF o la foto. */
export async function caricaFirmato(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { pr } = await miaPratica(str(fd, 'id'));
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  const passoId = str(fd, 'passoId');
  const passo = pr.modello.passi.find((p) => p.id === passoId && p.tipo === 'FIRMA');
  if (!passo) return { errore: 'Documento non trovato.' };
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size) return { errore: 'Scegli il file firmato.' };
  let salvato;
  try {
    salvato = await salvaAllegato(file, 'rinnovi/firmati', REGOLE_FIRMATO);
  } catch (e) {
    return { errore: (e as Error).message };
  }
  const dati = {
    modo: 'CARTA' as const,
    filePath: salvato.filePath,
    fileNome: salvato.fileName,
    fileTipo: salvato.mimeType,
    accettato: true,
  };
  await prisma.rispostaPasso.upsert({
    where: { praticaId_passoId: { praticaId: pr.id, passoId } },
    create: { praticaId: pr.id, passoId, ...dati },
    update: { ...dati, fattoIl: new Date() },
  });
  await registra(pr.id, 'FIRMA', `Caricato firmato su carta «${passo.titolo}»`, pr.userId);
  await verificaPratica(pr.id);
  aggiorna();
  redirect(`/iscrizione/${pr.id}?firmato=${passoId}`);
}

/** Un documento facoltativo che non si vuole firmare. */
export async function saltaFirma(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { pr } = await miaPratica(str(fd, 'id'));
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  const passo = pr.modello.passi.find((p) => p.id === str(fd, 'passoId'));
  if (!passo || passo.obbligatorio) return { errore: 'Questo documento va firmato.' };
  await prisma.rispostaPasso.upsert({
    where: { praticaId_passoId: { praticaId: pr.id, passoId: passo.id } },
    create: { praticaId: pr.id, passoId: passo.id, accettato: false },
    update: {
      accettato: false,
      filePath: null,
      fileNome: null,
      fileTipo: null,
      modo: null,
      fattoIl: new Date(),
    },
  });
  await registra(pr.id, 'FIRMA', `Scelto di non firmare «${passo.titolo}»`, pr.userId);
  await verificaPratica(pr.id);
  aggiorna();
  redirect(`/iscrizione/${pr.id}`);
}

/** Rifare un documento: si toglie la firma e si ricomincia da quel passo. */
export async function rifaiFirma(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const { pr } = await miaPratica(str(fd, 'id'));
  if (!pr || pr.stato !== 'ACCETTATA') return { errore: 'Pratica non trovata.' };
  await prisma.rispostaPasso.deleteMany({
    where: { praticaId: pr.id, passoId: str(fd, 'passoId') },
  });
  const rifatto = pr.modello.passi.find((x) => x.id === str(fd, 'passoId'));
  if (rifatto)
    await registra(pr.id, 'FIRMA', `Tolta la firma di «${rifatto.titolo}» per rifarla`, pr.userId);
  aggiorna();
  redirect(`/iscrizione/${pr.id}?p=${str(fd, 'passoId')}`);
}
