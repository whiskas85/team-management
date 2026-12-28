import type { StatoOperatore } from '@prisma/client';
import { prisma } from './db';
import { vedeAttivitaSquadra } from './domain';
import type { RegoleFile } from './storage';

/**
 * Il safeguarding: la tutela dei tesserati contro abusi, violenze e
 * discriminazioni (d.lgs. 39/2021, art. 16). L'associazione deve avere un
 * modello organizzativo (MOG) e un Responsabile, e farli conoscere: a chi si
 * tessera, e a tutti per email quando il modello si adotta o cambia.
 *
 * La pagina /safeguarding li mostra a chiunque abbia un account; chi ha
 * `safeguarding.gestisci` li aggiorna e li manda.
 */

export async function leggiSafeguarding() {
  const s = await prisma.safeguarding.findUnique({
    where: { id: 'unico' },
    include: { responsabile: { select: { email: true } } },
  });
  // l'indirizzo sta in rubrica (lib/rubrica): qui lo si legge già risolto
  return s && { ...s, responsabileEmail: s.responsabile?.email ?? '' };
}

/** A chi va l'email: chi è in squadra, oppure ogni account che entra ancora. */
export const DESTINATARI = {
  SQUADRA: 'Chi è in squadra',
  TUTTI: 'Tutti gli account attivi (anche i nuovi)',
} as const;
export type Destinatari = keyof typeof DESTINATARI;

const FUORI: StatoOperatore[] = ['REGISTRATO', 'RIFIUTATO', 'DISABILITATO'];

export async function destinatari(a: Destinatari) {
  const utenti = await prisma.user.findMany({
    where: { stato: { notIn: FUORI } },
    select: { id: true, nome: true, email: true, stato: true },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
  });
  return utenti.filter(
    (u) => u.email && (a === 'TUTTI' || vedeAttivitaSquadra(u.stato)),
  );
}

/** I segnaposto dell'email, con quello che diventano. */
export const SEGNAPOSTI_SAFEGUARDING = [
  { chiave: 'nome', spiega: 'il nome di chi riceve' },
  { chiave: 'squadra', spiega: 'il nome della squadra' },
  { chiave: 'responsabile', spiega: 'il nome del Responsabile' },
  { chiave: 'emailResponsabile', spiega: "l'email del Responsabile" },
  { chiave: 'telefonoResponsabile', spiega: 'il telefono del Responsabile' },
  { chiave: 'link', spiega: 'il link alla pagina del safeguarding nel gestionale' },
];

export const OGGETTO_PARTENZA = '{squadra}: il modello contro abusi, violenze e discriminazioni';

/** La proposta della prima email: poi resta quella mandata l'ultima volta. */
export const TESTO_PARTENZA = [
  'Ciao {nome},',
  '',
  "l'associazione ha adottato (o aggiornato) il **modello organizzativo e di controllo** per la tutela di tutti i tesserati contro abusi, violenze e discriminazioni, come chiede la legge sullo sport (d.lgs. 39/2021).",
  '',
  'Il modello si legge per intero nel gestionale:',
  '',
  '[Leggi il modello]({link})',
  '',
  'Per qualunque segnalazione o dubbio puoi rivolgerti al **Responsabile contro abusi, violenze e discriminazioni**, in modo riservato:',
  '',
  '- {responsabile}',
  '- Email: {emailResponsabile}',
  '- Telefono: {telefonoResponsabile}',
].join('\n');

/** Il modulo di segnalazione: PDF o Word, com'è stato dato dall'associazione. */
const TIPI_MODULO: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
export const REGOLE_MODULO: RegoleFile = {
  estensioni: Object.keys(TIPI_MODULO),
  tipoDa: (e) => TIPI_MODULO[e] ?? 'application/octet-stream',
  estensioneDa: (t) => Object.entries(TIPI_MODULO).find(([, v]) => v === t)?.[0] ?? null,
  maxBytes: 10 * 1024 * 1024,
  spiegazione: 'Il modulo va caricato in PDF o Word (.doc, .docx), al massimo 10 MB.',
};
export const TIPO_MODULO = (nome: string) =>
  TIPI_MODULO[nome.slice(nome.lastIndexOf('.')).toLowerCase()] ?? 'application/octet-stream';
