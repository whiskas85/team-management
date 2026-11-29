'use server';

import { requireUser } from '@/lib/auth';
import { HOST_AMMESSI, eLinkBreve, estraiLuogo } from '@/lib/mappe';
import { estraiPlusCode, ricostruisci } from '@/lib/pluscode';

export type LuogoRisolto = {
  lat?: number;
  lng?: number;
  nome?: string;
  citta?: string;
  provincia?: string;
  /** Il testo intero che il link dice del posto: «Bar Puccini, Via Puccini 12, Lainate». */
  indirizzo?: string;
  /** Come sono state ottenute le coordinate, da spiegare all'utente. */
  fonte?: 'link' | 'pluscode' | 'ricerca';
  errore?: string;
  avviso?: string;
};

const UA = 'ZeroDarkGestionale/1.0 (gestionale team softair)';

/**
 * Segue un link accorciato di Google un passo alla volta e si ferma appena
 * l'indirizzo dice qualcosa del posto (coordinate, /place/, ?q=).
 *
 * Seguire i rinvii fino in fondo finiva male: dall'Europa Google, prima della
 * mappa, manda alla pagina dei consensi (consent.google.com), e il posto resta
 * nascosto, codificato, nel suo parametro `continue`. Così invece lo si prende
 * prima, e se si arriva ai consensi lo si tira fuori da lì. Ogni passo deve
 * restare su Google: il server non va mandato a indirizzi qualsiasi.
 */
async function espandi(link: string): Promise<{ url?: string; errore?: string }> {
  let indirizzo: URL;
  try {
    indirizzo = new URL(link.trim());
  } catch {
    return { errore: 'Non sembra un link valido.' };
  }

  for (let passo = 0; passo < 6; passo++) {
    if (!['https:', 'http:'].includes(indirizzo.protocol)) {
      return { errore: 'Link non supportato.' };
    }
    if (!HOST_AMMESSI.includes(indirizzo.hostname)) {
      return { errore: 'Sono accettati solo link di Google Maps.' };
    }
    const dentro = disimballa(indirizzo.toString());
    if (passo > 0 && dentro !== null) return { url: dentro };

    let risposta: Response;
    try {
      risposta = await fetch(indirizzo.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ZeroDarkGestionale/1.0)' },
      });
    } catch {
      return { errore: 'Non sono riuscito ad aprire il link. Riprova o incollalo per esteso.' };
    }
    const dove = risposta.headers.get('location');
    if (risposta.status >= 300 && risposta.status < 400 && dove) {
      indirizzo = new URL(dove, indirizzo);
      continue;
    }
    if (!risposta.ok) {
      return { errore: 'Questo link non esiste più o non è raggiungibile: controllalo su Maps.' };
    }
    // nessun altro rinvio: la pagina finale. A volte il posto è solo dentro
    // la pagina (il link «canonico»)
    const pagina = await risposta.text().catch(() => '');
    const canonico =
      pagina.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1] ??
      pagina.match(/https:\/\/www\.google\.[a-z.]+\/maps\/place\/[^"'\s<]+/)?.[0];
    return {
      url:
        (canonico && disimballa(canonico)) ??
        disimballa(indirizzo.toString()) ??
        indirizzo.toString(),
    };
  }
  return { errore: 'Il link rimanda troppe volte: aprilo su Maps e copia l’indirizzo per esteso.' };
}

/**
 * L'indirizzo che dice qualcosa del posto, o null. Dalla pagina dei consensi
 * si prende quello dentro `continue`, decodificato: lì `!3d45…` diventa
 * `%213d45…` e la ricerca delle coordinate non lo riconosceva più.
 */
function disimballa(url: string): string | null {
  let u = url;
  try {
    const x = new URL(url);
    if (x.hostname === 'consent.google.com') u = x.searchParams.get('continue') ?? url;
  } catch {
    return null;
  }
  const luogo = estraiLuogo(u) ?? estraiLuogo(decodeURIComponentSicuro(u));
  return luogo ? u : null;
}

function decodeURIComponentSicuro(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

type Punto = { lat: number; lng: number };

/**
 * Cerca un indirizzo o un posto. Prima Nominatim (OpenStreetMap: bravo con
 * gli indirizzi), poi Photon (stessi dati, ma trova i posti anche col nome
 * scritto in un altro ordine o a metà: «Valsusa Rugby»). Nessuna chiave, uso
 * sporadico.
 */
async function cerca(query: string): Promise<Punto | null> {
  const q = query.trim();
  if (q.length < 3) return null;
  return (await nominatim(q)) ?? (await photon(q));
}

async function nominatim(q: string): Promise<Punto | null> {
  try {
    const url =
      'https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=it&q=' +
      encodeURIComponent(q);
    const risposta = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!risposta.ok) return null;
    const risultati = (await risposta.json()) as { lat: string; lon: string }[];
    if (!risultati.length) return null;
    return { lat: Number(risultati[0].lat), lng: Number(risultati[0].lon) };
  } catch {
    return null;
  }
}

async function photon(q: string): Promise<Punto | null> {
  try {
    // il centro dell'Italia come preferenza, non come limite
    const url =
      'https://photon.komoot.io/api/?limit=1&lang=it&lat=42.5&lon=12.5&q=' + encodeURIComponent(q);
    const risposta = await fetch(url, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!risposta.ok) return null;
    const dati = (await risposta.json()) as {
      features?: { geometry?: { coordinates?: [number, number] } }[];
    };
    const c = dati.features?.[0]?.geometry?.coordinates;
    if (!c) return null;
    return { lat: c[1], lng: c[0] };
  } catch {
    return null;
  }
}

/**
 * Le ricerche da provare, dalla più precisa: tutto il testo, l'indirizzo senza
 * il nome del posto («Via Roma 12, 10050 Bussoleno TO»: un posto che OSM non
 * conosce ha comunque una via), il nome con la città, la sola città.
 */
async function cercaInCascata(testo: string): Promise<{ punto: Punto; soloCitta: boolean } | null> {
  const parti = scomponi(testo);
  const senzaCodice = parti.plusCode ? testo.replace(parti.plusCode, '').trim() : testo;
  const pezzi = senzaCodice
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const prove = [
    senzaCodice,
    pezzi.length > 2 ? pezzi.slice(1).join(', ') : null,
    parti.citta ? `${parti.posto}, ${parti.citta}` : null,
  ].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  for (const q of prove) {
    const punto = await cerca(q);
    if (punto) return { punto, soloCitta: false };
  }
  // l'ultima spiaggia: almeno la città, e lo si dice
  if (parti.citta && pezzi.length > 1) {
    const punto = await cerca(parti.localitaCompleta);
    if (punto) return { punto, soloCitta: true };
  }
  return null;
}

/**
 * Da "8X55+42 Campo Decima, 10030 Villareggia TO" tira fuori le parti utili:
 * il plus code, il nome del posto e la località con la provincia.
 */
function scomponi(nome: string) {
  const plusCode = estraiPlusCode(nome);
  const senzaCodice = plusCode ? nome.replace(plusCode, '').trim() : nome;

  const pezzi = senzaCodice
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  // ultimo pezzo tipo "10030 Villareggia TO"
  const coda = pezzi.length > 1 ? pezzi[pezzi.length - 1] : '';
  const localita = coda.match(/^(?:(\d{5})\s+)?(.+?)(?:\s+([A-Z]{2}))?$/);

  return {
    plusCode,
    posto: pezzi[0] || senzaCodice,
    citta: localita?.[2]?.trim(),
    provincia: localita?.[3],
    localitaCompleta: coda || pezzi[0] || senzaCodice,
  };
}

/**
 * Ricava il punto da un link di Google Maps, in tre modi in cascata:
 * coordinate scritte nel link, plus code ricostruito sulla località, oppure
 * ricerca dell'indirizzo. Se non basta nessuno dei tre lo dice.
 */
export async function risolviLuogo(testo: string): Promise<LuogoRisolto> {
  await requireUser();
  return completa(await risolvi(testo));
}

/** Un «nome» che in realtà sono coordinate: 45°17'44.2"N 7°46'22.0"E, o 45.29, 7.77. */
const soloCoordinate = (s?: string) =>
  !!s && (/\d+°/.test(s) || /^\s*-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+\s*$/.test(s));

/**
 * Trovato il punto, se mancano città o provincia (o il «nome» sono solo
 * coordinate, come nei link di un punto segnato a mano), le si chiede a
 * OpenStreetMap partendo dalle coordinate: via, città, sigla della provincia.
 * Quello che il link diceva già resta com'è.
 */
async function completa(l: LuogoRisolto): Promise<LuogoRisolto> {
  if (l.lat === undefined || l.lng === undefined) return l;
  const coordinate = soloCoordinate(l.nome);
  if (l.citta && l.provincia && !coordinate) return l;
  const d = await dintorni(l.lat, l.lng);
  if (!d) return l;
  const nome = coordinate || !l.nome ? (d.via ?? d.citta ?? l.nome) : l.nome;
  return {
    ...l,
    nome,
    citta: l.citta ?? d.citta,
    provincia: l.provincia ?? d.provincia,
    indirizzo:
      coordinate || !l.indirizzo
        ? [d.via, [d.cap, d.citta, d.provincia].filter(Boolean).join(' ')]
            .filter(Boolean)
            .join(', ')
        : l.indirizzo,
  };
}

/** Le coordinate al contrario: cosa c'è lì (Nominatim, ricerca inversa). */
async function dintorni(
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

async function risolvi(testo: string): Promise<LuogoRisolto> {
  const input = testo.trim();
  if (!input) return { errore: 'Incolla un link o delle coordinate.' };

  let daAnalizzare = input;
  if (eLinkBreve(input)) {
    const espanso = await espandi(input);
    if (espanso.errore) return { errore: espanso.errore };
    daAnalizzare = espanso.url ?? input;
  }

  // Testo libero: "autogrill A4 uscita Bergamo". Non è un link e non sono
  // coordinate, ma è il modo in cui le persone dicono davvero dove trovarsi —
  // e cercarlo è tutto quello che serve per trasformarlo in un punto sulla
  // mappa. Prima si poteva solo incollare un link, cioè bisognava aprire Maps
  // per fare a mano quello che il gestionale può fare da solo.
  const sembraUnLink = /^https?:\/\//i.test(input) || input.includes('maps.app.goo.gl');
  if (!sembraUnLink && !estraiLuogo(input)?.lat) {
    const trovato = await cercaInCascata(input);
    if (!trovato) {
      return {
        errore:
          'Non l’ho trovato. Prova con l’indirizzo (via e paese), o incolla il link di Maps del posto.',
      };
    }
    const parti = scomponi(input);
    return {
      lat: trovato.punto.lat,
      lng: trovato.punto.lng,
      nome: input,
      citta: parti.citta,
      provincia: parti.provincia,
      fonte: 'ricerca',
      avviso: trovato.soloCitta
        ? 'Ho trovato solo il paese, non il punto preciso: sposta il segnaposto sulla mappa.'
        : undefined,
    };
  }

  const luogo = estraiLuogo(daAnalizzare) ?? estraiLuogo(decodeURIComponentSicuro(daAnalizzare));

  // 1. coordinate scritte direttamente nel link
  if (luogo?.lat !== undefined && luogo?.lng !== undefined) {
    const parti = luogo.nome ? scomponi(luogo.nome) : null;
    return {
      lat: luogo.lat,
      lng: luogo.lng,
      nome: parti?.posto ?? luogo.nome,
      citta: parti?.citta,
      provincia: parti?.provincia,
      fonte: 'link',
      indirizzo: luogo.nome,
    };
  }

  if (!luogo?.nome) {
    return { errore: 'Da questo link non ricavo né coordinate né nome. Compila i campi a mano.' };
  }

  const parti = scomponi(luogo.nome);

  // 2. plus code: preciso al metro, basta una località di riferimento vicina
  if (parti.plusCode) {
    const riferimento = await cerca(parti.localitaCompleta || parti.posto);
    if (riferimento) {
      const punto = ricostruisci(parti.plusCode, riferimento.lat, riferimento.lng);
      if (punto) {
        return {
          lat: punto.lat,
          lng: punto.lng,
          nome: parti.posto,
          citta: parti.citta,
          provincia: parti.provincia,
          fonte: 'pluscode',
          indirizzo: luogo.nome,
        };
      }
    }
  }

  // 3. ricerca: l'indirizzo per esteso, poi senza il nome del posto, poi
  // nome e città (i link condivisi dall'app di Maps spesso non hanno
  // coordinate, ma hanno tutto l'indirizzo: «Posto, Via…, CAP Città PR»)
  const trovato = await cercaInCascata(luogo.nome);
  if (trovato) {
    return {
      lat: trovato.punto.lat,
      lng: trovato.punto.lng,
      nome: parti.posto,
      citta: parti.citta,
      provincia: parti.provincia,
      fonte: 'ricerca',
      indirizzo: luogo.nome,
      avviso: trovato.soloCitta
        ? `Ho trovato solo ${parti.citta}, non il punto preciso: sposta il segnaposto sulla mappa.`
        : undefined,
    };
  }

  // niente coordinate: restituiamo almeno quello che sappiamo
  return {
    nome: parti.posto,
    citta: parti.citta,
    provincia: parti.provincia,
    avviso: `Ho preso il nome ("${parti.posto}") ma non sono riuscito a ricavare le coordinate. Puoi indicarle a mano, oppure aprire il punto su Maps e copiare il link dalla barra degli indirizzi.`,
  };
}
