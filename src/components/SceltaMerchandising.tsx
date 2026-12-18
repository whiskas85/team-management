'use client';

import { useState } from 'react';
import { fmtEuro } from '@/lib/format';
import { Icona } from './Icona';

export type ArticoloScelta = {
  id: string;
  articolo: string;
  titolo: string;
  prezzo: number;
  descrizione?: string | null;
};

/**
 * Il merchandising proposto da un'iscrizione: si spunta quello che si vuole e
 * quanti pezzi. Ogni scelta arriva al server come `merch_<voce>` = quanti.
 * Niente di obbligatorio: lasciato tutto vuoto, non si ordina niente.
 */
export function SceltaMerchandising({ articoli }: { articoli: ArticoloScelta[] }) {
  const [quanti, setQuanti] = useState<Record<string, number>>({});
  const totale = articoli.reduce((t, a) => t + a.prezzo * (quanti[a.id] ?? 0), 0);
  const cambia = (id: string, q: number) =>
    setQuanti((x) => ({ ...x, [id]: Math.max(0, Math.min(10, q)) }));
  return (
    <div>
      <ul className="space-y-1.5">
        {articoli.map((a) => {
          const q = quanti[a.id] ?? 0;
          return (
            <li
              key={a.id}
              className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm ${
                q > 0 ? 'border-nvg/50 bg-nvg/5' : 'border-line'
              }`}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={q > 0}
                  onChange={(e) => cambia(a.id, e.target.checked ? 1 : 0)}
                />
                <span className="min-w-0">
                  <span className="block break-words">
                    {a.articolo} · {a.titolo}
                  </span>
                  {a.descrizione && (
                    <span className="block truncate text-[11px] text-muted">{a.descrizione}</span>
                  )}
                </span>
              </label>
              <span className="num shrink-0 text-muted">{fmtEuro(a.prezzo)}</span>
              {q > 0 && (
                <span className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    className="btn-ghost btn-sm px-2"
                    aria-label="Uno in meno"
                    onClick={() => cambia(a.id, q - 1)}
                  >
                    −
                  </button>
                  <span className="num w-6 text-center font-semibold">{q}</span>
                  <button
                    type="button"
                    className="btn-ghost btn-sm px-2"
                    aria-label="Uno in più"
                    onClick={() => cambia(a.id, q + 1)}
                  >
                    +
                  </button>
                </span>
              )}
              {q > 0 && <input type="hidden" name={`merch_${a.id}`} value={q} />}
            </li>
          );
        })}
      </ul>
      {totale > 0 && (
        <p className="mt-2 flex items-center justify-end gap-1.5 text-sm">
          <Icona nome="carrello" size={14} /> Merchandising:{' '}
          <span className="num font-semibold">{fmtEuro(totale)}</span>
          <span className="text-[11px] text-muted">· una quota a parte, fra i pagamenti</span>
        </p>
      )}
    </div>
  );
}
