'use client';

import Link from 'next/link';
import { Icona, type NomeIcona } from './Icona';
import { segnaLette } from './SegnaNotifiche';

/**
 * Una notifica: tutta la riga porta dove serve. Quelle da fare hanno anche il
 * pulsante, che dice cosa c'è da fare; le altre, aperte, sono lette.
 */
export function RigaNotifica({
  id,
  url,
  icona,
  titolo,
  testo,
  quando,
  azione,
  passata = false,
}: {
  id: string;
  url: string;
  icona: NomeIcona;
  titolo: string;
  testo: string;
  quando: string;
  azione?: string;
  passata?: boolean;
}) {
  return (
    <li>
      <Link
        href={url}
        onClick={() => {
          if (!passata && !azione) void segnaLette([id]);
        }}
        className="flex items-start gap-3 py-3 hover:bg-surface2/50"
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            passata ? 'bg-surface2 text-muted' : 'bg-nvg/10 text-nvg'
          }`}
        >
          <Icona nome={icona} size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span
              className={`min-w-0 break-words text-sm font-medium ${passata ? 'text-muted' : ''}`}
            >
              {titolo}
            </span>
            <span className="num shrink-0 text-[11px] text-muted">{quando}</span>
          </span>
          <span className="mt-0.5 block break-words text-xs text-muted">{testo}</span>
          {azione && (
            <span className="mt-2 flex justify-end">
              <span className="btn-primary btn-sm">{azione}</span>
            </span>
          )}
        </span>
        {!azione && (
          <span aria-hidden className="self-center text-lg leading-none text-muted">
            ›
          </span>
        )}
      </Link>
    </li>
  );
}
