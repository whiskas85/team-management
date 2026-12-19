import { cache } from 'react';
import { prisma } from './db';

/**
 * L'archivio delle stagioni chiuse.
 *
 * Chiudere una stagione non cancella niente: attività, quote saldate,
 * movimenti di cassa, iscrizioni e tariffe di quel periodo restano nel
 * database, **solo non si vedono più** nelle pagine di tutti i giorni. Si
 * ritrovano scegliendo la stagione nell'archivio (`?archivio=<id>`), pagina
 * per pagina. I saldi delle casse contano sempre tutto: i soldi ci sono.
 *
 * Quello che è ancora aperto non si archivia: una quota da pagare o da
 * confermare resta in vista anche se è di una stagione chiusa, perché è un
 * conto ancora da chiudere.
 *
 * Un elemento è di una stagione se la sua data cade fra inizio e fine (fine
 * compresa, fino a mezzanotte).
 */

export type Periodo = { id: string; nome: string; inizio: Date; fine: Date };

/** Le stagioni chiuse, dalla più recente. */
export const periodiChiusi = cache(
  async (): Promise<Periodo[]> =>
    (
      await prisma.stagione.findMany({
        where: { chiusa: true },
        select: { id: true, nome: true, inizio: true, fine: true },
        orderBy: { inizio: 'desc' },
      })
    ).map((p) => ({ ...p, fine: fineGiorno(p.fine) })),
);

const fineGiorno = (d: Date) => {
  const f = new Date(d);
  f.setHours(23, 59, 59, 999);
  return f;
};

/** `{ a: { b: cond } }` da `'a.b'`: le condizioni su campi di relazioni. */
function suCampo(percorso: string, condizione: unknown): Record<string, unknown> {
  return percorso
    .split('.')
    .reverse()
    .reduce<unknown>((dentro, chiave) => ({ [chiave]: dentro }), condizione) as Record<
    string,
    unknown
  >;
}

const nel = (campo: string, p: Periodo) => suCampo(campo, { gte: p.inizio, lte: p.fine });

/**
 * Cosa mostrare: senza archivio scelto, tutto **fuori** dalle stagioni chiuse;
 * con una stagione chiusa scelta, solo quello **dentro** di lei.
 */
export type Vista = { periodo: Periodo | null; chiusi: Periodo[] };

export async function vistaArchivio(archivio?: string | null): Promise<Vista> {
  const chiusi = await periodiChiusi();
  return { periodo: chiusi.find((p) => p.id === archivio) ?? null, chiusi };
}

/** Il filtro Prisma per un campo data (anche dentro una relazione: `'event.inizio'`). */
export function perData(campo: string, v: Vista): Record<string, unknown> {
  if (v.periodo) return nel(campo, v.periodo);
  if (!v.chiusi.length) return {};
  return { NOT: { OR: v.chiusi.map((p) => nel(campo, p)) } };
}

/** Una data è in archivio (in una stagione chiusa)? Per filtrare in memoria. */
export const inArchivio = (d: Date, v: Vista) =>
  v.periodo
    ? d >= v.periodo.inizio && d <= v.periodo.fine
    : v.chiusi.some((p) => d >= p.inizio && d <= p.fine);

/** Va mostrata, con la vista scelta? (in memoria, per le liste già lette) */
export const daMostrare = (d: Date, v: Vista) => (v.periodo ? inArchivio(d, v) : !inArchivio(d, v));

/**
 * Le quote: quelle chiuse (pagate, annullate, gestite fuori) vanno nella
 * stagione a cui appartengono, non in quella in cui sono state pagate:
 *
 * - una quota d'iscrizione, nella stagione della sua pratica (la reiscrizione
 *   2027 pagata a dicembre 2026 è del 2027);
 * - una quota d'attività, nella stagione in cui cade l'attività;
 * - le altre (tessere, merchandising, a mano), nella data del pagamento, o
 *   della creazione se non c'è.
 *
 * Quelle aperte restano sempre in vista.
 */
const FINITE = ['PAGATO', 'ANNULLATO', 'NON_GESTITO'];

export function perQuote(v: Vista): Record<string, unknown> {
  const finite = { status: { in: FINITE } };
  const nella = (p: Periodo) => ({
    OR: [
      { pratica: { stagioneId: p.id } },
      { praticaId: null, event: { inizio: { gte: p.inizio, lte: p.fine } } },
      {
        praticaId: null,
        eventId: null,
        OR: [
          { pagatoIl: { gte: p.inizio, lte: p.fine } },
          { pagatoIl: null, createdAt: { gte: p.inizio, lte: p.fine } },
        ],
      },
    ],
  });
  if (v.periodo) return { AND: [finite, nella(v.periodo)] };
  if (!v.chiusi.length) return {};
  return { NOT: { AND: [finite, { OR: v.chiusi.map(nella) }] } };
}

/** La stessa regola in memoria, per un elenco di quote già letto. */
export function quotaDaMostrare(
  q: {
    status: string;
    pagatoIl: Date | null;
    createdAt: Date;
    pratica?: { stagioneId: string } | null;
    event?: { inizio: Date } | null;
  },
  v: Vista,
) {
  // aperta: sempre fra quelle di adesso, mai nell'archivio
  if (!FINITE.includes(q.status)) return !v.periodo;
  const nella = (p: Periodo) =>
    q.pratica
      ? q.pratica.stagioneId === p.id
      : q.event
        ? q.event.inizio >= p.inizio && q.event.inizio <= p.fine
        : (q.pagatoIl ?? q.createdAt) >= p.inizio && (q.pagatoIl ?? q.createdAt) <= p.fine;
  return v.periodo ? nella(v.periodo) : !v.chiusi.some(nella);
}

/** Per le cose legate a una stagione (pratiche, tariffe): quale mostrare. */
export function perStagione(
  campo: string,
  v: Vista,
  facoltativo = false,
): Record<string, unknown> {
  if (v.periodo) return { [campo]: v.periodo.id };
  if (!v.chiusi.length) return {};
  const fuori = { [campo]: { notIn: v.chiusi.map((p) => p.id) } };
  // NOT IN lascia fuori anche i vuoti: quelli senza stagione si rimettono
  return facoltativo ? { OR: [{ [campo]: null }, fuori] } : fuori;
}

/**
 * Le tariffe che si possono ancora scegliere: senza stagione, o di una stagione
 * non chiusa. Quelle delle stagioni chiuse restano sulle quote già fatte.
 */
export const TARIFFE_VIVE = {
  OR: [{ stagioneId: null }, { stagione: { chiusa: false } }],
};
