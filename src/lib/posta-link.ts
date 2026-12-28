/** Gli indirizzi delle pagine della posta: casella, cartella, email. */
export const linkPosta = (
  pagina: '' | '/messaggio' | '/scrivi',
  q: Record<string, string | number | undefined | null>,
) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return `/posta${pagina}${s ? `?${s}` : ''}`;
};
