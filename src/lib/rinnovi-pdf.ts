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

// i caratteri che i font di serie del PDF non sanno scrivere diventano i
// più vicini: niente PDF rotti per un apostrofo tipografico o un emoji
const SOSTITUZIONI: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  ' ': ' ',
  '•': '-',
};
const ripulisci = (s: string) =>
  s.replace(/[‘’“”–—… •]/g, (c) => SOSTITUZIONI[c]).replace(/[^\x20-\x7e -ÿ€]/g, '');

type Riga = {
  testo: string;
  grassetto?: boolean;
  dimensione: number;
  rientro?: number;
  spazioPrima?: number;
};

/** Il Markdown, quanto basta: titoli, grassetti di riga, elenchi, paragrafi. */
function righeDaMarkdown(md: string): Riga[] {
  const out: Riga[] = [];
  for (const crudo of md.replace(/\r/g, '').split('\n')) {
    const r = crudo.trimEnd();
    if (!r.trim()) {
      out.push({ testo: '', dimensione: 6 });
      continue;
    }
    const titolo = r.match(/^(#{1,6})\s+(.*)$/);
    const senzaMarcatori = (s: string) => s.replace(/\*\*|__|\*|_(?=\S)|`/g, '');
    if (titolo) {
      const livello = titolo[1].length;
      out.push({
        testo: senzaMarcatori(titolo[2]),
        grassetto: true,
        dimensione: livello === 1 ? 15 : livello === 2 ? 13 : 11.5,
        spazioPrima: 8,
      });
      continue;
    }
    const voce = r.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
    if (voce) {
      const segno = /\d/.test(voce[1]) ? voce[1] : '-';
      out.push({ testo: `${segno} ${senzaMarcatori(voce[2])}`, dimensione: 10.5, rientro: 12 });
      continue;
    }
    const tutto = /^\*\*.*\*\*$/.test(r.trim());
    out.push({ testo: senzaMarcatori(r), grassetto: tutto, dimensione: 10.5 });
  }
  return out;
}

function aCapo(testo: string, font: PDFFont, dimensione: number, larghezza: number) {
  const parole = testo.split(/\s+/);
  const righe: string[] = [];
  let attuale = '';
  for (const p of parole) {
    const prova = attuale ? `${attuale} ${p}` : p;
    if (font.widthOfTextAtSize(prova, dimensione) <= larghezza) attuale = prova;
    else {
      if (attuale) righe.push(attuale);
      attuale = p;
    }
  }
  righe.push(attuale);
  return righe;
}

export type Firma = {
  /** PNG della firma, in base64 (data URL o no). */
  png: string;
  chi: string;
  quando: Date;
};

const quandoIt = (d: Date) =>
  new Intl.DateTimeFormat('it-IT', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Rome',
  }).format(d);

const pngDa = (s: string) => Buffer.from(s.replace(/^data:image\/png;base64,/, ''), 'base64');

/** Il PDF del documento scritto nel portale, con la firma o lo spazio per farla. */
export async function pdfDaTesto(m: {
  titolo: string;
  testo: string;
  squadra: string;
  firmatario: string;
  firma?: Firma;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(ripulisci(m.titolo));
  doc.setCreator(ripulisci(m.squadra));
  const normale = await doc.embedFont(StandardFonts.Helvetica);
  const grassetto = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4: [number, number] = [595.28, 841.89];
  const margine = 56;
  const larghezza = A4[0] - margine * 2;
  let pagina: PDFPage = doc.addPage(A4);
  let y = A4[1] - margine;
  const nuovaSeServe = (alto: number) => {
    if (y - alto < margine) {
      pagina = doc.addPage(A4);
      y = A4[1] - margine;
    }
  };

  // intestazione: la squadra piccola, il titolo grande
  pagina.drawText(ripulisci(m.squadra).toUpperCase(), {
    x: margine,
    y,
    size: 8.5,
    font: grassetto,
    color: rgb(0.45, 0.45, 0.45),
  });
  y -= 22;
  for (const r of aCapo(ripulisci(m.titolo), grassetto, 17, larghezza)) {
    nuovaSeServe(22);
    pagina.drawText(r, { x: margine, y, size: 17, font: grassetto });
    y -= 22;
  }
  y -= 6;

  for (const riga of righeDaMarkdown(m.testo)) {
    if (!riga.testo) {
      y -= riga.dimensione;
      continue;
    }
    y -= riga.spazioPrima ?? 0;
    const font = riga.grassetto ? grassetto : normale;
    const x = margine + (riga.rientro ?? 0);
    for (const pezzo of aCapo(
      ripulisci(riga.testo),
      font,
      riga.dimensione,
      larghezza - (riga.rientro ?? 0),
    )) {
      const alto = riga.dimensione * 1.45;
      nuovaSeServe(alto);
      pagina.drawText(pezzo, { x, y, size: riga.dimensione, font });
      y -= alto;
    }
  }

  // la firma, in fondo
  nuovaSeServe(130);
  y -= 24;
  const destra = margine + larghezza / 2 + 20;
  pagina.drawText(
    `Luogo e data: ${m.firma ? quandoIt(m.firma.quando) : '______________________'}`,
    {
      x: margine,
      y,
      size: 10,
      font: normale,
    },
  );
  pagina.drawText('Firma', { x: destra, y, size: 10, font: grassetto });
  const linea = y - 62;
  if (m.firma) {
    const img = await doc.embedPng(pngDa(m.firma.png));
    const scala = Math.min((larghezza / 2 - 20) / img.width, 54 / img.height);
    pagina.drawImage(img, {
      x: destra,
      y: linea + 4,
      width: img.width * scala,
      height: img.height * scala,
    });
  }
  pagina.drawLine({
    start: { x: destra, y: linea },
    end: { x: margine + larghezza, y: linea },
    thickness: 0.7,
    color: rgb(0.3, 0.3, 0.3),
  });
  pagina.drawText(ripulisci(m.firmatario), { x: destra, y: linea - 13, size: 9, font: normale });
  if (m.firma) {
    pagina.drawText(
      ripulisci(
        `Firmato nel portale ${m.squadra} da ${m.firma.chi} il ${quandoIt(m.firma.quando)}`,
      ),
      { x: margine, y: margine - 20, size: 7.5, font: normale, color: rgb(0.45, 0.45, 0.45) },
    );
  }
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
