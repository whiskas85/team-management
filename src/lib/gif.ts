import { prisma } from './db';
import { decifra } from './segreti';
import type { GifTrovata } from './chat-tipi';

/**
 * Le GIF delle chat, cercate su GIPHY.
 *
 * La ricerca passa dal server: la chiave non arriva mai al telefono, e a GIPHY
 * vanno solo le parole cercate, senza dire di chi sono. L'immagine invece il
 * telefono la prende da loro, com'è nelle loro regole.
 */

const ospite = /^https:\/\/(media\d*|i)\.giphy\.com\/[^\s"'<>\\]+$/;

/** Solo indirizzi di GIPHY: altrimenti chiunque farebbe caricare agli altri quello che vuole. */
export const gifAmmessa = (u: unknown): u is string =>
  typeof u === 'string' && u.length < 600 && ospite.test(u);

type Immagine = { url?: string; webp?: string; width?: string; height?: string };
type Risposta = {
  data?: { id: string; images?: Record<string, Immagine | undefined> }[];
  pagination?: { total_count?: number; count?: number; offset?: number };
};

export async function cercaGif(
  parole: string,
  da = 0,
  chiaveDaProvare?: string,
): Promise<{ gif: GifTrovata[]; altre: boolean } | { errore: string }> {
  let chiave = chiaveDaProvare;
  if (!chiave) {
    const salvata = await prisma.chiaveGif.findUnique({ where: { id: 'giphy' } });
    if (!salvata) return { errore: 'Le GIF non sono ancora accese.' };
    try {
      chiave = decifra(salvata.chiaveCifrata);
    } catch {
      return { errore: 'La chiave di GIPHY va rimessa.' };
    }
  }
  const q = new URLSearchParams({
    api_key: chiave,
    limit: '24',
    offset: String(da),
    rating: 'pg-13',
    lang: 'it',
    ...(parole ? { q: parole } : {}),
  });
  try {
    const r = await fetch(`https://api.giphy.com/v1/gifs/${parole ? 'search' : 'trending'}?${q}`, {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (r.status === 401 || r.status === 403) return { errore: 'GIPHY non accetta la chiave.' };
    if (r.status === 429) return { errore: 'Troppe ricerche per quest’ora: riprova fra un po’.' };
    if (!r.ok) return { errore: 'GIPHY non risponde: riprova.' };
    const d = (await r.json()) as Risposta;
    const gif = (d.data ?? []).flatMap((g): GifTrovata[] => {
      const grande = g.images?.downsized_medium ?? g.images?.fixed_height;
      const piccola = g.images?.fixed_width ?? grande;
      const url = g.images?.fixed_height?.webp || grande?.url;
      const anteprima = piccola?.webp || piccola?.url;
      if (!gifAmmessa(url) || !gifAmmessa(anteprima)) return [];
      return [
        {
          id: g.id,
          url,
          anteprima,
          larghezza: Number(g.images?.fixed_height?.width ?? grande?.width) || 200,
          altezza: Number(g.images?.fixed_height?.height ?? grande?.height) || 200,
        },
      ];
    });
    const p = d.pagination;
    return { gif, altre: !!p && (p.offset ?? 0) + (p.count ?? 0) < (p.total_count ?? 0) };
  } catch {
    return { errore: 'GIPHY non risponde: riprova.' };
  }
}
