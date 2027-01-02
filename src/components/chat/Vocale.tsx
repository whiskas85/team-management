'use client';

import { useEffect, useRef, useState } from 'react';
import { Icona } from '../Icona';
import { minuti } from './pezzi';

/** Uno alla volta: facendone partire uno si ferma quello di prima. */
let suona: HTMLAudioElement | null = null;
const VELOCITA = [1, 1.5, 2];

export function Vocale({ url, durata }: { url: string; durata: number | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [va, setVa] = useState(false);
  const [a, setA] = useState(0);
  const [vel, setVel] = useState(1);
  const [errore, setErrore] = useState(false);
  // la durata la dice chi ha registrato: i file di Chrome non la portano scritta
  const [lunga, setLunga] = useState(durata ?? 0);

  useEffect(() => {
    const x = audio.current;
    return () => x?.pause();
  }, []);

  const tocca = () => {
    const x = audio.current;
    if (!x) return;
    if (!x.paused) return x.pause();
    if (suona && suona !== x) suona.pause();
    suona = x;
    x.playbackRate = vel;
    x.play().catch(() => setErrore(true));
  };

  return (
    <div className="flex w-60 max-w-full items-center gap-2.5">
      <audio
        ref={audio}
        src={url}
        preload="none"
        onPlay={() => setVa(true)}
        onPause={() => setVa(false)}
        onEnded={() => setA(0)}
        onTimeUpdate={(e) => setA(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (!durata && Number.isFinite(d)) setLunga(d);
        }}
        onError={() => setErrore(true)}
      />
      <button
        type="button"
        onClick={tocca}
        aria-label={va ? 'Ferma' : 'Ascolta'}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nvg text-nvgink"
      >
        <Icona nome={va ? 'pausa' : 'play'} size={18} />
      </button>
      <div className="min-w-0 flex-1">
        {errore ? (
          <a href={`${url}?scarica=1`} className="text-xs text-nvg underline">
            Qui non si sente: scaricalo
          </a>
        ) : (
          <input
            type="range"
            aria-label="Punto del vocale"
            min={0}
            max={lunga || 1}
            step={0.1}
            value={Math.min(a, lunga || 1)}
            onChange={(e) => {
              const t = Number(e.target.value);
              setA(t);
              if (audio.current) audio.current.currentTime = t;
            }}
            className="h-1 w-full accent-[rgb(var(--c-nvg))]"
          />
        )}
        <p className="num mt-1 text-[11px] text-muted">{minuti(a > 0 ? a : lunga)}</p>
      </div>
      {(va || a > 0) && (
        <button
          type="button"
          className="num shrink-0 rounded-full border border-line px-1.5 text-[11px] text-muted hover:text-ink"
          aria-label="Velocità"
          onClick={() => {
            const v = VELOCITA[(VELOCITA.indexOf(vel) + 1) % VELOCITA.length];
            setVel(v);
            if (audio.current) audio.current.playbackRate = v;
          }}
        >
          {String(vel).replace('.', ',')}×
        </button>
      )}
    </div>
  );
}
