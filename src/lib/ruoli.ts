import type { Prisma } from '@prisma/client';
import { AZIONI, permessiDaRuoli, type ChiavePermesso } from './permessi';

/**
 * I ruoli dal database: cosa leggere di una persona per sapere cosa può fare,
 * e come chiedere a Prisma «chi può fare questa cosa».
 */

/** Quello che si legge dei ruoli di una persona. */
export const SELEZIONE_RUOLI = {
  select: { id: true, chiave: true, nome: true, tono: true, permessi: true, ordine: true },
  orderBy: { ordine: 'asc' as const },
} satisfies Prisma.User$ruoliArgs;

export type RuoloBreve = {
  id: string;
  chiave: string | null;
  nome: string;
  tono: string;
  permessi: string[];
  ordine?: number;
};

/** I permessi di una persona, dai ruoli letti con SELEZIONE_RUOLI. */
export const permessiDi = (u: { ruoli: RuoloBreve[] }) => permessiDaRuoli(u.ruoli);

/** Ha questo ruolo di fabbrica (per i pochi casi in cui conta il ruolo e non l'azione)? */
export const haRuolo = (u: { ruoli: { chiave: string | null }[] }, chiave: string) =>
  u.ruoli.some((r) => r.chiave === chiave);

/** È Admin? (L'Admin può tutto: serve per non lasciare la squadra senza.) */
export const eAdmin = (u: { ruoli: { chiave: string | null }[] }) => haRuolo(u, 'ADMIN');

/**
 * Le persone che possono fare questa cosa, come filtro Prisma su User.
 *
 * L'Admin è compreso per i poteri; per gli attributi (es. «atleta») no: un
 * Admin è atleta solo se ha anche un ruolo che lo dice.
 */
export function chiPuo(chiave: ChiavePermesso, proprie = false): Prisma.UserWhereInput {
  const attributo = AZIONI.find((a) => a.chiave === chiave)?.attributo;
  const chiavi = proprie ? [chiave, `${chiave}:proprie`] : [chiave];
  const conPermesso: Prisma.UserWhereInput = {
    ruoli: { some: { permessi: { hasSome: chiavi } } },
  };
  if (attributo) return conPermesso;
  return { OR: [conPermesso, { ruoli: { some: { chiave: 'ADMIN' } } }] };
}

/** Il filtro «è un atleta»: si mette in AND con lo stato. */
export const soloAtleti: Prisma.UserWhereInput = chiPuo('atleta');

/** Il minimo da leggere di un'altra persona per sapere cosa può fare. */
export const RUOLI_PER_PERMESSI = { select: { chiave: true, permessi: true } } as const;

/** Una persona letta con RUOLI_PER_PERMESSI, con i permessi calcolati accanto. */
export const conPermessi = <T extends { ruoli: { chiave: string | null; permessi: string[] }[] }>(
  p: T,
): T & { permessi: string[] } => ({ ...p, permessi: permessiDaRuoli(p.ruoli) });
