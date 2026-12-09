import { prisma } from './db';
import { casaDi } from './macchine';

/**
 * Il tragitto di una macchina sulla mappa: la strada da disegnare, quanto ci
 * vuole, e di quanto si allunga se si passa anche da un punto in più (la casa
 * di chi chiede un passaggio, un ritrovo a metà strada).
 *
 * La strada la dà OSRM, il navigatore libero di OpenStreetMap, come per i
 * chilometri (lib/percorso). Le risposte si tengono a mente per un'ora: la
 * pagina di un'attività si apre spesso, il percorso cambia di rado, e il
 * servizio è di tutti.
 *
 * Quando il servizio non risponde si stima in linea d'aria (+30% per le
 * curve, 60 km/h), e lo si dice (`stimato`).
 */

const UA = 'ZeroDarkGestionale/1.0 (gestionale team softair)';
const OSRM = 'https://router.project-osrm.org';

export type Punto = { lat: number; lng: number };

/** Metri in linea d'aria. */
export function aria(a: Punto, b: Punto) {
  const R = 6_371_000;
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const stimaMetri = (a: Punto, b: Punto) => aria(a, b) * 1.3;
const stimaSecondi = (metri: number) => (metri / 1000 / 60) * 3600;

// ---------------------------------------------------------------- memoria

const memoria = new Map<string, { quando: number; valore: unknown }>();
const UN_ORA = 3600_000;
async function ricorda<T>(chiave: string, calcola: () => Promise<T>): Promise<T> {
  const c = memoria.get(chiave);
  if (c && Date.now() - c.quando < UN_ORA) return c.valore as T;
  const valore = await calcola();
  memoria.set(chiave, { quando: Date.now(), valore });
  // non cresce all'infinito: via le più vecchie
  if (memoria.size > 500) {
    const vecchie = [...memoria.entries()].sort((a, b) => a[1].quando - b[1].quando).slice(0, 100);
    for (const [k] of vecchie) memoria.delete(k);
  }
  return valore;
}
const firma = (punti: Punto[]) =>
  punti.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join(';');

// ---------------------------------------------------------------- percorso

export type Percorso = {
  metri: number;
  secondi: number;
  /** La strada da disegnare, punto per punto. */
  linea: [number, number][];
  /** Ogni tratto, dalla partenza alla prima tappa e così via. */
  tratti: { metri: number; secondi: number }[];
  stimato: boolean;
};

/** La strada fra i punti, nell'ordine. Nullo con meno di due punti. */
export function percorso(punti: Punto[]): Promise<Percorso | null> {
  if (punti.length < 2) return Promise.resolve(null);
  return ricorda(`p:${firma(punti)}`, async () => {
    try {
      const r = await fetch(
        `${OSRM}/route/v1/driving/${punti.map((p) => `${p.lng},${p.lat}`).join(';')}?overview=full&geometries=geojson`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) },
      );
      if (r.ok) {
        const v = (await r.json()) as {
          code: string;
          routes?: {
            distance: number;
            duration: number;
            geometry: { coordinates: [number, number][] };
            legs: { distance: number; duration: number }[];
          }[];
        };
        const via = v.code === 'Ok' ? v.routes?.[0] : undefined;
        if (via) {
          return {
            metri: via.distance,
            secondi: via.duration,
            linea: via.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]),
            tratti: via.legs.map((l) => ({ metri: l.distance, secondi: l.duration })),
            stimato: false,
          };
        }
      }
    } catch {
      // si stima qui sotto
    }
    const tratti = punti.slice(1).map((p, i) => {
      const metri = stimaMetri(punti[i], p);
      return { metri, secondi: stimaSecondi(metri) };
    });
    return {
      metri: tratti.reduce((t, x) => t + x.metri, 0),
      secondi: tratti.reduce((t, x) => t + x.secondi, 0),
      linea: punti.map((p) => [p.lat, p.lng] as [number, number]),
      tratti,
      stimato: true,
    };
  });
}

// ---------------------------------------------------------------- deviazione

/** Durate e distanze fra tutti i punti (OSRM table), o la stima. */
function tabella(punti: Punto[]) {
  return ricorda(`t:${firma(punti)}`, async () => {
    try {
      const r = await fetch(
        `${OSRM}/table/v1/driving/${punti.map((p) => `${p.lng},${p.lat}`).join(';')}?annotations=duration,distance`,
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) },
      );
      if (r.ok) {
        const v = (await r.json()) as {
          code: string;
          durations?: (number | null)[][];
          distances?: (number | null)[][];
        };
        if (v.code === 'Ok' && v.durations && v.distances) {
          const pieni = (m: (number | null)[][]) => m.every((riga) => riga.every((x) => x != null));
          if (pieni(v.durations) && pieni(v.distances)) {
            return {
              secondi: v.durations as number[][],
              metri: v.distances as number[][],
              stimato: false,
            };
          }
        }
      }
    } catch {
      // stima qui sotto
    }
    const metri = punti.map((a) => punti.map((b) => stimaMetri(a, b)));
    return { metri, secondi: metri.map((riga) => riga.map(stimaSecondi)), stimato: true };
  });
}

export type Deviazione = {
  /** Quanto si allunga il viaggio, passando anche dal punto. */
  secondi: number;
  metri: number;
  /** Dopo quale punto dell'itinerario conviene passarci (0 = dopo la partenza). */
  dopo: number;
  stimato: boolean;
};

/**
 * Di quanto si allunga il viaggio passando anche da `extra`, messo nel posto
 * della fila dove pesa meno (fra due punti consecutivi dell'itinerario).
 */
export async function deviazione(itinerario: Punto[], extra: Punto): Promise<Deviazione | null> {
  if (itinerario.length < 2) return null;
  const t = await tabella([...itinerario, extra]);
  const x = itinerario.length;
  let migliore: Deviazione | null = null;
  for (let i = 0; i < itinerario.length - 1; i++) {
    const secondi = t.secondi[i][x] + t.secondi[x][i + 1] - t.secondi[i][i + 1];
    const metri = t.metri[i][x] + t.metri[x][i + 1] - t.metri[i][i + 1];
    if (!migliore || secondi < migliore.secondi) {
      migliore = {
        secondi: Math.max(0, secondi),
        metri: Math.max(0, metri),
        dopo: i,
        stimato: t.stimato,
      };
    }
  }
  return migliore;
}

/** Da un punto a ciascuno degli altri: secondi e metri di strada. */
export async function daUnPunto(da: Punto, a: Punto[]) {
  if (a.length === 0) return [];
  const t = await tabella([da, ...a]);
  return a.map((_, i) => ({
    secondi: t.secondi[0][i + 1],
    metri: t.metri[0][i + 1],
    stimato: t.stimato,
  }));
}

// ---------------------------------------------------------------- casa

/**
 * Dove sta casa di questa persona sulla mappa, dall'indirizzo del profilo.
 * Calcolato una volta e salvato; si rifà solo se l'indirizzo cambia. Nullo se
 * l'indirizzo non c'è o non si trova.
 */
export async function casaSullaMappa(userId: string): Promise<Punto | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      indirizzo: true,
      cap: true,
      citta: true,
      casaLat: true,
      casaLng: true,
      casaFirma: true,
    },
  });
  if (!u) return null;
  const indirizzo = casaDi(u);
  if (!indirizzo) return null;
  if (u.casaFirma === indirizzo) {
    return u.casaLat != null && u.casaLng != null ? { lat: u.casaLat, lng: u.casaLng } : null;
  }
  let trovato: Punto | null = null;
  try {
    const r = await fetch(
      'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it&q=' +
        encodeURIComponent(indirizzo),
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) },
    );
    if (r.ok) {
      const v = (await r.json()) as { lat: string; lon: string }[];
      if (v.length) trovato = { lat: Number(v[0].lat), lng: Number(v[0].lon) };
    }
  } catch {
    return null; // il servizio non risponde: si riprova la volta dopo
  }
  // anche «non trovato» si ricorda, per non richiederlo a ogni pagina
  await prisma.user.update({
    where: { id: userId },
    data: { casaLat: trovato?.lat ?? null, casaLng: trovato?.lng ?? null, casaFirma: indirizzo },
  });
  return trovato;
}

// ---------------------------------------------------------------- testo

/** «12 min», «1 h 07». */
export function durata(secondi: number) {
  const min = Math.round(secondi / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}
/** «9 km», «800 m». */
export function distanza(metri: number) {
  return metri < 1000 ? `${Math.round(metri / 50) * 50} m` : `${Math.round(metri / 1000)} km`;
}

// ---------------------------------------------------------------- itinerario

/** Un punto scritto a parole, sulla mappa: le sue coordinate o la ricerca. */
function coordinate(luogo: string | null, lat: number | null, lng: number | null) {
  if (lat != null && lng != null) return Promise.resolve<Punto | null>({ lat, lng });
  const testo = luogo?.trim();
  if (!testo) return Promise.resolve<Punto | null>(null);
  return ricorda(`c:${testo}`, async () => {
    try {
      const r = await fetch(
        'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' +
          encodeURIComponent(testo),
        { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) },
      );
      if (!r.ok) return null;
      const v = (await r.json()) as { lat: string; lon: string }[];
      return v.length ? { lat: Number(v[0].lat), lng: Number(v[0].lon) } : null;
    } catch {
      return null;
    }
  });
}

export type PuntoItinerario = Punto & {
  tipo: 'partenza' | 'tappa' | 'arrivo';
  etichetta: string;
  tappaId?: string;
};

/**
 * I punti dell'itinerario che si trovano sulla mappa, nell'ordine: partenza,
 * tappe, arrivo. Quelli che non si trovano si saltano.
 */
export async function itinerarioSullaMappa(m: {
  partenza: string | null;
  partenzaLat: number | null;
  partenzaLng: number | null;
  arrivo: string | null;
  arrivoLat: number | null;
  arrivoLng: number | null;
  tappe: {
    id: string;
    nome: string | null;
    luogo: string;
    lat: number | null;
    lng: number | null;
  }[];
}): Promise<PuntoItinerario[]> {
  const [p, a, ...t] = await Promise.all([
    coordinate(m.partenza, m.partenzaLat, m.partenzaLng),
    coordinate(m.arrivo, m.arrivoLat, m.arrivoLng),
    ...m.tappe.map((x) => coordinate(x.luogo, x.lat, x.lng)),
  ]);
  return [
    ...(p ? [{ ...p, tipo: 'partenza' as const, etichetta: m.partenza ?? 'Partenza' }] : []),
    ...m.tappe.flatMap((x, i) =>
      t[i]
        ? [{ ...t[i]!, tipo: 'tappa' as const, etichetta: x.nome || x.luogo, tappaId: x.id }]
        : [],
    ),
    ...(a ? [{ ...a, tipo: 'arrivo' as const, etichetta: m.arrivo ?? 'Arrivo' }] : []),
  ];
}

/** «+12 min · +9 km», o «non allunga il viaggio» sotto il minuto. */
export function allungamento(d: { secondi: number; metri: number }) {
  return d.secondi < 60
    ? 'non allunga il viaggio'
    : `+${durata(d.secondi)} · +${distanza(d.metri)}`;
}
