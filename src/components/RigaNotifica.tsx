'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icona, type NomeIcona } from './Icona';
import { segnaLette } from './SegnaNotifiche';

/**
 * Una notifica: tutta la riga, da bordo a bordo della card, porta dove si
 * guarda. Sotto, se ce ne sono, le cose che si fanno senza passare di lì.
 */
export function RigaNotifica({
  id,
  url,
  icona,
  titolo,
  testo,
  quando,
  daFare = false,
  azioni,
  passata = false,
}: {
  id: string;
  url: string;
  icona: NomeIcona;
  titolo: string;
  testo: string;
  quando: string;
  daFare?: boolean;
  azioni?: ReactNode;
  passata?: boolean;
}) {
  return (
    <li className="relative px-[var(--pad)] py-3 transition-colors hover:bg-surface2/60">
      <div className="flex items-start gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            passata ? 'bg-surface2 text-muted' : 'bg-nvg/10 text-nvg'
          }`}
        >
          <Icona nome={icona} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            {/* il link si stende su tutta la riga; le azioni gli stanno sopra */}
            <Link
              href={url}
              onClick={() => {
                if (!passata && !daFare) void segnaLette([id]);
              }}
              className={`min-w-0 break-words text-sm font-medium after:absolute after:inset-0 ${
                passata ? 'text-muted' : ''
              }`}
            >
              {titolo}
            </Link>
            <span className="num shrink-0 text-[11px] text-muted">{quando}</span>
          </div>
          <p className="mt-0.5 break-words text-xs text-muted">{testo}</p>
          {azioni && (
            <div className="relative z-10 -mb-1.5 -ml-2 mt-1 flex w-fit flex-wrap gap-x-2">{azioni}</div>
          )}
        </div>
      </div>
    </li>
  );
}
