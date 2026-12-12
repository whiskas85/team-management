import { prisma } from '@/lib/db';
import { decifra } from '@/lib/segreti';

/**
 * La ricerca dei posti di Google (Places API, «Text Search»), quando la
 * squadra ha messo la sua chiave in Comando → Mappe.
 *
 * Trova i posti come Google Maps, con le stesse coordinate. Ogni ricerca si
 * conta: superato il limite del mese (di serie 4500, sotto le 5000 che Google
 * regala) non si chiama più Google fino al mese dopo, e si cerca su
 * OpenStreetMap. Lo stesso se la chiave non c'è, se Google risponde male o se
 * non trova niente: chi cerca non resta mai a mani vuote per colpa di Google.
 *
 * La chiave sta cifrata e la usa solo il server: nel browser non arriva mai.
 */

export type PostoGoogle = {
  id: string;
  nome: string;
  indirizzo: string;
  lat: number;
  lng: number;
};

const meseDi = (d = new Date()) => d.toISOString().slice(0, 7);

/** «Via Roma 12, 10057 Sant'Ambrogio di Torino TO, Italia» → senza «Italia». */
const senzaPaese = (s: string) => s.replace(/,\s*Italia$/i, '').trim();

/**
 * Una chiamata a Google, se c'è la chiave e il mese ha ancora ricerche.
 * `null`: Google non c'è o non è usabile adesso (si cerca altrove).
 */
export async function cercaSuGoogle(
  testo: string,
  centro: { lat: number; lng: number },
): Promise<PostoGoogle[] | null> {
  const c = await prisma.chiaveMappe.findUnique({ where: { id: 'google' } });
  if (!c) return null;

  // il conto riparte col mese nuovo
  const mese = meseDi();
  if (c.mese !== mese) {
    await prisma.chiaveMappe.updateMany({
      where: { id: 'google', mese: c.mese },
      data: { mese, ricercheMese: 0 },
    });
  }
  // si prende il posto prima di chiamare, e solo se sotto il limite: due
  // ricerche insieme non sforano
  const preso = await prisma.chiaveMappe.updateMany({
    where: { id: 'google', mese, ricercheMese: { lt: c.limiteMese } },
    data: { ricercheMese: { increment: 1 } },
  });
  if (preso.count === 0) return null;

  let chiave: string;
  try {
    chiave = decifra(c.chiaveCifrata);
  } catch {
    return null;
  }
  const esito = await chiamaGoogle(chiave, testo, centro);
  await prisma.chiaveMappe.updateMany({
    where: { id: 'google' },
    data: { provatoIl: new Date(), erroreProva: esito.errore ?? null },
  });
  return esito.errore ? null : esito.posti;
}

/** La chiamata vera: usata anche per provare una chiave appena scritta. */
export async function chiamaGoogle(
  chiave: string,
  testo: string,
  centro: { lat: number; lng: number },
): Promise<{ posti: PostoGoogle[]; errore?: string }> {
  try {
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': chiave,
        // solo i campi che servono: nome, indirizzo, punto
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location',
      },
      body: JSON.stringify({
        textQuery: testo,
        languageCode: 'it',
        regionCode: 'IT',
        pageSize: 8,
        // i posti vicini ai campi della squadra prima, senza escludere gli altri
        locationBias: {
          circle: { center: { latitude: centro.lat, longitude: centro.lng }, radius: 50000 },
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    const dati = (await r.json().catch(() => ({}))) as {
      places?: {
        id: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude: number; longitude: number };
      }[];
      error?: { message?: string; status?: string };
    };
    if (!r.ok) {
      return { posti: [], errore: dati.error?.message ?? `Google ha risposto ${r.status}.` };
    }
    return {
      posti: (dati.places ?? []).flatMap((p) => {
        if (!p.location) return [];
        const nome = p.displayName?.text ?? p.formattedAddress ?? testo;
        const indirizzo = senzaPaese(p.formattedAddress ?? '');
        return [
          {
            id: `g${p.id}`,
            nome,
            // l'indirizzo che ripete il nome (una via cercata come via) si accorcia
            indirizzo: indirizzo.startsWith(`${nome},`)
              ? indirizzo.slice(nome.length + 1).trim()
              : indirizzo === nome
                ? ''
                : indirizzo,
            lat: p.location.latitude,
            lng: p.location.longitude,
          },
        ];
      }),
    };
  } catch {
    return { posti: [], errore: 'Google non risponde.' };
  }
}
