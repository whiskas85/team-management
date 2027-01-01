'use client';

import { useRef, useState, useTransition } from 'react';
import { Icona } from './Icona';
import { salvaFotoProfilo } from '@/actions/foto';

/** Come viene salvata: la foto quadrata, la copertina larga il doppio dell'altezza. */
const MISURE = { tonda: [512, 512], larga: [1600, 800] } as const;

/**
 * Ritaglio della foto profilo (o della copertina), tutto nel browser: si sposta
 * e si ingrandisce l'immagine dentro una maschera, e al server arriva già
 * l'inquadratura finita. Così non serve nessuna libreria e non si caricano file enormi.
 */
export function RitagliaFoto({
  fotoAttuale,
  azione = salvaFotoProfilo,
  png = false,
  cosa = 'foto',
  rimovibile = true,
  forma = 'tonda',
  onFatto,
}: {
  fotoAttuale: string | null;
  /** Dove va il ritaglio: la foto profilo, se non si dice altro. */
  azione?: (dati: string | null) => Promise<{ errore?: string }>;
  /** PNG con lo sfondo trasparente: per un logo disegnato. */
  png?: boolean;
  /** Come chiamarla nei pulsanti e nei messaggi. */
  cosa?: 'foto' | 'logo' | 'copertina';
  /** Se c'è il pulsante per toglierla: un logo di partenza si sostituisce e basta. */
  rimovibile?: boolean;
  /** La maschera: tonda per la foto, larga per la copertina. */
  forma?: keyof typeof MISURE;
  /** A lavoro finito: la finestra che lo contiene si chiude. */
  onFatto?: () => void;
}) {
  const Cosa = { logo: 'Logo', foto: 'Foto', copertina: 'Copertina' }[cosa];
  const larga = forma === 'larga';
  const [sorgente, setSorgente] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [esito, setEsito] = useState<{ tipo: 'ok' | 'errore'; testo: string } | null>(null);
  const [inCorso, avvia] = useTransition();

  // quanto è grande la maschera sullo schermo e l'immagine che la riempie
  const [misura, setMisura] = useState({ w: 256, h: 256, iw: 256, ih: 256 });
  const maschera = useRef<HTMLDivElement>(null);

  const immagine = useRef<HTMLImageElement | null>(null);
  const trascina = useRef<{ x: number; y: number } | null>(null);

  const scegli = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setEsito({ tipo: 'errore', testo: 'Serve un file immagine (JPG, PNG o WEBP).' });
      return;
    }
    const lettore = new FileReader();
    lettore.onload = () => {
      setSorgente(lettore.result as string);
      setZoom(1);
      setPos({ x: 0, y: 0 });
      setEsito(null);
    };
    lettore.readAsDataURL(file);
  };

  /** Caricata l'immagine: quanto è grande per riempire la maschera senza vuoti. */
  const adatta = (img: HTMLImageElement) => {
    const m = maschera.current;
    if (!m || !img.naturalWidth) return;
    const w = m.clientWidth;
    const h = m.clientHeight;
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    setMisura({ w, h, iw: img.naturalWidth * k, ih: img.naturalHeight * k });
  };

  /** Una foto non lascia mai vuoti ai bordi; un logo si sposta dove si vuole. */
  const dentro = (p: { x: number; y: number }, z: number) => {
    if (png) return p;
    const mx = Math.max(0, (misura.iw * z - misura.w) / 2);
    const my = Math.max(0, (misura.ih * z - misura.h) / 2);
    return {
      x: Math.min(mx, Math.max(-mx, p.x)),
      y: Math.min(my, Math.max(-my, p.y)),
    };
  };

  /** Disegna la porzione visibile sul canvas e la manda al server. */
  const salva = () => {
    const img = immagine.current;
    if (!img) return;

    const [LARGO, ALTO] = MISURE[forma];
    const tela = document.createElement('canvas');
    tela.width = LARGO;
    tela.height = ALTO;
    const ctx = tela.getContext('2d');
    if (!ctx) return;

    // la stessa inquadratura dell'anteprima, in grande
    const scala = LARGO / misura.w;
    const larghezza = misura.iw * zoom * scala;
    const altezza = misura.ih * zoom * scala;
    const x = (LARGO - larghezza) / 2 + pos.x * scala;
    const y = (ALTO - altezza) / 2 + pos.y * scala;

    if (!png) {
      ctx.fillStyle = '#0e110e';
      ctx.fillRect(0, 0, LARGO, ALTO);
    }
    ctx.drawImage(img, x, y, larghezza, altezza);

    const dati = png ? tela.toDataURL('image/png') : tela.toDataURL('image/jpeg', 0.88);

    avvia(async () => {
      const risposta = await azione(dati);
      if (risposta.errore) setEsito({ tipo: 'errore', testo: risposta.errore });
      else {
        setEsito({ tipo: 'ok', testo: `${Cosa} aggiornat${cosa === 'logo' ? 'o' : 'a'}.` });
        setSorgente(null);
        onFatto?.();
      }
    });
  };

  const rimuovi = () =>
    avvia(async () => {
      const risposta = await azione(null);
      if (risposta.errore) setEsito({ tipo: 'errore', testo: risposta.errore });
      else {
        setEsito({ tipo: 'ok', testo: `${Cosa} rimoss${cosa === 'logo' ? 'o' : 'a'}.` });
        onFatto?.();
      }
    });

  return (
    <div className="space-y-3">
      {esito && (
        <p
          className={`rounded-md border px-3 py-2 text-xs ${
            esito.tipo === 'ok'
              ? 'border-nvg/40 bg-nvg/10 text-nvg'
              : 'border-danger/40 bg-danger/10 text-danger'
          }`}
        >
          {esito.testo}
        </p>
      )}

      {!sorgente ? (
        <div className="flex flex-wrap items-center gap-4">
          <span
            className={`flex shrink-0 items-center justify-center overflow-hidden border border-line bg-surface2 ${
              larga ? 'aspect-[2/1] w-full rounded-lg' : 'h-24 w-24 rounded-full'
            }`}
          >
            {fotoAttuale ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={fotoAttuale} alt={Cosa} className="h-full w-full object-cover" />
            ) : (
              <Icona nome={larga ? 'fotocamera' : 'profilo'} size={32} />
            )}
          </span>

          <div className={`flex flex-wrap gap-2 ${larga ? 'w-full justify-end' : ''}`}>
            <label className="btn-ghost cursor-pointer">
              <Icona nome="carica" size={15} />
              {fotoAttuale
                ? `Cambia ${cosa}`
                : cosa === 'logo'
                  ? 'Carica un logo'
                  : 'Carica una foto'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => scegli(e.target.files?.[0])}
              />
            </label>

            {fotoAttuale && rimovibile && (
              <button
                type="button"
                onClick={rimuovi}
                disabled={inCorso}
                className="btn-danger btn-sm"
              >
                <Icona nome="elimina" size={15} /> Rimuovi
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* la maschera: si trascina l'immagine sotto */}
          <div
            ref={maschera}
            className={`relative mx-auto cursor-move touch-none overflow-hidden bg-surface2 ring-2 ring-nvg/50 ${
              larga ? 'aspect-[2/1] w-full rounded-lg' : 'h-64 w-64 rounded-full'
            }`}
            onPointerDown={(e) => {
              trascina.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!trascina.current) return;
              setPos(
                dentro(
                  { x: e.clientX - trascina.current.x, y: e.clientY - trascina.current.y },
                  zoom,
                ),
              );
            }}
            onPointerUp={() => {
              trascina.current = null;
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={immagine}
              src={sorgente}
              alt="Da ritagliare"
              draggable={false}
              onLoad={(e) => adatta(e.currentTarget)}
              className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{
                transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px) scale(${zoom})`,
                width: misura.iw,
                height: misura.ih,
              }}
            />
          </div>

          <div className="flex items-center gap-3">
            <Icona nome="cerca" size={14} />
            <input
              type="range"
              min="1"
              max="3"
              step="0.02"
              value={zoom}
              onChange={(e) => {
                const z = Number(e.target.value);
                setZoom(z);
                setPos((p) => dentro(p, z));
              }}
              aria-label="Ingrandimento"
              className="flex-1 accent-[color:var(--nvg)]"
            />
            <span className="num w-12 text-right text-xs text-muted">{zoom.toFixed(1)}×</span>
          </div>

          <p className="text-center text-[11px] text-muted">
            Trascina per spostare, usa il cursore per ingrandire.
            {larga && ' Sul computer la fascia è più bassa: il soggetto sta bene al centro.'}
          </p>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setSorgente(null)}
              className="btn-ghost"
              disabled={inCorso}
            >
              Annulla
            </button>
            <button type="button" onClick={salva} disabled={inCorso} className="btn-primary">
              <Icona nome="salva" size={15} />
              {inCorso ? 'Salvo…' : 'Salva'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
