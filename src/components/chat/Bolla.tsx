'use client';

import Link from 'next/link';
import { memo, useEffect, useRef, useState } from 'react';
import type { MessaggioVisto, PersonaChat } from '@/lib/chat-tipi';
import { mega } from '@/lib/allegati';
import { Icona } from '../Icona';
import { Faccia, ora, TestoChat } from './pezzi';
import { Mappina } from './Allega';
import { EventoInChat } from './EventoInChat';
import { linkPunto } from './fuori';
import { SondaggioInChat } from './Sondaggio';
import { Vocale } from './Vocale';

const conMouse = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

/**
 * Un messaggio. Toccandolo (sul computer: tasto destro, o la freccia) si apre cosa
 * farci; tenendo premuto in un punto qualsiasi della sua riga si comincia a
 * sceglierne più d'uno, e allora ogni tocco sceglie o lascia; trascinandolo
 * verso destra si risponde, verso sinistra si inoltra.
 */
export const Bolla = memo(function Bolla({
  m,
  conFaccia,
  conNome,
  spazioFaccia,
  letto,
  acceso,
  fermo,
  scelta = null,
  onApri,
  onLunga,
  onRispondi,
  onInoltra,
  onEvento,
  onSalta,
  onFoto,
  onReagisci,
  onVota,
  onPersona,
}: {
  m: MessaggioVisto;
  /** L'ultimo di una fila della stessa persona: lì sta la faccia. */
  conFaccia: boolean;
  conNome: boolean;
  /** Nelle chat con più persone i messaggi lasciano il posto alla faccia. */
  spazioFaccia: boolean;
  /** Solo sui miei: qualcuno l'ha letto. */
  letto: boolean;
  /** Ci si è appena saltati sopra da una citazione. */
  acceso: boolean;
  fermo: boolean;
  /** Se se ne stanno scegliendo più d'uno: questo c'è, o no. Nullo, non si sta scegliendo. */
  scelta?: boolean | null;
  onApri: (m: MessaggioVisto) => void;
  /** Tenuto premuto, o toccato mentre si sceglie. Senza, tenerlo premuto lo apre. */
  onLunga?: (m: MessaggioVisto) => void;
  onRispondi: (m: MessaggioVisto) => void;
  onInoltra: (m: MessaggioVisto) => void;
  /** La risposta a un'attività mandata qui. */
  onEvento: (m: MessaggioVisto, stato: string) => void;
  onSalta: (id: string) => void;
  onFoto: (m: MessaggioVisto) => void;
  onReagisci: (m: MessaggioVisto, emoji: string) => void;
  onVota: (m: MessaggioVisto, scelte: string[]) => Promise<unknown>;
  /** Toccata la faccia o il nome di chi scrive. */
  onPersona: (p: PersonaChat) => void;
}) {
  const presa = useRef<{ x: number; y: number; lato: boolean } | null>(null);
  const [tirato, setTirato] = useState(0);
  const mosso = useRef(false);
  // la pressione lunga si conta qui: l'iPhone non manda il «tasto destro»
  const attesa = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lunga = useRef(false);
  useEffect(() => () => clearTimeout(attesa.current), []);

  if (m.tipo === 'SISTEMA')
    return (
      <p className="my-2 text-center text-xs text-muted">
        <span className="rounded-full bg-surface2 px-3 py-1">{m.testo}</span>
      </p>
    );

  const apri = () => !m.eliminato && onApri(m);
  const soloImmagine = (m.tipo === 'FOTO' || m.tipo === 'GIF') && !m.testo && !m.risposta;
  const sorgente = m.tipo === 'GIF' ? m.gif : m.file?.url;

  const inoltro = scelta === null && colPulsante(m) && (
    <button
      type="button"
      onClick={() => onInoltra(m)}
      aria-label="Inoltra"
      title="Inoltra"
      className="flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-full bg-surface2 text-muted hover:text-ink"
    >
      <Icona nome="inoltra" size={16} />
    </button>
  );

  const coda = (
    <span
      className={`num float-right ml-2 mt-1.5 flex select-none items-center gap-1 text-[10px] leading-none ${
        soloImmagine && !m.eliminato
          ? 'absolute bottom-1.5 right-1.5 rounded-full bg-black/55 px-1.5 py-1 text-white'
          : 'relative top-0.5 text-muted'
      }`}
    >
      {m.modificato && !m.eliminato && 'modificato '}
      {ora(m.creatoIl)}
      {m.mio && !m.eliminato && (
        <span className={letto ? 'text-nvg' : ''} title={letto ? 'Letto' : 'Inviato'}>
          <Icona nome={letto ? 'letto' : 'approva'} size={13} />
        </span>
      )}
    </span>
  );

  return (
    <div
      id={`m-${m.id}`}
      // col dito il testo non si seleziona: tenendo premuto si apre il menu, e
      // Android ci metterebbe sopra le maniglie e la ricerca di Google
      className={`group relative flex items-end gap-2 rounded-lg transition-colors duration-700 [@media(pointer:coarse)]:select-none [@media(pointer:coarse)]:[-webkit-touch-callout:none] ${
        m.mio ? 'justify-end' : ''
      } ${acceso || scelta ? 'bg-nvg/25' : ''}`}
      onTouchStart={(e) => {
        mosso.current = false;
        lunga.current = false;
        clearTimeout(attesa.current);
        // su un collegamento resta il menu del telefono, sulla barra di un vocale si cerca il punto
        if (scelta === null && !m.eliminato && !(e.target as Element).closest('a, input'))
          attesa.current = setTimeout(() => {
            lunga.current = true;
            presa.current = null;
            navigator.vibrate?.(15);
            if (onLunga && siInoltra(m)) onLunga(m);
            else apri();
          }, 450);
        presa.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, lato: false };
      }}
      onTouchMove={(e) => {
        const p = presa.current;
        if (!p || m.eliminato || scelta !== null) return;
        const dx = e.touches[0].clientX - p.x;
        const dy = Math.abs(e.touches[0].clientY - p.y);
        if (Math.abs(dx) > 8 || dy > 8) {
          mosso.current = true;
          clearTimeout(attesa.current);
        }
        if (!p.lato) {
          if (dy > 10) presa.current = null;
          // in una chat ferma non si risponde; i sondaggi restano dove sono
          else if ((dx > 12 && !fermo) || (dx < -12 && siInoltra(m))) p.lato = true;
        }
        if (p.lato) setTirato(Math.max(siInoltra(m) ? -70 : 0, Math.min(fermo ? 0 : 70, dx)));
      }}
      onTouchCancel={() => {
        clearTimeout(attesa.current);
        presa.current = null;
        setTirato(0);
      }}
      onTouchEnd={(e) => {
        clearTimeout(attesa.current);
        // il menu è già aperto: alzare il dito non deve premere quello che c'è sotto
        if (lunga.current) e.preventDefault();
        if (tirato > 45) onRispondi(m);
        if (tirato < -45) onInoltra(m);
        presa.current = null;
        setTirato(0);
      }}
      onContextMenu={(e) => {
        // il tasto destro su un collegamento resta quello del browser
        if ((e.target as Element).closest('a')) return;
        e.preventDefault();
        // col dito ci pensa il conto qui sopra
        if (scelta === null && conMouse()) apri();
      }}
      style={{ touchAction: 'pan-y' }}
    >
      {scelta !== null && (
        <span
          aria-hidden
          className={`mb-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
            m.mio ? 'mr-auto' : ''
          } ${scelta ? 'border-nvg bg-nvg text-nvgink' : 'border-muted bg-surface'} ${siInoltra(m) ? '' : 'invisible'}`}
        >
          {scelta && <Icona nome="approva" size={14} />}
        </span>
      )}
      {tirato !== 0 && (
        <span
          aria-hidden
          className={`absolute top-1/2 -translate-y-1/2 text-nvg ${tirato > 0 ? 'left-1' : 'right-1'}`}
          style={{ opacity: Math.min(1, Math.abs(tirato) / 45) }}
        >
          <Icona nome={tirato > 0 ? 'rispondi' : 'inoltra'} size={20} />
        </span>
      )}
      {spazioFaccia && !m.mio && (
        <span className="w-8 shrink-0">
          {conFaccia && m.autore && (
            <button
              type="button"
              className="block rounded-full"
              aria-label={`Profilo di ${m.autore.nome}`}
              onClick={() => onPersona(m.autore!)}
            >
              <Faccia p={m.autore} size="md" />
            </button>
          )}
        </span>
      )}
      {m.mio && inoltro}
      <div className={`min-w-0 max-w-[82%] sm:max-w-[70%] ${m.mio ? 'text-right' : ''}`}>
        <div
          className={`relative inline-block max-w-full rounded-2xl text-left text-[15px] leading-snug ${
            m.mio
              ? 'rounded-br-md bg-surface ring-1 ring-nvg/30 [background-image:linear-gradient(rgb(var(--c-nvg)/0.2),rgb(var(--c-nvg)/0.2))]'
              : 'rounded-bl-md bg-surface2 ring-1 ring-line'
          } ${soloImmagine && !m.eliminato ? 'overflow-hidden' : 'px-3 py-1.5'}`}
          style={{
            transform: tirato ? `translateX(${tirato}px)` : undefined,
            transition: tirato ? 'none' : 'transform 160ms ease-out',
          }}
          onClick={(e) => {
            // col mouse il clic serve a selezionare il testo: lì c'è la freccia
            if (conMouse() || mosso.current) return;
            if ((e.target as Element).closest('a, button, input, label, audio')) return;
            apri();
          }}
        >
          {conNome && !m.mio && !m.eliminato && (
            <p className={`text-[13px] font-semibold text-nvg ${soloImmagine ? 'px-3 pb-1 pt-1.5' : ''}`}>
              {m.autore ? (
                <button type="button" className="text-left font-semibold" onClick={() => onPersona(m.autore!)}>
                  {m.autore.nome}
                </button>
              ) : (
                'Account eliminato'
              )}
            </p>
          )}
          {m.eliminato ? (
            <span className="italic text-muted">Messaggio eliminato</span>
          ) : (
            <>
              {m.inoltrato && (
                <p className={`flex items-center gap-1 text-xs italic text-muted ${soloImmagine ? 'px-3 py-1' : ''}`}>
                  <Icona nome="inoltra" size={13} /> Inoltrato
                </p>
              )}
              {m.risposta && (
                <button
                  type="button"
                  onClick={() => onSalta(m.risposta!.id)}
                  className="mb-1 block w-full min-w-0 rounded border-l-[3px] border-nvg bg-nvg/10 px-2 py-1 text-left text-[13px]"
                >
                  <span className="block truncate font-semibold text-nvg">
                    {m.risposta.chi ?? 'Account eliminato'}
                  </span>
                  <span className="line-clamp-2 text-muted">{m.risposta.testo}</span>
                </button>
              )}
              {(m.tipo === 'FOTO' || m.tipo === 'GIF') && sorgente && (
                <button
                  type="button"
                  onClick={() => (m.tipo === 'FOTO' ? onFoto(m) : apri())}
                  aria-label={m.tipo === 'FOTO' ? 'Apri la foto' : 'GIF'}
                  className={`block max-w-full overflow-hidden ${soloImmagine ? '' : 'mb-1 rounded-lg'}`}
                  style={{
                    // il posto si tiene prima che la foto arrivi: la chat non salta
                    aspectRatio: `${m.larghezza ?? 4} / ${m.altezza ?? 3}`,
                    // misura fissa, non in percentuale: la bolla si stringe attorno a lei
                    width: misura(m.larghezza, m.altezza),
                    minWidth: 120,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sorgente}
                    alt={m.tipo === 'FOTO' ? 'Foto' : 'GIF'}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              )}
              {m.tipo === 'VOCALE' && m.file && <Vocale url={m.file.url} durata={m.durata} />}
              {m.tipo === 'DOCUMENTO' &&
                (m.file ? (
                  <DocumentoInChat url={m.file.url} nome={m.file.nome} peso={m.file.peso} />
                ) : (
                  <p className="italic text-muted">Documento tolto</p>
                ))}
              {m.tipo === 'SONDAGGIO' &&
                (m.sondaggio ? (
                  <SondaggioInChat s={m.sondaggio} fermo={fermo} onVota={(x) => onVota(m, x)} />
                ) : (
                  <p className="italic text-muted">Un sondaggio che non puoi vedere, o tolto.</p>
                ))}
              {m.posizione && (
                <a
                  href={linkPunto(m.posizione)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-60 max-w-full"
                >
                  <span className="block overflow-hidden rounded-lg">
                    <Mappina {...m.posizione} altezza={130} />
                  </span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-nvg">
                    <Icona nome="campi" size={16} /> Apri nella mappa
                  </span>
                  <span className="num block text-xs text-muted">
                    {m.posizione.lat.toFixed(5)}, {m.posizione.lng.toFixed(5)}
                  </span>
                </a>
              )}
              {m.tipo === 'EVENTO' && <EventoInChat e={m.evento} onRispondi={(s) => onEvento(m, s)} />}
              {m.testo && (
                <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  <TestoChat testo={m.testo} />
                </span>
              )}
            </>
          )}
          {coda}
          {!m.eliminato && (
            <button
              type="button"
              onClick={apri}
              aria-label="Cosa fare con questo messaggio"
              className={`absolute top-1 hidden rounded-full border border-line bg-surface p-1 text-muted opacity-0 hover:text-ink focus:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:block ${
                m.mio ? (inoltro ? '-left-[4.75rem]' : '-left-9') : inoltro ? '-right-[4.75rem]' : '-right-9'
              }`}
            >
              <span className="block rotate-90">
                <Icona nome="freccia" size={14} />
              </span>
            </button>
          )}
        </div>
        {m.reazioni.length > 0 && (
          <div className={`mt-1 flex flex-wrap gap-1 ${m.mio ? 'justify-end' : ''}`}>
            {m.reazioni.map((r) => (
              <button
                key={r.emoji}
                type="button"
                disabled={fermo}
                onClick={() => onReagisci(m, r.emoji)}
                title={r.chi.join(', ')}
                aria-pressed={r.mia}
                className={`num flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
                  r.mia
                    ? 'border-nvg/50 bg-surface [background-image:linear-gradient(rgb(var(--c-nvg)/0.15),rgb(var(--c-nvg)/0.15))]'
                    : 'border-line bg-surface2'
                }`}
              >
                <span className="text-sm leading-none">{r.emoji}</span>
                {r.chi.length}
              </button>
            ))}
          </div>
        )}
      </div>
      {!m.mio && inoltro}
      {/* copre la riga: mentre si sceglie, link, foto e pulsanti non rispondono */}
      {scelta !== null && (
        <button
          type="button"
          disabled={!siInoltra(m)}
          aria-pressed={scelta}
          aria-label={`Scegli il messaggio${m.autore && !m.mio ? ` di ${m.autore.nome}` : ''}`}
          className="absolute inset-0 rounded-lg"
          onClick={() => onLunga?.(m)}
        />
      )}
    </div>
  );
});

export const siInoltra = (m: MessaggioVisto) => !m.eliminato && m.tipo !== 'SONDAGGIO' && m.tipo !== 'SISTEMA';

/** Come in WhatsApp, il pulsante sta accanto a quello che si gira agli altri: non a ogni «ok». */
const colPulsante = (m: MessaggioVisto) =>
  siInoltra(m) && (m.tipo !== 'TESTO' || /https?:\/\//i.test(m.testo ?? ''));

/** Quanto è larga una foto: al massimo 280, e mai più alta di 340. */
function misura(l: number | null, a: number | null) {
  const rapporto = (l ?? 4) / (a ?? 3);
  return Math.round(Math.min(280, 340 * rapporto));
}

function DocumentoInChat({ url, nome, peso }: { url: string; nome: string; peso: number }) {
  const dentro = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nvg text-nvgink">
        <Icona nome={url.startsWith('/vedi') ? 'certificato' : 'scarica'} size={18} />
      </span>
      <span className="min-w-0">
        <span className="block break-words text-sm font-medium">{nome}</span>
        <span className="num block text-xs text-muted">{mega(peso)}</span>
      </span>
    </>
  );
  const classi = 'flex max-w-64 items-center gap-2.5 py-0.5';
  return url.startsWith('/vedi') ? (
    <Link href={url} className={classi}>
      {dentro}
    </Link>
  ) : (
    <a href={url} download className={classi}>
      {dentro}
    </a>
  );
}
