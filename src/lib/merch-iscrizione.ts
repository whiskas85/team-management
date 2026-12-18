import { prisma } from './db';
import { descriviRiga, giacenzaDi, ordinabile, totaleRighe } from './mercatino';

/**
 * Il merchandising dentro l'iscrizione.
 *
 * Il modello propone alcuni articoli della vetrina (le patch, la maglietta):
 * chi si iscrive li spunta quando accetta o a iscrizione finita, e ne nasce un
 * **ordine vero**, uguale a quello del carrello — con la sua quota fra i
 * pagamenti e la riga fra gli ordini — legato alla pratica. Le quote del
 * modello restano obbligatorie; questi no.
 */

export const MAX_PEZZI_ISCRIZIONE = 10;

/** Gli articoli proposti da un modello, solo quelli ancora in vendita. */
export async function articoliProposti(modelloId: string) {
  const righe = await prisma.articoloModello.findMany({
    where: { modelloId },
    orderBy: { ordine: 'asc' },
    include: {
      voce: {
        include: { annuncio: { select: { id: true, titolo: true, stato: true, ufficiale: true } } },
      },
    },
  });
  return righe
    .map((r) => r.voce)
    .filter((v) => v.annuncio.ufficiale && v.annuncio.stato === 'PUBBLICATO' && ordinabile(v));
}
export type ArticoloProposto = Awaited<ReturnType<typeof articoliProposti>>[number];

/** Le scelte arrivate dal modulo: `merch_<voceId>` = quanti (0 = niente). */
export function scelteDaForm(fd: FormData) {
  const scelte: { voceId: string; quantita: number }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('merch_') || typeof v !== 'string') continue;
    const q = Math.min(MAX_PEZZI_ISCRIZIONE, Math.max(0, Math.floor(Number(v) || 0)));
    if (q > 0) scelte.push({ voceId: k.slice(6), quantita: q });
  }
  return scelte;
}

async function disponibili(articoloId: string | null) {
  if (!articoloId) return null;
  const [carichi, righe] = await Promise.all([
    prisma.caricoMagazzino.findMany({
      where: { articoloId },
      select: { quantita: true, costoUnitario: true },
    }),
    prisma.rigaOrdine.findMany({
      where: { voce: { articoloId }, ordine: { stato: { not: 'ANNULLATO' } } },
      select: { quantita: true, ordine: { select: { stato: true } } },
    }),
  ]);
  return giacenzaDi(
    carichi,
    righe.map((r) => ({ quantita: r.quantita, stato: r.ordine.stato })),
  ).disponibili;
}

/**
 * Controlla le scelte contro quello che il modello propone e le scorte.
 * Va chiamata prima di accettare: un articolo finito si dice subito.
 */
export async function verificaScelte(modelloId: string, scelte: { voceId: string; quantita: number }[]) {
  if (!scelte.length) return { righe: [] as RigaScelta[] };
  const proposti = await articoliProposti(modelloId);
  const righe: RigaScelta[] = [];
  for (const s of scelte) {
    const v = proposti.find((p) => p.id === s.voceId);
    if (!v) return { errore: 'Uno degli articoli scelti non è più in vendita: ricarica la pagina.' };
    const restano = await disponibili(v.articoloId);
    if (restano !== null && s.quantita > restano) {
      return {
        errore:
          restano <= 0
            ? `${v.annuncio.titolo} - ${v.titolo}: finito. Toglilo e riprova.`
            : `Di ${v.annuncio.titolo} - ${v.titolo} ne restano ${restano}.`,
      };
    }
    righe.push({
      voceId: v.id,
      titolo: v.titolo,
      articolo: v.annuncio.titolo,
      prezzo: Number(v.prezzo),
      quantita: s.quantita,
    });
  }
  return { righe };
}
export type RigaScelta = {
  voceId: string;
  titolo: string;
  articolo: string;
  prezzo: number;
  quantita: number;
};

/** L'ordine con la sua quota, legato alla pratica. Il prezzo si congela adesso. */
export async function creaOrdineIscrizione(
  userId: string,
  praticaId: string,
  righe: RigaScelta[],
  tx: Pick<typeof prisma, 'payment' | 'ordine'> = prisma,
) {
  if (!righe.length) return null;
  const dettaglio = righe.map(descriviRiga).join(', ');
  const quota = await tx.payment.create({
    data: {
      userId,
      tipo: 'MERCHANDISING',
      descrizione: `Merchandising: ${dettaglio}`.slice(0, 250),
      importo: totaleRighe(righe),
      status: 'DA_PAGARE',
    },
  });
  await tx.ordine.create({
    data: {
      userId,
      praticaId,
      paymentId: quota.id,
      note: "Dall'iscrizione",
      righe: {
        create: righe.map((r) => ({
          voceId: r.voceId,
          titolo: r.titolo,
          prezzo: r.prezzo,
          quantita: r.quantita,
        })),
      },
    },
  });
  return dettaglio;
}
