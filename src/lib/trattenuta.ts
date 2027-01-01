/**
 * La tariffa che si tiene chi trasporta i soldi: PayPal, quando chi paga
 * sceglie «beni e servizi» invece di «amici e familiari».
 *
 * Chi ha pagato 50 € ha pagato 50 €: la sua quota è saldata per intero. In
 * cassa però ne arrivano meno, e il saldo deve dire quello che c'è davvero.
 *
 * Quanto: la tariffa scritta sul metodo; un metodo che si chiama PayPal senza
 * una tariffa sua usa quella standard. È sempre una proposta: chi incassa
 * scrive quello che legge sul suo conto.
 */
export type Tariffa = { perc: number; fissa: number };

export const TARIFFA_PAYPAL: Tariffa = { perc: 3.4, fissa: 0.35 };

const centesimi = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function tariffaDi(m: {
  nome: string;
  tipo?: string;
  trattenutaPerc?: unknown;
  trattenutaFissa?: unknown;
}): Tariffa | null {
  if (m.trattenutaPerc != null || m.trattenutaFissa != null) {
    const t = { perc: Number(m.trattenutaPerc ?? 0), fissa: Number(m.trattenutaFissa ?? 0) };
    // zero e zero: questo metodo non trattiene niente, nemmeno se è PayPal
    return t.perc > 0 || t.fissa > 0 ? t : null;
  }
  return m.tipo === 'PAYPAL' || /pay\s*pal/i.test(m.nome) ? TARIFFA_PAYPAL : null;
}

/** Il metodo come serve ai moduli d'incasso: senza Decimal, con la sua tariffa. */
export const conTariffa = (m: {
  id: string;
  nome: string;
  tipo?: string;
  trattenutaPerc?: unknown;
  trattenutaFissa?: unknown;
}) => ({ id: m.id, nome: m.nome, tariffa: tariffaDi(m) });

/** Quanto si trattiene su questa cifra: mai più della cifra stessa. */
export const calcolaTrattenuta = (importo: number, t: Tariffa) =>
  importo > 0 ? Math.min(importo, centesimi((importo * t.perc) / 100 + t.fissa)) : 0;
