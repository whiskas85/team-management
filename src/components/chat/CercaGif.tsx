'use client';

import { useEffect, useRef, useState } from 'react';
import type { GifTrovata } from '@/lib/chat-tipi';
import { chiedi, messaggioErrore } from './vivo';

/** Le GIF: si scrive cosa si cerca, si tocca, parte. */
export function CercaGif({ onScegli }: { onScegli: (g: GifTrovata) => void }) {
  const [cerca, setCerca] = useState('');
  const [gif, setGif] = useState<GifTrovata[]>([]);
  const [altre, setAltre] = useState(false);
  const [da, setDa] = useState(0);
  const [stato, setStato] = useState<'cerco' | 'ok' | string>('cerco');
  const giro = useRef(0);

  useEffect(() => {
    const mio = ++giro.current;
    setStato('cerco');
    const t = setTimeout(
      () => {
        chiedi<{ gif: GifTrovata[]; altre: boolean }>(
          `/api/chat/gif?q=${encodeURIComponent(cerca.trim())}&da=${da}`,
        )
          .then((d) => {
            if (mio !== giro.current) return;
            setGif((prima) => {
              const note = new Set(da ? prima.map((g) => g.id) : []);
              return [...(da ? prima : []), ...d.gif.filter((g) => !note.has(g.id))];
            });
            setAltre(d.altre);
            setStato('ok');
          })
          .catch((e) => mio === giro.current && setStato(messaggioErrore(e)));
      },
      cerca && !da ? 350 : 0,
    );
    return () => clearTimeout(t);
  }, [cerca, da]);

  // due colonne, ognuna riempita dove è più corta
  const colonne: GifTrovata[][] = [[], []];
  const alte = [0, 0];
  for (const g of gif) {
    const c = alte[0] <= alte[1] ? 0 : 1;
    colonne[c].push(g);
    alte[c] += g.altezza / g.larghezza;
  }

  return (
    <div className="min-h-[70dvh]">
      <div className="sticky top-0 z-10 bg-surface pb-2">
        <input
          className="input"
          type="search"
          placeholder="Cerca una GIF"
          aria-label="Cerca una GIF"
          value={cerca}
          onChange={(e) => {
            setDa(0);
            setCerca(e.target.value);
          }}
        />
        <p className="mt-1 text-right text-[10px] uppercase tracking-wide text-muted">Powered by GIPHY</p>
      </div>
      {stato !== 'ok' && stato !== 'cerco' && (
        <p role="alert" className="py-3 text-sm text-danger">
          {stato}
        </p>
      )}
      {stato === 'ok' && gif.length === 0 && (
        <p className="py-3 text-sm text-muted">Niente con queste parole.</p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        {colonne.map((c, i) => (
          <div key={i} className="space-y-1.5">
            {c.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => onScegli(g)}
                aria-label="Manda questa GIF"
                className="block w-full overflow-hidden rounded-md bg-surface2"
                style={{ aspectRatio: `${g.larghezza} / ${g.altezza}` }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={g.anteprima}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        ))}
      </div>
      {altre && gif.length > 0 && (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={stato === 'cerco'}
            onClick={() => setDa(da + 24)}
          >
            Altre GIF
          </button>
        </div>
      )}
    </div>
  );
}
