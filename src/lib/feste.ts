import { cache } from 'react';
import { prisma } from './db';
import type { RegoleFile } from './storage';

/**
 * Gli effetti delle feste: qualche secondo di neve, fuochi o uova a ogni
 * apertura dell'app, nel periodo scelto. Un effetto solo per volta: se due
 * periodi si sovrappongono vince il più corto, che è il più preciso (il
 * Capodanno dentro le feste di Natale).
 */
export const TIPI_EFFETTO = {
  NEVE: { nome: 'Nevicata', spiega: 'Fiocchi che scendono e si posano sul menu in fondo.' },
  FUOCHI: { nome: 'Fuochi d’artificio', spiega: 'Peonie, salici d’oro, palme, anelli e scoppietti, con il gran finale.' },
  UOVA: { nome: 'Uova di Pasqua', spiega: 'Uova colorate che cadono e rimbalzano.' },
  CORIANDOLI: { nome: 'Coriandoli', spiega: 'Una pioggia di coriandoli colorati.' },
  CUORI: { nome: 'Cuori', spiega: 'Cuori che salgono leggeri.' },
  ZUCCHE: { nome: 'Zucche', spiega: 'Zucche e pipistrelli di Halloween.' },
  BEFANA: { nome: 'Befana', spiega: 'La Befana sulla scopa e una pioggia di dolci e carbone.' },
  TRICOLORE: {
    nome: 'Frecce Tricolori',
    spiega: 'Tre aerei in formazione con la scia verde, bianca e rossa.',
  },
  ESTATE: { nome: 'Estate', spiega: 'Una pioggia d’estate: anguria, gelati, sole e ombrelloni.' },
} as const;
export type TipoEffetto = keyof typeof TIPI_EFFETTO;
export const CHIAVI_EFFETTO = Object.keys(TIPI_EFFETTO) as TipoEffetto[];

export const DURATA_MIN = 2;
export const DURATA_MAX = 5;

/** «2026-12-08» di una data salvata come giorno (mezzanotte UTC). */
export const giornoIso = (d: Date) => d.toISOString().slice(0, 10);

/** Oggi, in Italia, come «2026-12-20»: il server può stare su un altro fuso. */
export function oggiIso(ora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ora);
}

type Periodo = { dal: Date; al: Date; ogniAnno: boolean };

/** Il giorno sta nel periodo? Con «ogni anno» conta solo mese e giorno. */
export function nelPeriodo(e: Periodo, oggi = oggiIso()) {
  const dal = giornoIso(e.dal);
  const al = giornoIso(e.al);
  if (!e.ogniAnno) return dal <= oggi && oggi <= al;
  const md = (s: string) => s.slice(5);
  const [x, a, b] = [md(oggi), md(dal), md(al)];
  // un periodo che scavalca l'anno (31 dicembre – 6 gennaio) va spezzato in due;
  // uno lungo da un anno all'altro con le stesse date è tutto l'anno
  if (giornoIso(e.al).slice(0, 4) > giornoIso(e.dal).slice(0, 4) || a > b) return x >= a || x <= b;
  return a <= x && x <= b;
}

/** Quanti giorni dura: serve a scegliere il più preciso fra due sovrapposti. */
function giorni(e: Periodo) {
  const g = (e.al.getTime() - e.dal.getTime()) / 86_400_000 + 1;
  return e.ogniAnno ? ((g % 366) + 366) % 366 || 366 : g;
}

/** L'effetto di oggi, se ce n'è uno acceso. */
export const effettoDiOggi = cache(async () => {
  if (!process.env.DATABASE_URL) return null;
  try {
    const accesi = await prisma.effettoFesta.findMany({ where: { attivo: true } });
    const oggi = oggiIso();
    const validi = accesi.filter((e) => nelPeriodo(e, oggi));
    validi.sort((a, b) => giorni(a) - giorni(b));
    return validi[0] ?? null;
  } catch {
    return null;
  }
});

/**
 * Il logo delle feste per un giorno («2027-01-06»): quello dell'effetto il cui
 * periodo lo contiene, il più preciso se sono più d'uno. Conta anche un
 * effetto spento: il logo è della festa, non dell'animazione.
 */
export function logoDelGiorno<T extends Periodo & { logoPath: string | null }>(
  effetti: T[],
  giorno: string,
) {
  const validi = effetti.filter((e) => e.logoPath && nelPeriodo(e, giorno));
  validi.sort((a, b) => giorni(a) - giorni(b));
  return validi[0] ?? null;
}

/** Dove si prende il logo delle feste: cambia quando cambia, per non vedere il vecchio. */
export const logoFesta = (e: { id: string; aggiornatoIl: Date }) =>
  `/api/feste/logo?id=${encodeURIComponent(e.id)}&v=${e.aggiornatoIl.getTime()}`;

/** Il logo delle feste è un'immagine: niente SVG, che può contenere codice. */
const FORMATI_LOGO: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
export const REGOLE_LOGO_FESTA: RegoleFile = {
  estensioni: Object.keys(FORMATI_LOGO),
  tipoDa: (e) => FORMATI_LOGO[e] ?? 'application/octet-stream',
  estensioneDa: (t) => Object.entries(FORMATI_LOGO).find(([, v]) => v === t)?.[0] ?? null,
  maxBytes: 5 * 1024 * 1024,
  spiegazione:
    'Il logo delle feste va caricato come immagine: PNG, JPG, WEBP o GIF, al massimo 5 MB.',
};
export const tipoLogoFesta = (percorso: string) =>
  FORMATI_LOGO[percorso.slice(percorso.lastIndexOf('.')).toLowerCase()] ??
  'application/octet-stream';
