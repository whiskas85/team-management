/**
 * Le coordinate al contrario: cosa c'è lì (Nominatim, ricerca inversa). Via,
 * città, sigla della provincia e CAP; nullo se il servizio non risponde.
 * La usano la ricerca del luogo (actions/mappe) e il punto intermedio di un
 * viaggio (actions/tragitto).
 */
const UA = 'ZeroDarkGestionale/1.0 (gestionale team softair)';

export async function dintorni(
  lat: number,
  lng: number,
): Promise<{ via?: string; citta?: string; provincia?: string; cap?: string } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=it&lat=${lat}&lon=${lng}`;
    const risposta = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!risposta.ok) return null;
    const dati = (await risposta.json()) as { address?: Record<string, string> };
    const a = dati.address;
    if (!a) return null;
    const via = a.road ? `${a.road}${a.house_number ? ` ${a.house_number}` : ''}` : undefined;
    const citta = a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet;
    // «IT-TO» → «TO»: la sigla, come la scriviamo noi
    const sigla = a['ISO3166-2-lvl6']?.split('-')[1];
    return {
      via,
      citta,
      provincia: sigla && /^[A-Z]{2}$/.test(sigla) ? sigla : undefined,
      cap: a.postcode,
    };
  } catch {
    return null;
  }
}
