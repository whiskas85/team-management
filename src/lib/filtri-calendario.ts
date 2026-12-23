/**
 * I filtri del calendario: a che punto è un'attività, per chi è, di che
 * tipologia. Stanno nell'indirizzo (`?stato=bozze&tipo=PLR`), così restano
 * passando da una vista all'altra, dopo una risposta, e in un link mandato.
 */

/** Di un'attività, quello che serve a filtrarla. */
export type DatiFiltro = {
  status: string;
  visibilita: string | null;
  tipo: string;
  colore: string;
};

export const STATI_FILTRO = [
  { valore: 'bozze', testo: 'Bozze', status: 'CREATA' },
  { valore: 'calendario', testo: 'A calendario', status: 'RILASCIATA' },
  { valore: 'concluse', testo: 'Concluse', status: 'CONCLUSA' },
  { valore: 'annullate', testo: 'Annullate', status: 'ANNULLATA' },
  { valore: 'inviti', testo: 'Inviti', status: 'INVITATA' },
] as const;

export const PER_CHI_FILTRO = [
  { valore: 'squadra', testo: 'Per la squadra', visibilita: 'TEAM' },
  { valore: 'tutti', testo: 'Per tutti', visibilita: 'TUTTI' },
  { valore: 'invito', testo: 'Su invito', visibilita: 'INVITO' },
] as const;

export const GRUPPI_FILTRO = ['stato', 'per', 'tipo'] as const;
export type GruppoFiltro = (typeof GRUPPI_FILTRO)[number];
export type FiltriCalendario = Record<GruppoFiltro, string[]>;

export const leggiFiltri = (p: { getAll: (k: string) => string[] }): FiltriCalendario => ({
  stato: p.getAll('stato'),
  per: p.getAll('per'),
  tipo: p.getAll('tipo'),
});

export const filtriAttivi = (f: FiltriCalendario) => GRUPPI_FILTRO.some((g) => f[g].length > 0);

/** Il valore di un'attività in un gruppo di filtri. */
export const valoreFiltro = (e: DatiFiltro, g: GruppoFiltro) =>
  g === 'tipo'
    ? e.tipo
    : g === 'stato'
      ? STATI_FILTRO.find((s) => s.status === e.status)?.valore
      : PER_CHI_FILTRO.find((s) => s.visibilita === e.visibilita)?.valore;

/**
 * Passa i filtri? Nello stesso gruppo basta uno (PLR o PCR), fra gruppi
 * diversi servono tutti (bozze **e** PLR). `senza` lascia fuori un gruppo: per
 * contare quante ne troverebbe ogni voce di quel gruppo.
 */
export const passaFiltri = (e: DatiFiltro, f: FiltriCalendario, senza?: GruppoFiltro) =>
  GRUPPI_FILTRO.every((g) => {
    if (g === senza || f[g].length === 0) return true;
    const v = valoreFiltro(e, g);
    return !!v && f[g].includes(v);
  });
