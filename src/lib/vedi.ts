/**
 * Gli allegati si aprono dentro l'app, nel visore (/vedi), e non in una
 * pagina nuova: sul telefono, con l'app installata, la pagina nuova prendeva il
 * posto dell'app e tornando indietro l'app si chiudeva.
 */
export const linkVedi = (indirizzo: string, titolo?: string | null) => {
  const q = new URLSearchParams({ u: indirizzo });
  if (titolo) q.set('t', titolo);
  return `/vedi?${q.toString()}`;
};

/** Solo i file del gestionale: niente indirizzi esterni né trucchi col percorso. */
export const indirizzoVedibile = (u: string | undefined | null): u is string =>
  !!u && u.startsWith('/api/') && !u.startsWith('//') && !u.includes('..') && !/[\s\\]/.test(u);
