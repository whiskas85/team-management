import { prisma } from './db';

/** Come si legge un ordine che si può già consegnare. */
export const PRONTO = 'in casa, da consegnare';

/**
 * Gli ordini che non passano dal fornitore: tutto quello che chiedono è già
 * sullo scaffale, e il passo dopo è consegnarli.
 *
 * Si ricava dalla giacenza e non si scrive sull'ordine, così vale anche per
 * quelli fatti prima che la merce arrivasse. I pezzi si assegnano a chi ha
 * ordinato per primo: con due patch in casa e tre ordini, il terzo aspetta.
 * Un ordine misto, con dentro anche una cosa da far fare, segue il giro.
 */
export async function ordiniPronti(): Promise<Set<string>> {
  const aperti = await prisma.ordine.findMany({
    where: { stato: { in: ['RACCOLTA', 'ORDINATO', 'ARRIVATO'] } },
    orderBy: [{ creatoIl: 'asc' }, { numero: 'asc' }],
    select: {
      id: true,
      stato: true,
      righe: { select: { quantita: true, voce: { select: { articoloId: true } } } },
    },
  });
  const articoli = [
    ...new Set(
      aperti.flatMap((o) => o.righe.map((r) => r.voce.articoloId)).filter((a) => a !== null),
    ),
  ];
  if (articoli.length === 0) return new Set();

  const [carichi, uscite] = await Promise.all([
    prisma.caricoMagazzino.groupBy({
      by: ['articoloId'],
      where: { articoloId: { in: articoli } },
      _sum: { quantita: true },
    }),
    prisma.rigaOrdine.findMany({
      where: { voce: { articoloId: { in: articoli } }, ordine: { stato: 'CONSEGNATO' } },
      select: { quantita: true, voce: { select: { articoloId: true } } },
    }),
  ]);
  const inCasa = new Map(carichi.map((c) => [c.articoloId, c._sum.quantita ?? 0]));
  for (const r of uscite) {
    const a = r.voce.articoloId!;
    inCasa.set(a, (inCasa.get(a) ?? 0) - r.quantita);
  }

  const pronti = new Set<string>();
  // quelli già arrivati hanno i loro pezzi da parte: si contano per primi
  for (const o of [
    ...aperti.filter((x) => x.stato === 'ARRIVATO'),
    ...aperti.filter((x) => x.stato !== 'ARRIVATO'),
  ]) {
    const serve = new Map<string, number>();
    for (const r of o.righe) {
      const a = r.voce.articoloId;
      if (a) serve.set(a, (serve.get(a) ?? 0) + r.quantita);
    }
    const bastano = [...serve].every(([a, q]) => (inCasa.get(a) ?? 0) >= q);
    if (
      o.stato !== 'ARRIVATO' &&
      bastano &&
      o.righe.length > 0 &&
      o.righe.every((r) => r.voce.articoloId)
    ) {
      pronti.add(o.id);
    }
    for (const [a, q] of serve) inCasa.set(a, Math.max(0, (inCasa.get(a) ?? 0) - q));
  }
  return pronti;
}
