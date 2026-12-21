/**
 * I biglietti di auguri: un modello SVG con dentro dei segnaposto.
 *
 * Perché SVG: è testo come l'HTML, qualsiasi intelligenza artificiale lo
 * scrive bene, e il browser lo trasforma in JPEG su tutti i telefoni (l'HTML
 * vero, trasformato in immagine, sugli iPhone non è affidabile).
 *
 * I segnaposto si scrivono fra doppie graffe e diventano i campi da compilare:
 *
 *   {{nome}}                         campo «Nome», vuoto
 *   {{dedica=Buone feste a tutti}}   campo «Dedica», col testo già proposto
 *   {{a_chi:A chi è dedicato}}       campo con un'etichetta scelta
 *   {{firma:Firma=dalla squadra}}    etichetta e testo proposto
 *   {{nome?:Nome della persona}}     facoltativo: chi lo manda sceglie con un
 *                                    interruttore se metterlo o no
 *
 * Un elemento con data-se="nome" compare solo se il nome c'è; uno con
 * data-se-non="nome" solo se non c'è: così un biglietto può avere due
 * impaginazioni, con il nome e senza.
 *
 * Tre li riempie l'app da sola: {{logo}} (il logo della squadra, da mettere in
 * un <image href="{{logo}}">), {{squadra}} (il nome) e {{anno}}: l'anno della
 * prossima volta che arriva la festa, scritta sul tag <svg> come
 * data-festa="12-25" (mese-giorno). Con la stessa data i biglietti si mettono
 * in fila, dalla festa più vicina.
 *
 * Senza campi da compilare il biglietto è «generico»: si scarica così com'è.
 */

export const CARATTERI = {
  'Great Vibes': '/fonts/great-vibes.woff2',
  Cinzel: '/fonts/cinzel.woff2',
  Montserrat: '/fonts/montserrat.woff2',
} as const;

export const AUTOMATICI = ['logo', 'squadra', 'anno'] as const;

export type CampoBiglietto = {
  chiave: string;
  etichetta: string;
  proposto: string;
  /** Con il punto di domanda: chi lo manda sceglie se metterlo o no. */
  facoltativo?: boolean;
};

const SEGNAPOSTO = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*(\?)?\s*(?::([^=}]*))?(?:=([^}]*))?\}\}/g;

const etichettaDa = (chiave: string) => {
  const t = chiave.replace(/_/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** I campi da compilare, nell'ordine in cui compaiono, senza doppioni. */
export function campiDi(svg: string): CampoBiglietto[] {
  const visti = new Map<string, CampoBiglietto>();
  for (const m of svg.matchAll(SEGNAPOSTO)) {
    const chiave = m[1].toLowerCase();
    if ((AUTOMATICI as readonly string[]).includes(chiave)) continue;
    const giaVisto = visti.get(chiave);
    // m[2] è il punto di domanda dei facoltativi, m[3] l'etichetta, m[4] il proposto
    const etichetta = m[3]?.trim() || giaVisto?.etichetta || etichettaDa(chiave);
    const proposto = m[4] ?? giaVisto?.proposto ?? '';
    visti.set(chiave, {
      chiave,
      etichetta: etichetta.slice(0, 50),
      proposto: proposto.slice(0, 200),
      facoltativo: !!m[2] || !!giaVisto?.facoltativo,
    });
  }
  return [...visti.values()].slice(0, 12);
}

const scappa = (t: string) =>
  t
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * Il modello coi segnaposto riempiti. Il testo di chi scrive passa scappato:
 * un «<» in una dedica resta un «<», non diventa un pezzo di SVG.
 */
export function riempi(svg: string, valori: Record<string, string>) {
  return svg.replace(SEGNAPOSTO, (_t, chiave: string) => {
    const k = chiave.toLowerCase();
    // il logo è già un indirizzo «data:», da non toccare
    if (k === 'logo') return valori.logo ?? '';
    return scappa(valori[k] ?? '');
  });
}

/** Larghezza e altezza del modello, da width/height o dal viewBox. */
export function misureDi(svg: string): { larghezza: number; altezza: number } | null {
  const testa = svg.match(/<svg\b[^>]*>/i)?.[0];
  if (!testa) return null;
  const attr = (n: string) =>
    testa.match(new RegExp(`\\s${n}\\s*=\\s*["']\\s*([\\d.]+)`, 'i'))?.[1];
  const w = Number(attr('width'));
  const h = Number(attr('height'));
  if (w > 0 && h > 0) return { larghezza: Math.round(w), altezza: Math.round(h) };
  const vb = testa.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (vb) return { larghezza: Math.round(Number(vb[1])), altezza: Math.round(Number(vb[2])) };
  return null;
}

/**
 * Il controllo di sicurezza al caricamento. Non si ripulisce: si rifiuta, e si
 * dice cosa togliere. Il modello lo disegna il browser come immagine, dove
 * niente viene eseguito; ma un file con dentro codice o collegamenti esterni
 * non ha motivo di stare qui.
 */
export function problemiDi(svg: string): string | null {
  if (!/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg\b/i.test(svg))
    return 'Il file non è un SVG: deve cominciare con <svg …>.';
  const vietati: [RegExp, string][] = [
    [/<script\b/i, 'script'],
    [/<foreignObject\b/i, 'foreignObject'],
    [/<(iframe|embed|object|audio|video|canvas)\b/i, 'elementi esterni (iframe, video…)'],
    [/<!(ENTITY|DOCTYPE)/i, 'DOCTYPE o ENTITY'],
    [/\son[a-z]+\s*=/i, 'attributi on… (onload, onclick…)'],
    [/javascript:/i, 'javascript:'],
    [/@import/i, '@import'],
    [/(href|src)\s*=\s*["'](?!\s*(data:|#|\{\{))/i, 'collegamenti esterni (href a un indirizzo)'],
    [/url\(\s*['"]?(?!\s*(data:|#))/i, 'url() a un indirizzo esterno'],
  ];
  for (const [re, cosa] of vietati)
    if (re.test(svg)) return `Il modello contiene ${cosa}: toglilo e ricaricalo.`;
  if (!misureDi(svg))
    return 'Nel tag <svg> mancano width e height (o il viewBox): aggiungili, es. width="1080" height="1350".';
  return null;
}

export const MAX_MODELLO = 8 * 1024 * 1024;

/** Il testo da dare a un'intelligenza artificiale perché prepari un modello. */
export const PROMPT_IA = `Crea un biglietto di auguri come file SVG, da caricare in un'app che lo personalizza e lo trasforma in JPEG.

Regole del formato (obbligatorie):
1. Un solo file SVG, che comincia con <svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">. Formati: 1080×1350 per il post Instagram, 1080×1920 per storie e stato WhatsApp, 1080×1080 quadrato.
2. Niente script, niente foreignObject, niente attributi on… (onload, onclick), niente collegamenti esterni: le immagini vanno incorporate come data:image/png;base64,… oppure disegnate con forme SVG.
3. Caratteri disponibili (scrivili esatti in font-family): "Great Vibes" (corsivo elegante), "Cinzel" (classico maiuscolo), "Montserrat" (moderno). Non incorporare altri caratteri.
4. I testi che chi manda il biglietto deve poter cambiare si scrivono come segnaposto fra doppie graffe, dentro un <text>:
   - {{nome}} → crea il campo «Nome»
   - {{dedica=Buone feste a tutti}} → campo «Dedica» con il testo già proposto
   - {{a_chi:A chi è dedicato=a tutti voi}} → etichetta scelta e testo proposto
   - {{nome?:Nome della persona}} → campo FACOLTATIVO: chi manda il biglietto sceglie con un interruttore se metterlo o no
   Le chiavi sono parole senza spazi (usa _ al posto dello spazio).
   Per un campo facoltativo puoi preparare due impaginazioni: un elemento (o un <g>) con data-se="nome" compare solo quando il nome c'è, uno con data-se-non="nome" solo quando non c'è (es. il titolo più in alto quando sotto c'è il nome).
5. Segnaposto che l'app riempie da sola: {{logo}} è il logo della squadra (usalo così: <image href="{{logo}}" x="…" y="…" width="…" height="…"/>), {{squadra}} è il nome della squadra, {{anno}} l'anno della festa.
   Sul tag <svg> scrivi il giorno della festa come data-festa="MM-GG" (es. data-festa="12-25" per Natale): l'app ne ricava l'anno da scrivere (quello della prossima volta che arriva) e l'ordine dei biglietti.
6. Per un testo che può diventare lungo, aggiungi al <text> l'attributo data-larghezza-max="900" (in pixel): se il testo scritto è più largo, l'app rimpicciolisce il carattere fino a farlo stare. Usa text-anchor="middle" per centrarlo e scrivi font-size, font-family e font-weight come attributi del <text>.
7. Lascia lo spazio per i testi: lo sfondo non deve avere scritte sotto i segnaposto.

Il biglietto che voglio: [descrivi qui la festa, i colori, lo stile, cosa c'è scritto e quali testi devono essere modificabili].

Rispondi solo con il codice SVG completo.`;

/* ------------------------------------------------- il giorno della festa */

/**
 * Il giorno della festa scritto nel modello, sul tag <svg>:
 * data-festa="12-25" (mese-giorno). Vale ogni anno.
 */
export function festaDi(svg: string): { giorno: number; mese: number } | null {
  const testa = svg.match(/<svg\b[^>]*>/i)?.[0] ?? '';
  const m = testa.match(/data-festa\s*=\s*["']\s*(\d{1,2})\s*-\s*(\d{1,2})\s*["']/i);
  if (!m) return null;
  const [mese, giorno] = [Number(m[1]), Number(m[2])];
  return mese >= 1 && mese <= 12 && giorno >= 1 && giorno <= 31 ? { giorno, mese } : null;
}

/**
 * Quanti giorni dopo la festa la si considera ancora «questa»: a Santo
 * Stefano un biglietto di Natale è ancora del Natale appena passato.
 */
const DOPO_LA_FESTA = 7;

/** La prossima volta che arriva la festa (o quella appena passata, da poco). */
export function prossimaFesta(giorno: number, mese: number, oggi = new Date()) {
  const inizio = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const limite = new Date(inizio);
  limite.setDate(limite.getDate() - DOPO_LA_FESTA);
  const questa = new Date(inizio.getFullYear(), mese - 1, giorno);
  return questa >= limite ? questa : new Date(inizio.getFullYear() + 1, mese - 1, giorno);
}

/** L'anno da scrivere sul biglietto: quello della prossima festa. */
export const annoDelBiglietto = (
  b: { giornoFesta: number | null; meseFesta: number | null },
  oggi = new Date(),
) =>
  b.giornoFesta && b.meseFesta
    ? prossimaFesta(b.giornoFesta, b.meseFesta, oggi).getFullYear()
    : oggi.getFullYear();
