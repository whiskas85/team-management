'use client';

import { useEffect, useMemo, useState } from 'react';
import { CARATTERI, riempi, type CampoBiglietto } from '@/lib/biglietti';
import { Icona } from './Icona';
import { mostraToast } from './Toast';

/**
 * Il biglietto di auguri, fatto nel browser dal suo modello SVG: i segnaposto
 * si riempiono coi valori, i testi troppo lunghi si stringono, caratteri e
 * logo si incorporano, e il risultato si mostra come immagine o diventa JPEG.
 * Quello che si vede nell'anteprima è esattamente quello che si scarica.
 */
export type DatiBiglietto = {
  id: string;
  nome: string;
  larghezza: number;
  altezza: number;
  campi: CampoBiglietto[];
  /** Cambia quando cambia il modello: l'indirizzo non resta vecchio. */
  versione: number;
  /** L'anno da scrivere al posto di {{anno}}: quello della prossima festa. */
  anno: number;
  /** Il logo della festa, se c'è; se no quello della squadra. */
  logo?: string;
};

/* ----------------------------------------------------- ingredienti */

const memo = new Map<string, Promise<string>>();
const unaVolta = (chiave: string, fai: () => Promise<string>) => {
  let p = memo.get(chiave);
  if (!p) {
    p = fai();
    p.catch(() => memo.delete(chiave));
    memo.set(chiave, p);
  }
  return p;
};

const inDataUrl = (blob: Blob) =>
  new Promise<string>((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(new Error('Lettura non riuscita.'));
    r.readAsDataURL(blob);
  });

const modelloDi = (b: DatiBiglietto) =>
  unaVolta(`modello:${b.id}:${b.versione}`, async () => {
    const r = await fetch(`/api/biglietti/${b.id}?v=${b.versione}`);
    if (!r.ok) throw new Error('Il modello non si carica.');
    return r.text();
  });

/**
 * Il logo, incorporato: un'immagine SVG non va a prenderlo fuori. Quello della
 * festa se il biglietto ne ha uno, se no quello della squadra.
 */
const logoDi = (b: DatiBiglietto) =>
  unaVolta(`logo:${b.logo ?? ''}`, async () => {
    const festa = b.logo ? await fetch(b.logo).catch(() => null) : null;
    const r = festa?.ok ? festa : await fetch('/api/squadra/logo');
    return r.ok ? inDataUrl(await r.blob()) : '';
  });

/**
 * I caratteri, in due modi: caricati nella pagina (servono a misurare i testi)
 * e come @font-face incorporato nel SVG (servono a disegnarli).
 */
const stileCaratteri = () =>
  unaVolta('caratteri', async () => {
    const regole = await Promise.all(
      Object.entries(CARATTERI).map(async ([famiglia, file]) => {
        try {
          const blob = await (await fetch(file)).blob();
          const url = await inDataUrl(blob);
          const f = new FontFace(famiglia, `url(${url})`, { weight: '100 900' });
          await f.load();
          document.fonts.add(f);
          return `@font-face{font-family:"${famiglia}";src:url(${url}) format("woff2");font-weight:100 900;}`;
        } catch {
          return '';
        }
      }),
    );
    return regole.join('');
  });

/* --------------------------------------------------------- fattura */

const attributo = (el: Element, nome: string) => {
  const diretto = el.getAttribute(nome);
  if (diretto) return diretto;
  const stile = el.getAttribute('style') ?? '';
  return stile.match(new RegExp(`${nome}\\s*:\\s*([^;]+)`))?.[1]?.trim() ?? null;
};

/**
 * I testi con data-larghezza-max più larghi del permesso si rimpiccioliscono
 * fino a starci: «Buone feste a tutta la squadra Zero Dark» non esce dal
 * biglietto, si fa più piccolo.
 */
function stringiTesti(doc: Document) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  for (const el of doc.querySelectorAll('text[data-larghezza-max]')) {
    const max = Number(el.getAttribute('data-larghezza-max'));
    const dim = parseFloat(attributo(el, 'font-size') ?? '');
    if (!(max > 0) || !(dim > 0)) continue;
    const famiglia = attributo(el, 'font-family') ?? 'serif';
    const peso = attributo(el, 'font-weight') ?? '400';
    ctx.font = `${peso} ${dim}px ${famiglia}`;
    const spaziatura = parseFloat(attributo(el, 'letter-spacing') ?? '0') || 0;
    const testo = el.textContent ?? '';
    const largo = ctx.measureText(testo).width + spaziatura * testo.length;
    if (largo > max) {
      const nuova = Math.max(6, Math.floor((dim * max) / largo));
      el.setAttribute('font-size', String(nuova));
      if (el.getAttribute('style'))
        el.setAttribute('style', el.getAttribute('style')!.replace(/font-size\s*:[^;]+;?/, ''));
      if (spaziatura) el.setAttribute('letter-spacing', String((spaziatura * nuova) / dim));
    }
  }
}

/** Il SVG finito, coi valori dentro: pronto da mostrare o da fare JPEG. */
async function svgFinito(b: DatiBiglietto, valori: Record<string, string>, squadra: string) {
  const [modello, logo, caratteri] = await Promise.all([modelloDi(b), logoDi(b), stileCaratteri()]);
  const pieno = riempi(modello, {
    ...valori,
    squadra,
    anno: String(b.anno),
    logo,
  });
  const doc = new DOMParser().parseFromString(pieno, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('Il modello ha un errore e non si legge.');
  // le due impaginazioni: con il campo compilato e senza
  const pieno_ = (k: string | null) => !!k && !!valori[k.toLowerCase()]?.trim();
  for (const el of doc.querySelectorAll('[data-se]'))
    if (!pieno_(el.getAttribute('data-se'))) el.remove();
  for (const el of doc.querySelectorAll('[data-se-non]'))
    if (pieno_(el.getAttribute('data-se-non'))) el.remove();
  stringiTesti(doc);
  const svg = doc.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  const stile = doc.createElementNS(NS, 'style');
  stile.textContent = caratteri;
  svg.insertBefore(stile, svg.firstChild);
  return new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' });
}

const immagineDa = (url: string) =>
  new Promise<HTMLImageElement>((ok, ko) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ko(new Error('Il biglietto non si disegna.'));
    img.src = url;
  });

async function inJpeg(b: DatiBiglietto, valori: Record<string, string>, squadra: string) {
  const url = URL.createObjectURL(await svgFinito(b, valori, squadra));
  try {
    const img = await immagineDa(url);
    const tela = document.createElement('canvas');
    tela.width = b.larghezza;
    tela.height = b.altezza;
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    return await new Promise<Blob>((ok, ko) =>
      tela.toBlob(
        (x) => (x ? ok(x) : ko(new Error('Non sono riuscito a fare il JPEG.'))),
        'image/jpeg',
        0.92,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

const nomeFile = (b: DatiBiglietto) =>
  `auguri-${
    b.nome
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'biglietto'
  }.jpg`;

const proposti = (b: DatiBiglietto) =>
  Object.fromEntries(b.campi.map((c) => [c.chiave, c.proposto]));

/* --------------------------------------------------------- anteprima */

function Anteprima({
  b,
  valori,
  squadra,
}: {
  b: DatiBiglietto;
  valori: Record<string, string>;
  squadra: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    let fatto: string | null = null;
    // un attimo di respiro mentre si scrive: non si ridisegna a ogni lettera
    const t = setTimeout(async () => {
      try {
        const blob = await svgFinito(b, valori, squadra);
        if (!vivo) return;
        fatto = URL.createObjectURL(blob);
        setUrl((prima) => {
          if (prima) URL.revokeObjectURL(prima);
          return fatto;
        });
        setErrore(null);
      } catch (e) {
        if (vivo) setErrore((e as Error).message);
      }
    }, 150);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [b, valori, squadra]);

  return (
    <div
      className="relative overflow-hidden rounded-lg border border-line bg-black"
      style={{ aspectRatio: `${b.larghezza} / ${b.altezza}` }}
    >
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Anteprima di ${b.nome}`} className="block h-full w-full" />
      )}
      {!url && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-muted">
          {errore ?? 'Preparo il biglietto…'}
        </div>
      )}
    </div>
  );
}

/** L'anteprima nell'elenco, coi testi proposti. */
export function AnteprimaBiglietto({ b, squadra }: { b: DatiBiglietto; squadra: string }) {
  const valori = useMemo(() => proposti(b), [b]);
  return <Anteprima b={b} valori={valori} squadra={squadra} />;
}

/* ------------------------------------------------------ personalizza */

/**
 * Chi manda gli auguri: compila i campi (se il biglietto ne ha), guarda il
 * risultato, lo scarica o lo condivide — dal telefono, dritto su WhatsApp.
 */
export function PersonalizzaBiglietto({ b, squadra }: { b: DatiBiglietto; squadra: string }) {
  const [scritti, setScritti] = useState<Record<string, string>>(() => proposti(b));
  // i campi facoltativi accesi: partono accesi solo se hanno un testo proposto
  const [accesi, setAccesi] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(b.campi.filter((c) => c.facoltativo).map((c) => [c.chiave, !!c.proposto])),
  );
  // quello che va sul biglietto: un facoltativo spento è come vuoto
  const valori = useMemo(
    () =>
      Object.fromEntries(
        b.campi.map((c) => [
          c.chiave,
          c.facoltativo && !accesi[c.chiave] ? '' : (scritti[c.chiave] ?? ''),
        ]),
      ),
    [b, scritti, accesi],
  );
  const [lavoro, setLavoro] = useState<'fermo' | 'scarico' | 'condivido'>('fermo');

  const scarica = async () => {
    setLavoro('scarico');
    try {
      const blob = await inJpeg(b, valori, squadra);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = nomeFile(b);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      mostraToast((e as Error).message, 'errore');
    }
    setLavoro('fermo');
  };

  const condividi = async () => {
    setLavoro('condivido');
    try {
      const file = new File([await inJpeg(b, valori, squadra)], nomeFile(b), {
        type: 'image/jpeg',
      });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else
        mostraToast('Da qui non si può condividere direttamente: scaricalo e allegalo.', 'errore');
    } catch (e) {
      // chiudere la scelta dell'app non è un errore
      if ((e as Error).name !== 'AbortError') mostraToast((e as Error).message, 'errore');
    }
    setLavoro('fermo');
  };

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
      <Anteprima b={b} valori={valori} squadra={squadra} />
      <div className="space-y-4">
        {b.campi.length === 0 ? (
          <p className="text-sm text-muted">
            È un biglietto generico: non ha testi da cambiare, è già pronto da mandare.
          </p>
        ) : (
          <>
            {b.campi.map((c) =>
              c.facoltativo ? (
                <div key={c.chiave} className="space-y-2">
                  {/* sì o no, poi il campo: spento, il biglietto resta generico */}
                  <label className="flex items-center justify-between gap-3 text-sm">
                    <span>Personalizza con {c.etichetta.toLowerCase()}</span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={!!accesi[c.chiave]}
                      onChange={(e) => setAccesi((v) => ({ ...v, [c.chiave]: e.target.checked }))}
                      className="h-5 w-5 accent-nvg"
                    />
                  </label>
                  {accesi[c.chiave] && (
                    <input
                      value={scritti[c.chiave] ?? ''}
                      maxLength={120}
                      onChange={(e) => setScritti((v) => ({ ...v, [c.chiave]: e.target.value }))}
                      className="input"
                      placeholder={c.etichetta}
                      aria-label={c.etichetta}
                      autoFocus
                    />
                  )}
                </div>
              ) : (
                <label key={c.chiave} className="block">
                  <span className="mb-1 block text-xs text-muted">{c.etichetta}</span>
                  <input
                    value={scritti[c.chiave] ?? ''}
                    maxLength={120}
                    onChange={(e) => setScritti((v) => ({ ...v, [c.chiave]: e.target.value }))}
                    className="input"
                    placeholder={c.proposto || c.etichetta}
                  />
                </label>
              ),
            )}
            <button
              type="button"
              onClick={() => setScritti(proposti(b))}
              className="text-xs text-muted underline hover:text-ink"
            >
              Rimetti i testi proposti
            </button>
          </>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button
            type="button"
            onClick={scarica}
            disabled={lavoro !== 'fermo'}
            className="btn-ghost"
          >
            <Icona nome="scarica" size={16} />
            {lavoro === 'scarico' ? 'Preparo…' : 'Scarica JPEG'}
          </button>
          <button
            type="button"
            onClick={condividi}
            disabled={lavoro !== 'fermo'}
            className="btn-primary"
          >
            <Icona nome="condividi" size={16} />
            {lavoro === 'condivido' ? 'Preparo…' : 'Condividi'}
          </button>
        </div>
        <p className="text-[11px] text-muted">
          «Condividi» dal telefono apre WhatsApp, Instagram e le altre app; dal computer scaricalo e
          allegalo.
        </p>
      </div>
    </div>
  );
}

/** Il testo per l'intelligenza artificiale, da copiare con un tocco. */
export function CopiaPrompt({ testo }: { testo: string }) {
  const [fatto, setFatto] = useState(false);
  return (
    <div className="space-y-2">
      <pre className="whitespace-pre-wrap break-words rounded-md border border-line bg-surface2 p-3 font-sans text-xs leading-relaxed text-ink">
        {testo}
      </pre>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(testo);
              setFatto(true);
              setTimeout(() => setFatto(false), 2000);
            } catch {
              mostraToast('Il browser non lascia copiare: seleziona il testo a mano.', 'errore');
            }
          }}
          className="btn-ghost btn-sm"
        >
          <Icona nome="duplica" size={15} />
          {fatto ? 'Copiato' : 'Copia il prompt'}
        </button>
      </div>
    </div>
  );
}
