import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import JSZip from 'jszip';

/**
 * I documenti dei rinnovi, su carta (PDF).
 *
 * - Dal **testo** del modello (Markdown coi segnaposto già riempiti) si fa un
 *   PDF semplice e leggibile: titolo, paragrafi, elenchi, e in fondo la firma.
 *   Senza firma c'è lo spazio per firmare a mano; con la firma col dito c'è
 *   l'immagine della firma, chi, quando.
 * - Da un **PDF con i campi** (il modulo della federazione) si riempiono i
 *   campi coi dati; la firma col dito si mette in fondo all'ultima pagina.
 * - Da un **.docx** si tira fuori il testo in Markdown, da sistemare e
 *   arricchire coi segnaposto: è il punto di partenza del modello.
 */

// i font di serie del PDF scrivono il Latin-1 e qualche segno in più
// (apostrofi e virgolette tipografici, trattini, puntini, il pallino, l'euro):
// il resto (emoji, alfabeti diversi) si toglie, invece di rompere il PDF
const ripulisci = (s: string) =>
  s
    .replace(/\u00a0/g, ' ')
    .replace(
      /[^\x20-\x7e\u00a1-\u00ff\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u2022\u20ac]/g,
      '',
    );

// ------------------------------------------------------------------ impaginazione

/** Un pezzo di testo con il suo stile: il grassetto dentro una frase. */
type Pezzo = { testo: string; grassetto: boolean };

/** «Io, **Mario Rossi**, nato…» → pezzi normali e in grassetto. */
function pezziInLinea(s: string): Pezzo[] {
  const out: Pezzo[] = [];
  // «____» è una riga da riempire, non un grassetto vuoto
  const re = /\*\*(.+?)\*\*|__([^_\s](?:.*?[^_\s])?)__/g;
  let da = 0;
  for (const m of s.matchAll(re)) {
    if (m.index! > da) out.push({ testo: s.slice(da, m.index), grassetto: false });
    out.push({ testo: m[1] ?? m[2], grassetto: true });
    da = m.index! + m[0].length;
  }
  if (da < s.length) out.push({ testo: s.slice(da), grassetto: false });
  // corsivo e codice non ci sono nei font di serie: si tolgono i segni
  return out.map((p) => ({
    ...p,
    testo: ripulisci(
      p.testo
        .replace(/(^|\s)[*_]([^\s*_][^*_]*?[^\s*_]|[^\s*_])[*_](?=\s|$|[.,;:])/g, '$1$2')
        .replace(/`/g, ''),
    ),
  }));
}

type Blocco =
  | { tipo: 'titolo'; livello: number; testo: string }
  | { tipo: 'paragrafo'; testo: string }
  | { tipo: 'elenco'; voci: { segno: string; testo: string }[] }
  | { tipo: 'nota'; testo: string }
  | { tipo: 'tabella'; righe: string[][]; testata: boolean }
  | { tipo: 'riga' }
  | { tipo: 'spazio' };

/** Il Markdown dei documenti: titoli, paragrafi, elenchi, tabelle, note (>), righe (---). */
function blocchiDaMarkdown(md: string): Blocco[] {
  const out: Blocco[] = [];
  const righe = md.replace(/\r/g, '').split('\n');
  let par: string[] = [];
  const chiudi = () => {
    if (par.length) out.push({ tipo: 'paragrafo', testo: par.join(' ') });
    par = [];
  };
  for (let i = 0; i < righe.length; i++) {
    const r = righe[i].trimEnd();
    if (!r.trim()) {
      chiudi();
      if (out.length && out[out.length - 1].tipo !== 'spazio') out.push({ tipo: 'spazio' });
      continue;
    }
    const t = r.match(/^(#{1,6})\s+(.*)$/);
    if (t) {
      chiudi();
      out.push({ tipo: 'titolo', livello: t[1].length, testo: t[2] });
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(r)) {
      chiudi();
      out.push({ tipo: 'riga' });
      continue;
    }
    if (/^\s*\|/.test(r)) {
      chiudi();
      const tab: string[] = [];
      while (i < righe.length && /^\s*\|/.test(righe[i])) tab.push(righe[i++]);
      i--;
      const celle = (x: string) =>
        x
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const sep = tab.length >= 2 && /^\s*\|?\s*:?-{2,}/.test(tab[1]);
      const tutte = tab.filter((_, k) => !(sep && k === 1)).map(celle);
      // una testata fatta di sole celle vuote («| | |») non si disegna
      const testata = sep && tutte[0].some((c) => c);
      out.push({ tipo: 'tabella', righe: sep && !testata ? tutte.slice(1) : tutte, testata });
      continue;
    }
    const q = r.match(/^\s*>\s?(.*)$/);
    if (q) {
      chiudi();
      const ultima = out[out.length - 1];
      if (ultima?.tipo === 'nota') ultima.testo += ' ' + q[1];
      else out.push({ tipo: 'nota', testo: q[1] });
      continue;
    }
    const v = r.match(/^\s*([-*+]|\d+[.)]|[a-z][.)])\s+(.*)$/);
    if (v) {
      chiudi();
      const segno = /^[-*+]$/.test(v[1]) ? '•' : v[1];
      const ultima = out[out.length - 1];
      if (ultima?.tipo === 'elenco') ultima.voci.push({ segno, testo: v[2] });
      else out.push({ tipo: 'elenco', voci: [{ segno, testo: v[2] }] });
      continue;
    }
    par.push(r.trim());
  }
  chiudi();
  return out;
}

type Font2 = { normale: PDFFont; grassetto: PDFFont };

/** Va a capo rispettando i grassetti: righe fatte di pezzi. */
function righePezzi(pezzi: Pezzo[], f: Font2, dim: number, larghezza: number): Pezzo[][] {
  const righe: Pezzo[][] = [];
  let riga: Pezzo[] = [];
  let usata = 0;
  const spazio = f.normale.widthOfTextAtSize(' ', dim);
  for (const p of pezzi) {
    const font = p.grassetto ? f.grassetto : f.normale;
    // si spezza sugli spazi, tenendo lo spazio iniziale se c'era
    const parole = p.testo.split(/(\s+)/).filter((x) => x.length);
    for (const w of parole) {
      if (/^\s+$/.test(w)) {
        if (riga.length) {
          riga.push({ testo: ' ', grassetto: p.grassetto });
          usata += spazio;
        }
        continue;
      }
      const lw = font.widthOfTextAtSize(w, dim);
      if (usata + lw > larghezza && riga.length) {
        while (riga.length && riga[riga.length - 1].testo === ' ') {
          riga.pop();
          usata -= spazio;
        }
        righe.push(riga);
        riga = [];
        usata = 0;
      }
      riga.push({ testo: w, grassetto: p.grassetto });
      usata += lw;
    }
  }
  if (riga.length) righe.push(riga);
  return righe.length ? righe : [[]];
}

const lunghezzaRiga = (r: Pezzo[], f: Font2, dim: number) =>
  r.reduce(
    (t, p) => t + (p.grassetto ? f.grassetto : f.normale).widthOfTextAtSize(p.testo, dim),
    0,
  );

export type Firma = {
  /** PNG della firma, in base64 (data URL o no). */
  png: string;
  chi: string;
  quando: Date;
};

export type Intestazione = {
  /** PNG o JPG. */
  logo?: Uint8Array | Buffer | null;
  /** Le righe accanto al logo: la prima in grassetto. */
  righe?: string[];
};

const quandoIt = (d: Date) =>
  new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Rome',
  }).format(d);

const pngDa = (s: string) => Buffer.from(s.replace(/^data:image\/png;base64,/, ''), 'base64');

const INCHIOSTRO = rgb(0.1, 0.12, 0.16);
const GRIGIO = rgb(0.42, 0.45, 0.5);
const FILO = rgb(0.78, 0.8, 0.84);
const FONDO = rgb(0.95, 0.96, 0.97);
const ACCENTO = rgb(0.16, 0.2, 0.28);

/**
 * Il PDF del documento scritto nel portale: intestazione (logo e righe
 * dell'associazione), il titolo, il testo — paragrafi coi grassetti, elenchi,
 * tabelle per i dati, note in un riquadro — e in fondo data e firma (col
 * dito, o lo spazio per farla a mano).
 */
export async function pdfDaTesto(m: {
  titolo: string;
  testo: string;
  squadra: string;
  firmatario: string;
  firma?: Firma;
  intestazione?: Intestazione;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(ripulisci(m.titolo));
  doc.setCreator(ripulisci(m.squadra));
  const f: Font2 = {
    normale: await doc.embedFont(StandardFonts.Helvetica),
    grassetto: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const A4: [number, number] = [595.28, 841.89];
  const margine = 54;
  const larghezza = A4[0] - margine * 2;
  const basso = margine; // sotto, il piede
  let pagina: PDFPage = doc.addPage(A4);
  let y = A4[1] - margine;
  const pagine: PDFPage[] = [pagina];
  const serve = (alto: number) => {
    if (y - alto < basso) {
      pagina = doc.addPage(A4);
      pagine.push(pagina);
      y = A4[1] - margine;
    }
  };
  const scrivi = (riga: Pezzo[], x: number, yy: number, dim: number, colore = INCHIOSTRO) => {
    let xx = x;
    for (const p of riga) {
      const font = p.grassetto ? f.grassetto : f.normale;
      if (p.testo) pagina.drawText(p.testo, { x: xx, y: yy, size: dim, font, color: colore });
      xx += font.widthOfTextAtSize(p.testo, dim);
    }
  };
  const paragrafo = (testo: string, x: number, larg: number, dim = 10.5, colore = INCHIOSTRO) => {
    const alto = dim * 1.5;
    for (const r of righePezzi(pezziInLinea(testo), f, dim, larg)) {
      serve(alto);
      scrivi(r, x, y - dim, dim, colore);
      y -= alto;
    }
  };

  // ---- intestazione: logo a sinistra, righe a destra; sotto un filo
  const int = m.intestazione;
  let logo: Awaited<ReturnType<typeof doc.embedPng>> | null = null;
  if (int?.logo?.length) {
    const b = int.logo;
    const png = b[0] === 0x89 && b[1] === 0x50;
    logo = await (png ? doc.embedPng(b) : doc.embedJpg(b)).catch(() => null);
  }
  const righeInt = (int?.righe ?? []).map((r) => ripulisci(r)).filter(Boolean);
  if (logo || righeInt.length) {
    const altoLogo = 46;
    let fineLogo = margine;
    if (logo) {
      const s = Math.min(altoLogo / logo.height, 170 / logo.width);
      pagina.drawImage(logo, {
        x: margine,
        y: y - logo.height * s,
        width: logo.width * s,
        height: logo.height * s,
      });
      fineLogo = margine + logo.width * s + 16;
    }
    let yy = y - 9;
    righeInt.forEach((r, i) => {
      const font = i === 0 ? f.grassetto : f.normale;
      const dim = i === 0 ? 10 : 8.5;
      const w = font.widthOfTextAtSize(r, dim);
      const x = logo ? Math.max(fineLogo, margine + larghezza - w) : margine;
      pagina.drawText(r, { x, y: yy, size: dim, font, color: i === 0 ? INCHIOSTRO : GRIGIO });
      yy -= dim + 3.5;
    });
    y = Math.min(y - altoLogo, yy) - 10;
  } else {
    pagina.drawText(ripulisci(m.squadra).toUpperCase(), {
      x: margine,
      y: y - 9,
      size: 9,
      font: f.grassetto,
      color: GRIGIO,
    });
    y -= 20;
  }
  pagina.drawLine({
    start: { x: margine, y },
    end: { x: margine + larghezza, y },
    thickness: 1.2,
    color: ACCENTO,
  });
  y -= 26;

  // ---- titolo, centrato
  for (const r of righePezzi([{ testo: ripulisci(m.titolo), grassetto: true }], f, 15, larghezza)) {
    serve(20);
    const w = lunghezzaRiga(r, f, 15);
    scrivi(r, margine + (larghezza - w) / 2, y - 15, 15);
    y -= 21;
  }
  y -= 8;

  // ---- il testo
  for (const b of blocchiDaMarkdown(m.testo)) {
    if (b.tipo === 'spazio') {
      y -= 6;
    } else if (b.tipo === 'titolo') {
      const dim = b.livello <= 1 ? 13 : b.livello === 2 ? 11.5 : 10.5;
      y -= 6;
      serve(dim * 2.2);
      const righe = righePezzi(
        [{ testo: ripulisci(b.testo.replace(/\*\*/g, '')), grassetto: true }],
        f,
        dim,
        larghezza,
      );
      for (const r of righe) {
        serve(dim * 1.5);
        const w = lunghezzaRiga(r, f, dim);
        // il titolo di primo livello va al centro, come quello del documento
        scrivi(r, b.livello <= 1 ? margine + (larghezza - w) / 2 : margine, y - dim, dim);
        y -= dim * 1.5;
      }
      y -= 2;
    } else if (b.tipo === 'paragrafo') {
      paragrafo(b.testo, margine, larghezza);
    } else if (b.tipo === 'elenco') {
      for (const v of b.voci) {
        const dim = 10.5;
        const rientro = 16;
        const righe = righePezzi(pezziInLinea(v.testo), f, dim, larghezza - rientro);
        righe.forEach((r, i) => {
          serve(dim * 1.5);
          if (i === 0)
            pagina.drawText(ripulisci(v.segno), {
              x: margine + 3,
              y: y - dim,
              size: dim,
              font: f.normale,
              color: GRIGIO,
            });
          scrivi(r, margine + rientro, y - dim, dim);
          y -= dim * 1.5;
        });
        y -= 1.5;
      }
    } else if (b.tipo === 'nota') {
      // un riquadro grigio chiaro con un filo a sinistra
      const dim = 9.5;
      const pad = 9;
      const righe = righePezzi(pezziInLinea(b.testo), f, dim, larghezza - pad * 2 - 4);
      const alto = righe.length * dim * 1.5 + pad * 2 - 4;
      serve(Math.min(alto, 200));
      y -= 4;
      pagina.drawRectangle({
        x: margine,
        y: y - alto,
        width: larghezza,
        height: alto,
        color: FONDO,
      });
      pagina.drawRectangle({ x: margine, y: y - alto, width: 3, height: alto, color: ACCENTO });
      let yy = y - pad;
      for (const r of righe) {
        scrivi(r, margine + pad + 4, yy - dim, dim, INCHIOSTRO);
        yy -= dim * 1.5;
      }
      y -= alto + 8;
    } else if (b.tipo === 'tabella') {
      const colonne = Math.max(...b.righe.map((r) => r.length));
      const dim = 10;
      const pad = 6;
      // larghezze: in proporzione al testo più lungo di ogni colonna, con un minimo
      const misure = Array.from({ length: colonne }, (_, c) =>
        Math.max(
          40,
          ...b.righe.map((r) => {
            const t = ripulisci((r[c] ?? '').replace(/\*\*/g, ''));
            return f.grassetto.widthOfTextAtSize(t, dim) + pad * 2;
          }),
        ),
      );
      const tot = misure.reduce((a, x) => a + x, 0);
      const larg = misure.map((x) => (x / tot) * larghezza);
      // le colonne «etichetta» (dispari, 1ª, 3ª…) in una tabella senza testata
      // sono in grigio, quelle col dato in grassetto: si legge come un modulo
      b.righe.forEach((r, j) => {
        const testa = b.testata && j === 0;
        const celle = Array.from({ length: colonne }, (_, c) => {
          const testo = r[c] ?? '';
          const etichetta = !b.testata && c % 2 === 0 && colonne > 1;
          return righePezzi(
            pezziInLinea(testa ? `**${testo.replace(/\*\*/g, '')}**` : testo),
            f,
            etichetta ? dim - 1 : dim,
            larg[c] - pad * 2,
          ).map((rr) => ({ rr, etichetta }));
        });
        const n = Math.max(...celle.map((c) => c.length));
        const alto = n * dim * 1.45 + pad * 1.6;
        serve(alto);
        let x = margine;
        celle.forEach((cella, c) => {
          if (testa || cella[0]?.etichetta)
            pagina.drawRectangle({ x, y: y - alto, width: larg[c], height: alto, color: FONDO });
          pagina.drawRectangle({
            x,
            y: y - alto,
            width: larg[c],
            height: alto,
            borderColor: FILO,
            borderWidth: 0.6,
          });
          let yy = y - pad * 0.8;
          for (const { rr, etichetta } of cella) {
            const d = etichetta ? dim - 1 : dim;
            scrivi(rr, x + pad, yy - d, d, etichetta ? GRIGIO : INCHIOSTRO);
            yy -= dim * 1.45;
          }
          x += larg[c];
        });
        y -= alto;
      });
      y -= 10;
    } else if (b.tipo === 'riga') {
      y -= 6;
      serve(8);
      pagina.drawLine({
        start: { x: margine, y },
        end: { x: margine + larghezza, y },
        thickness: 0.6,
        color: FILO,
      });
      y -= 10;
    }
  }

  // ---- data e firma
  // data e firma stanno insieme, e sulla stessa pagina dell'ultimo testo se ci stanno
  y -= 14;
  serve(92);
  y -= 8;
  const destra = margine + larghezza / 2 + 20;
  const dimF = 10;
  pagina.drawText('Data e ora', { x: margine, y, size: 8.5, font: f.grassetto, color: GRIGIO });
  pagina.drawText('Firma', { x: destra, y, size: 8.5, font: f.grassetto, color: GRIGIO });
  const linea = y - 58;
  pagina.drawText(
    m.firma
      ? // quando è stata messa la firma: giorno e ora, all'ora italiana
        new Intl.DateTimeFormat('it-IT', {
          dateStyle: 'long',
          timeStyle: 'short',
          timeZone: 'Europe/Rome',
        })
          .format(m.firma.quando)
          .replace(/,? alle ore /, ', ore ')
      : '',
    { x: margine, y: linea + 4, size: dimF, font: f.normale, color: INCHIOSTRO },
  );
  pagina.drawLine({
    start: { x: margine, y: linea },
    end: { x: margine + larghezza / 2 - 20, y: linea },
    thickness: 0.7,
    color: GRIGIO,
  });
  if (m.firma) {
    const img = await doc.embedPng(pngDa(m.firma.png));
    const s = Math.min((larghezza / 2 - 20) / img.width, 52 / img.height);
    pagina.drawImage(img, {
      x: destra,
      y: linea + 2,
      width: img.width * s,
      height: img.height * s,
    });
  }
  pagina.drawLine({
    start: { x: destra, y: linea },
    end: { x: margine + larghezza, y: linea },
    thickness: 0.7,
    color: GRIGIO,
  });
  pagina.drawText(ripulisci(m.firmatario), {
    x: destra,
    y: linea - 12,
    size: 8.5,
    font: f.normale,
    color: GRIGIO,
  });

  // ---- piede: pagina n di m, e chi ha firmato nel portale (da non firmato, niente nome della squadra)
  pagine.forEach((p, i) => {
    const piede = ripulisci(
      [
        m.firma ? `Firmato nel portale ${m.squadra} da ${m.firma.chi} il ${quandoIt(m.firma.quando)}` : '',
        pagine.length > 1 ? `pagina ${i + 1} di ${pagine.length}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
    );
    if (piede) p.drawText(piede, { x: margine, y: margine - 18, size: 7.5, font: f.normale, color: GRIGIO });
  });
  return doc.save();
}

/** I nomi dei campi di un PDF compilabile, per abbinarli ai dati. */
export async function campiDelPdf(bytes: Uint8Array | Buffer): Promise<string[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  try {
    return doc
      .getForm()
      .getFields()
      .map((f) => f.getName());
  } catch {
    return [];
  }
}

/**
 * Il modulo PDF coi campi riempiti (solo i campi di testo abbinati a un dato)
 * e, se c'è, la firma col dito in fondo all'ultima pagina.
 */
export async function pdfDaModulo(
  bytes: Uint8Array | Buffer,
  mappa: Record<string, string>,
  valori: Record<string, string>,
  firma?: Firma,
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const form = doc.getForm();
  for (const [campo, dato] of Object.entries(mappa)) {
    if (!dato) continue;
    try {
      form.getTextField(campo).setText(ripulisci(valori[dato] ?? ''));
    } catch {
      // un campo che non c'è più o non è di testo: si salta
    }
  }
  if (firma) {
    const pagine = doc.getPages();
    const ultima = pagine[pagine.length - 1];
    const { width } = ultima.getSize();
    const img = await doc.embedPng(pngDa(firma.png));
    const scala = Math.min(170 / img.width, 50 / img.height);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    ultima.drawImage(img, {
      x: width - 60 - img.width * scala,
      y: 58,
      width: img.width * scala,
      height: img.height * scala,
    });
    ultima.drawText(ripulisci(`Firmato nel portale da ${firma.chi} il ${quandoIt(firma.quando)}`), {
      x: 40,
      y: 30,
      size: 7.5,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });
  }
  return doc.save();
}

// ------------------------------------------------------------------ docx

const entita = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/**
 * Il testo di un .docx in Markdown: i titoli (stili Titolo/Heading), i
 * grassetti, gli elenchi, i paragrafi. Tabelle e immagini non passano: il
 * testo sì, una cella dopo l'altra. È la base da cui si fa il modello.
 */
export async function markdownDaDocx(bytes: Buffer | Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('Non sembra un file Word (.docx).');
  const paragrafi = xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) ?? [];
  const righe: string[] = [];
  for (const p of paragrafi) {
    const stile = p.match(/<w:pStyle w:val="([^"]+)"/)?.[1] ?? '';
    const titolo =
      stile.match(/(?:Heading|Titolo|heading)\s*(\d)/)?.[1] ??
      (/^(Title|Titolo)$/i.test(stile) ? '1' : null);
    const elenco = /<w:numPr>/.test(p);
    let testo = '';
    for (const run of p.match(/<w:r[ >][\s\S]*?<\/w:r>/g) ?? []) {
      const pezzi = [...run.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g)]
        .map((x) => (x[0] === '<w:tab/>' ? ' ' : x[0] === '<w:br/>' ? '\n' : entita(x[1] ?? '')))
        .join('');
      if (!pezzi) continue;
      const g = /<w:b\/>|<w:b w:val="(?:1|true)"\/>/.test(run);
      testo += g && pezzi.trim() && !titolo ? `**${pezzi}**` : pezzi;
    }
    testo = testo.replace(/\*\*\*\*/g, '');
    if (!testo.trim()) {
      if (righe[righe.length - 1] !== '') righe.push('');
      continue;
    }
    if (titolo) righe.push('', `${'#'.repeat(Math.min(3, Number(titolo)))} ${testo.trim()}`, '');
    else if (elenco) righe.push(`- ${testo.trim()}`);
    else righe.push(testo.trim(), '');
  }
  return righe
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
