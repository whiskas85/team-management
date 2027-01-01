import type { Prisma, StatoOperatore } from '@prisma/client';
import { prisma } from './db';
import { readFile } from 'fs/promises';
import { percorsoAssoluto } from './storage';
import { indirizzoPubblico, inviaEmail } from './posta';
import { avvisa } from './push';
import { componiCorpo } from './email-corpo';
import { stileDellaSquadra } from './email-stile';
import { marchio } from './mia-squadra';
import { linkPubblici } from './email-certificati';
import { markdownInHtml } from './email-corpo';
import { stagioneAttiva } from './stagioni';

/**
 * I rinnovi e le iscrizioni a modelli.
 *
 * Chi gestisce sceglie l'anno (una volta, vale per tutti), prepara i modelli
 * («Iscrizione nuovi», «Reiscrizione tesserati»…) e li manda. La persona la
 * trova nel riquadro d'oro, la accetta e la porta a termine un passo alla
 * volta: i dati, le letture, le firme, la quota. Quando è tutto fatto la
 * pratica si chiude da sola e la persona è in squadra per quell'anno.
 */

// ------------------------------------------------------------------ dati

/** I dati personali che un modello può chiedere, in ordine. */
export const CAMPI_DATI = [
  { chiave: 'nome', etichetta: 'Nome', tipo: 'testo' },
  { chiave: 'cognome', etichetta: 'Cognome', tipo: 'testo' },
  { chiave: 'callsign', etichetta: 'Nome di battaglia', tipo: 'testo' },
  { chiave: 'telefono', etichetta: 'Telefono', tipo: 'tel' },
  { chiave: 'dataNascita', etichetta: 'Data di nascita', tipo: 'data' },
  { chiave: 'luogoNascita', etichetta: 'Luogo di nascita', tipo: 'testo' },
  { chiave: 'codiceFiscale', etichetta: 'Codice fiscale', tipo: 'cf' },
  { chiave: 'professione', etichetta: 'Professione', tipo: 'testo' },
  { chiave: 'indirizzo', etichetta: 'Indirizzo', tipo: 'testo' },
  { chiave: 'cap', etichetta: 'CAP', tipo: 'testo' },
  { chiave: 'citta', etichetta: 'Città', tipo: 'testo' },
  { chiave: 'provincia', etichetta: 'Provincia', tipo: 'prov' },
  { chiave: 'emergenzaNome', etichetta: 'Contatto di emergenza', tipo: 'testo' },
  { chiave: 'emergenzaTel', etichetta: 'Telefono di emergenza', tipo: 'tel' },
  { chiave: 'gruppoSanguigno', etichetta: 'Gruppo sanguigno', tipo: 'testo' },
  { chiave: 'allergie', etichetta: 'Allergie', tipo: 'testo' },
] as const;
export type ChiaveDato = (typeof CAMPI_DATI)[number]['chiave'];
export type RegolaCampo = 'obbligatorio' | 'facoltativo';

/** I campi di un modello, letti in modo sicuro dal JSON. */
export function campiDi(json: Prisma.JsonValue): Partial<Record<ChiaveDato, RegolaCampo>> {
  const o = (json && typeof json === 'object' && !Array.isArray(json) ? json : {}) as Record<
    string,
    unknown
  >;
  const out: Partial<Record<ChiaveDato, RegolaCampo>> = {};
  for (const c of CAMPI_DATI) {
    const v = o[c.chiave];
    if (v === 'obbligatorio' || v === 'facoltativo') out[c.chiave] = v;
  }
  return out;
}

/** I campi di partenza di un modello nuovo: quelli del tesseramento. */
export const CAMPI_DI_SERIE: Partial<Record<ChiaveDato, RegolaCampo>> = {
  nome: 'obbligatorio',
  cognome: 'obbligatorio',
  callsign: 'facoltativo',
  telefono: 'obbligatorio',
  dataNascita: 'obbligatorio',
  luogoNascita: 'obbligatorio',
  codiceFiscale: 'obbligatorio',
  indirizzo: 'obbligatorio',
  cap: 'obbligatorio',
  citta: 'obbligatorio',
  provincia: 'obbligatorio',
  emergenzaNome: 'obbligatorio',
  emergenzaTel: 'obbligatorio',
  gruppoSanguigno: 'facoltativo',
  allergie: 'facoltativo',
};

// ------------------------------------------------------------------ segnaposti

/** I segnaposto che si possono scrivere nei documenti: {nome}, {anno}… */
export const SEGNAPOSTI = [
  { chiave: 'nome', spiega: 'Nome' },
  { chiave: 'cognome', spiega: 'Cognome' },
  { chiave: 'nomeCompleto', spiega: 'Nome e cognome' },
  { chiave: 'callsign', spiega: 'Nome di battaglia' },
  { chiave: 'dataNascita', spiega: 'Data di nascita' },
  { chiave: 'luogoNascita', spiega: 'Luogo di nascita' },
  { chiave: 'codiceFiscale', spiega: 'Codice fiscale' },
  { chiave: 'professione', spiega: 'Professione' },
  { chiave: 'indirizzo', spiega: 'Indirizzo' },
  { chiave: 'cap', spiega: 'CAP' },
  { chiave: 'citta', spiega: 'Città' },
  { chiave: 'provincia', spiega: 'Provincia' },
  { chiave: 'residenza', spiega: 'Indirizzo, CAP, città e provincia' },
  { chiave: 'telefono', spiega: 'Telefono' },
  { chiave: 'email', spiega: 'Email' },
  { chiave: 'anno', spiega: 'L’anno delle iscrizioni' },
  { chiave: 'squadra', spiega: 'Il nome della squadra' },
  { chiave: 'oggi', spiega: 'La data di oggi' },
] as const;

const data = (d: Date | null | undefined) =>
  d
    ? new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeZone: 'Europe/Rome' }).format(d)
    : '';

type PerSegnaposti = {
  nome: string;
  cognome: string;
  callsign: string | null;
  email: string;
  telefono: string | null;
  dataNascita: Date | null;
  luogoNascita: string | null;
  codiceFiscale: string | null;
  professione: string | null;
  indirizzo: string | null;
  cap: string | null;
  citta: string | null;
  provincia: string | null;
};

export const SELEZIONE_SEGNAPOSTI = {
  nome: true,
  cognome: true,
  callsign: true,
  email: true,
  telefono: true,
  dataNascita: true,
  luogoNascita: true,
  codiceFiscale: true,
  professione: true,
  indirizzo: true,
  cap: true,
  citta: true,
  provincia: true,
} as const;

/** I valori dei segnaposto per una persona e un anno. */
export async function valoriSegnaposti(
  u: PerSegnaposti,
  anno: string,
): Promise<Record<string, string>> {
  const { nome: squadra } = await marchio();
  return {
    nome: u.nome,
    cognome: u.cognome,
    nomeCompleto: `${u.nome} ${u.cognome}`,
    callsign: u.callsign ?? '',
    dataNascita: data(u.dataNascita),
    luogoNascita: u.luogoNascita ?? '',
    codiceFiscale: u.codiceFiscale ?? '',
    professione: u.professione ?? '',
    indirizzo: u.indirizzo ?? '',
    cap: u.cap ?? '',
    citta: u.citta ?? '',
    provincia: u.provincia ?? '',
    residenza: [
      u.indirizzo,
      [u.cap, u.citta, u.provincia && `(${u.provincia})`].filter(Boolean).join(' '),
    ]
      .filter(Boolean)
      .join(', '),
    telefono: u.telefono ?? '',
    email: u.email,
    anno,
    squadra,
    oggi: data(new Date()),
  };
}

/**
 * La causale del bonifico: i segnaposto riempiti, quelli senza dato tolti
 * (in una causale una riga da scrivere a mano non serve), spazi in ordine.
 */
export function compilaCausale(testo: string, valori: Record<string, string>) {
  return testo
    .replace(/\{([a-zA-Z]+)\}/g, (tutto, k: string) => (k in valori ? valori[k] : tutto))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Il testo coi segnaposto riempiti. Un dato che manca diventa una riga da
 * scrivere a mano, così il documento si legge lo stesso.
 */
export function compila(testo: string, valori: Record<string, string>) {
  return testo.replace(/\{([a-zA-Z]+)\}/g, (tutto, k: string) =>
    k in valori ? valori[k] || '____________' : tutto,
  );
}

/**
 * Il ringraziamento a iscrizione completata: quello scritto nel modello, coi
 * segnaposto riempiti; se non c'è, quello di serie.
 */
export async function messaggioFine(pr: {
  userId: string;
  stagione: { nome: string };
  modello: { messaggioFine: string | null };
}) {
  const testo = pr.modello.messaggioFine?.trim() || 'Fatto: sei in squadra per il **{anno}**.';
  const u = await prisma.user.findUnique({
    where: { id: pr.userId },
    select: SELEZIONE_SEGNAPOSTI,
  });
  return u ? compila(testo, await valoriSegnaposti(u, pr.stagione.nome)) : testo;
}

// ------------------------------------------------------------------ anno

/** L'anno delle iscrizioni: quello scelto in Rinnovi, se no la stagione in corso. */
export async function stagioneIscrizioni() {
  const imp = await prisma.impostazioni.findUnique({ where: { id: 'app' } });
  if (imp?.stagioneIscrizioniId) {
    const s = await prisma.stagione.findUnique({ where: { id: imp.stagioneIscrizioniId } });
    if (s) return s;
  }
  return stagioneAttiva();
}

// ------------------------------------------------------------------ avanzamento

export const includePratica = {
  modello: {
    include: {
      passi: { orderBy: { ordine: 'asc' as const } },
      inoltroA: { select: { email: true } },
      inoltroCc: { select: { email: true } },
      inoltroCcn: { select: { email: true } },
      quote: { orderBy: { ordine: 'asc' as const }, include: { tariffa: true } },
    },
  },
  risposte: true,
  quote: {
    orderBy: { createdAt: 'asc' as const },
    select: {
      id: true,
      descrizione: true,
      importo: true,
      pagato: true,
      status: true,
      dichiaratoIl: true,
      pagatoIl: true,
      cassa: { select: { nome: true } },
    },
  },
  stagione: { select: { id: true, nome: true } },
} satisfies Prisma.PraticaIscrizioneInclude;

export type PraticaCompleta = Prisma.PraticaIscrizioneGetPayload<{
  include: typeof includePratica;
}>;

export type Passo = PraticaCompleta['modello']['passi'][number];

/** Un passo è fatto? Letture: risposta data (e «sì» se obbligatorio). Firme: c'è il PDF. */
export function passoFatto(p: Passo, r: PraticaCompleta['risposte'][number] | undefined) {
  if (p.tipo === 'LETTURA')
    return r?.accettato === true || (!p.obbligatorio && r?.accettato === false);
  return !!r?.filePath || (!p.obbligatorio && r?.accettato === false);
}

export type QuotaPratica = Pick<
  PraticaCompleta['quote'][number],
  'id' | 'descrizione' | 'importo' | 'pagato' | 'status' | 'dichiaratoIl' | 'pagatoIl'
>;

export type StatoQuotaPratica =
  | 'pagata'
  | 'fuori' // si paga fuori dal gestionale: per la pratica è a posto
  | 'verifica' // la persona dice di aver pagato, la cassa non ha ancora confermato
  | 'parziale'
  | 'aperta'
  | 'annullata';

/** A che punto è una quota della pratica. */
export function statoQuota(q: QuotaPratica): StatoQuotaPratica {
  if (q.status === 'PAGATO') return 'pagata';
  if (q.status === 'NON_GESTITO') return 'fuori';
  if (q.status === 'ANNULLATO') return 'annullata';
  if (q.dichiaratoIl) return 'verifica';
  return q.status === 'PARZIALE' ? 'parziale' : 'aperta';
}

/** Quanto di una quota è pagato, da 0 a 1. */
const partePagata = (q: QuotaPratica) => {
  if (q.status === 'PAGATO' || q.status === 'NON_GESTITO') return 1;
  const importo = Number(q.importo);
  // finché la cassa non la chiude, intera non è
  return importo > 0 ? Math.min(0.99, Math.max(0, Number(q.pagato) / importo)) : 0;
};

/** Quante quote sono pagate e quanto è entrato. Le annullate non contano. */
export function contaQuote(quote: QuotaPratica[]) {
  const vive = quote.filter((q) => q.status !== 'ANNULLATO');
  const stati = vive.map(statoQuota);
  return {
    totale: vive.length,
    pagate: stati.filter((s) => s === 'pagata' || s === 'fuori').length,
    fuori: stati.filter((s) => s === 'fuori').length,
    verifica: stati.filter((s) => s === 'verifica').length,
    importo: vive.reduce((t, q) => t + Number(q.importo), 0),
    // quello che si paga fuori dal gestionale qui non è entrato
    incassato: vive.reduce((t, q) => t + Number(q.pagato), 0),
  };
}

/**
 * Quanto vale una voce della quota: quella presa dal listino segue la tariffa
 * (se è ancora attiva), quella scritta a mano il suo importo.
 */
export const importoVoce = (v: {
  importo: Prisma.Decimal | number;
  tariffa?: { importo: Prisma.Decimal | number; attiva: boolean } | null;
}) => Number(v.tariffa?.attiva ? v.tariffa.importo : v.importo);

export type Tappa = 'accetta' | 'dati' | 'letture' | 'firme' | 'pagamento' | 'fatto';

/** Le quattro parti di una pratica, quante sono fatte, e dove si è arrivati. */
export function avanzamento(pr: PraticaCompleta) {
  const passi = pr.modello.passi;
  const risposta = (id: string) => pr.risposte.find((r) => r.passoId === id);
  const letture = passi.filter((p) => p.tipo === 'LETTURA');
  const firme = passi.filter((p) => p.tipo === 'FIRMA');
  const lettureFatte = letture.filter((p) => passoFatto(p, risposta(p.id))).length;
  const firmeFatte = firme.filter((p) => passoFatto(p, risposta(p.id))).length;
  // le quote nascono accettando: prima si dice il totale delle voci del modello
  const attive = pr.quote.filter((q) => q.status !== 'ANNULLATO');
  const quota =
    pr.stato === 'INVIATA'
      ? pr.modello.quote.reduce((t, v) => t + importoVoce(v), 0)
      : attive.reduce((t, q) => t + Number(q.importo), 0);
  // da accettare, le quote non ci sono ancora: non sono pagate, se ce n'è da pagare
  const pagato =
    pr.stato === 'INVIATA'
      ? quota <= 0
      : attive.every((q) => q.status === 'PAGATO' || q.status === 'NON_GESTITO');
  const dati = !!pr.datiIl;

  // I pezzi, per la barra: accettazione, dati, ogni lettura, ogni firma, ogni
  // quota obbligatoria (quelle del modello: il merchandising scelto è un ordine
  // a parte). Una quota pagata in parte conta per la parte pagata; una solo
  // segnalata no, finché la cassa non conferma. Da accettare, le quote non sono
  // ancora nate ma si sa quante saranno: contano già, se no accettando la
  // percentuale scenderebbe.
  const daPagare =
    pr.stato === 'INVIATA'
      ? pr.modello.quote.filter((v) => importoVoce(v) > 0).length
      : attive.length;
  const quotePagate =
    pr.stato === 'INVIATA' ? 0 : attive.reduce((t, q) => t + partePagata(q), 0);
  const totale = 2 + letture.length + firme.length + daPagare;
  const fatti =
    (pr.stato !== 'INVIATA' ? 1 : 0) +
    (dati ? 1 : 0) +
    lettureFatte +
    firmeFatte +
    quotePagate;

  const tappa: Tappa =
    pr.stato === 'COMPLETATA'
      ? 'fatto'
      : pr.stato === 'INVIATA'
        ? 'accetta'
        : !dati
          ? 'dati'
          : lettureFatte < letture.length
            ? 'letture'
            : firmeFatte < firme.length
              ? 'firme'
              : !pagato
                ? 'pagamento'
                : 'fatto';

  return {
    dati,
    letture: { fatte: lettureFatte, totale: letture.length },
    firme: { fatte: firmeFatte, totale: firme.length },
    pagato,
    dichiarato: !pagato && attive.some((q) => q.dichiaratoIl),
    quota,
    fatti,
    totale,
    // per difetto: 100% solo quando è fatto davvero tutto
    percento: Math.floor((fatti / totale) * 100 + 1e-6),
    tappa,
    completabile: pr.stato === 'ACCETTATA' && tappa === 'fatto',
  };
}

export const ETICHETTA_TAPPA: Record<Tappa, string> = {
  accetta: 'Da accettare',
  dati: 'Dati personali',
  letture: 'Da leggere',
  firme: 'Documenti da firmare',
  pagamento: 'Quota da pagare',
  fatto: 'Completata',
};

// ------------------------------------------------------------------ cronologia

/** Un passaggio nella cronologia della pratica, con data e ora di adesso. */
export async function registra(
  praticaId: string,
  cosa: string,
  dettaglio?: string | null,
  chiId?: string | null,
  db: Pick<typeof prisma, 'eventoPratica'> = prisma,
) {
  await db.eventoPratica.create({
    data: { praticaId, cosa, dettaglio: dettaglio ?? null, chiId: chiId ?? null },
  });
}

// ------------------------------------------------------------------ avvisi

/**
 * L'invito a iscriversi: la notifica sul telefono (a chi le ha accese) e
 * un'email all'indirizzo dell'account, con lo stile della squadra e il link
 * alla pratica. Nella cronologia resta com'è andata.
 */
export async function avvisaInvito(praticaIds: string[], rimandata = false) {
  if (praticaIds.length === 0) return;
  const pratiche = await prisma.praticaIscrizione.findMany({
    where: { id: { in: praticaIds } },
    include: {
      modello: { select: { nome: true, tipo: true, descrizione: true } },
      stagione: { select: { nome: true } },
      user: { select: { id: true, nome: true, email: true } },
    },
  });
  const [{ nome: squadra }, base, stile, { logoUrl }] = await Promise.all([
    marchio(),
    indirizzoPubblico(),
    stileDellaSquadra().catch(() => null),
    linkPubblici(),
  ]);
  for (const pr of pratiche) {
    const cosa = `${pr.modello.tipo === 'ISCRIZIONE' ? 'iscrizione' : 'reiscrizione'} ${pr.stagione.nome}`;
    await avvisa([pr.userId], {
      titolo: `La tua ${cosa}`,
      testo: rimandata
        ? 'Ti abbiamo rimandato l’iscrizione: aprila per accettarla e completarla.'
        : 'È arrivata la tua iscrizione: aprila per accettarla e completarla.',
      url: `/iscrizione/${pr.id}`,
      tag: `iscrizione-${pr.id}`,
    }).catch(() => null);
    if (!pr.user.email) continue;
    const link = `${base}/iscrizione/${pr.id}`;
    const testo = [
      `Ciao ${pr.user.nome},`,
      '',
      rimandata
        ? `ti abbiamo rimandato la tua **${cosa}** a ${squadra}.`
        : `è arrivata la tua **${cosa}** a ${squadra}.`,
      ...(pr.modello.descrizione ? ['', pr.modello.descrizione] : []),
      '',
      'Aprila dal gestionale per accettarla e completarla un passo alla volta: i tuoi dati, i testi da leggere, i documenti da firmare e la quota.',
      '',
      `[Apri la tua iscrizione](${link})`,
    ].join('\n');
    // il logo della firma: senza l'indirizzo vero nell'email restava il segnaposto e l'immagine rotta
    const corpo = componiCorpo('MARKDOWN', testo, { logoUrl }, stile);
    const esito = await inviaEmail({
      tipo: 'iscrizioni',
      a: pr.user.email,
      oggetto: `${squadra}: la tua ${cosa}`,
      testo: corpo.testo,
      html: corpo.html,
    });
    await registra(
      pr.id,
      'AVVISO',
      esito.errore
        ? `Email non partita: ${esito.errore}`
        : `Notifica ed email mandate a ${pr.user.email}`,
    );
  }
}

// ------------------------------------------------------------------ chiusura

/**
 * Se la pratica ha tutto, la chiude: la persona entra in squadra per l'anno
 * della pratica (iscrizione attiva, la tessera federale da recuperare). Si
 * chiama dopo ogni passo e quando si guarda la pratica: il pagamento lo
 * conferma la cassa, altrove, e la pratica se ne accorge la volta dopo.
 */
export async function verificaPratica(id: string): Promise<boolean> {
  const pr = await prisma.praticaIscrizione.findUnique({ where: { id }, include: includePratica });
  if (!pr) return false;
  // i documenti si inoltrano appena ci sono tutti, anche prima della quota
  await inoltraSeServe(pr).catch(() => null);
  if (!avanzamento(pr).completabile) return false;

  await prisma.$transaction(async (tx) => {
    const ok = await tx.praticaIscrizione.updateMany({
      where: { id, stato: 'ACCETTATA' },
      data: { stato: 'COMPLETATA', completataIl: new Date() },
    });
    if (ok.count === 0) return;
    await registra(pr.id, 'COMPLETATA', `In squadra per il ${pr.stagione.nome}`, null, tx);
    const attive = pr.quote.filter((q) => q.status !== 'ANNULLATO');
    const quota = attive.length ? attive.reduce((t, q) => t + Number(q.importo), 0) : null;
    await tx.membership.upsert({
      where: { userId_stagioneId: { userId: pr.userId, stagioneId: pr.stagioneId } },
      create: {
        userId: pr.userId,
        stagioneId: pr.stagioneId,
        tipo: pr.modello.tipo,
        status: 'ATTIVA',
        quota,
        dettaglioQuota: attive.map((q) => q.descrizione).join(' + ') || null,
        compilataIl: pr.datiIl,
        decisaIl: new Date(),
        invitedById: pr.inviataDaId,
      },
      update: { status: 'ATTIVA', tipo: pr.modello.tipo, quota, decisaIl: new Date() },
    });
    const u = await tx.user.findUnique({
      where: { id: pr.userId },
      select: { ruoli: { select: { id: true } } },
    });
    await tx.user.update({
      where: { id: pr.userId },
      data: {
        stato: 'SQUADRA' as StatoOperatore,
        ...(u && u.ruoli.length === 0 ? { ruoli: { connect: { chiave: 'ATLETA' } } } : {}),
      },
    });
    const tessera = await tx.figtCard.findFirst({
      where: { userId: pr.userId, stagioneId: pr.stagioneId },
    });
    if (!tessera)
      await tx.figtCard.create({
        data: { userId: pr.userId, stagioneId: pr.stagioneId, status: 'DA_RECUPERARE' },
      });
  });
  // iscritto all'anno nuovo: le disponibilità nascoste tornano in vista.
  // (importata qui: le azioni a loro volta leggono le librerie)
  const { rivediDisponibilita } = await import('@/actions/eventi');
  await rivediDisponibilita().catch(() => null);
  return true;
}

/** Controlla le pratiche aperte di una persona (dopo un pagamento, per esempio). */
export async function verificaPraticheDi(userId: string) {
  const aperte = await prisma.praticaIscrizione.findMany({
    where: { userId, stato: 'ACCETTATA' },
    select: { id: true },
  });
  for (const p of aperte) await verificaPratica(p.id);
}

// ------------------------------------------------------------------ inoltro

/** Il nome di un file firmato, leggibile: rossi-mario-liberatoria-foto.pdf */
export const nomeFileFirmato = (u: { nome: string; cognome: string }, titolo: string) =>
  `${u.cognome}-${u.nome}-${titolo}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) + '.pdf';

/**
 * Quando ci sono tutti i documenti segnati «da inoltrare», partono in una
 * mail sola agli indirizzi del modello, col messaggio del modello (anche lui
 * coi segnaposto). Una volta sola; se la posta non va, si riprova dopo.
 */
async function inoltraSeServe(pr: PraticaCompleta) {
  const m = pr.modello;
  if (pr.inoltrataIl || m.inoltroA.length === 0) return;
  const daInoltrare = m.passi.filter((p) => p.tipo === 'FIRMA' && p.inoltra);
  if (daInoltrare.length === 0) return;
  const risposte = daInoltrare.map((p) => ({ p, r: pr.risposte.find((r) => r.passoId === p.id) }));
  // un documento facoltativo saltato non blocca: si manda quello che c'è
  if (risposte.some(({ p, r }) => !passoFatto(p, r))) return;
  const conFile = risposte.filter(({ r }) => r?.filePath);
  if (conFile.length === 0) return;

  const u = await prisma.user.findUnique({
    where: { id: pr.userId },
    select: SELEZIONE_SEGNAPOSTI,
  });
  if (!u) return;
  const valori = await valoriSegnaposti(u, pr.stagione.nome);
  const allegati = await Promise.all(
    conFile.map(async ({ p, r }) => ({
      nome: nomeFileFirmato(u, p.titolo),
      contenuto: await readFile(percorsoAssoluto(r!.filePath!)),
      tipo: r!.fileTipo ?? 'application/pdf',
    })),
  );
  const messaggio = compila(
    m.inoltroTesto ||
      'In allegato i documenti firmati da {nomeCompleto} per l’iscrizione {anno} a {squadra}.',
    valori,
  );
  // gli indirizzi della rubrica, com'è adesso
  const elenco = (v: { email: string }[]) => v.map((x) => x.email).join(', ');
  const [a, cc, ccn] = [elenco(m.inoltroA), elenco(m.inoltroCc), elenco(m.inoltroCcn)];
  const esito = await inviaEmail({
    tipo: 'iscrizioni',
    a,
    cc: cc || undefined,
    ccn: ccn || undefined,
    oggetto: compila(m.inoltroOggetto || 'Documenti di {nomeCompleto} · {anno}', valori),
    testo: messaggio,
    // il messaggio è Markdown: in HTML si legge come è stato scritto
    html: markdownInHtml(messaggio),
    allegati,
  });
  await prisma.praticaIscrizione.update({
    where: { id: pr.id },
    data: esito.errore
      ? { erroreInoltro: esito.errore }
      : { inoltrataIl: new Date(), erroreInoltro: null },
  });
  // un errore si scrive una volta, non a ogni tentativo
  if (!esito.errore || pr.erroreInoltro !== esito.errore)
    await registra(
      pr.id,
      'INOLTRO',
      esito.errore
        ? `Inoltro non partito: ${esito.errore}`
        : `${allegati.length} ${allegati.length === 1 ? 'documento inoltrato' : 'documenti inoltrati'} a ${[a, cc && `cc ${cc}`, ccn && `ccn ${ccn}`].filter(Boolean).join(', ')}`,
    );
}
