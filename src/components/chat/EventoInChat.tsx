'use client';

import Link from 'next/link';
import type { EventoVisto } from '@/lib/chat-tipi';
import { Icona, type NomeIcona } from '../Icona';

const RISPOSTE: { stato: 'PRESENTE' | 'FORSE' | 'ASSENTE'; nome: string; icona: NomeIcona; acceso: string }[] = [
  { stato: 'PRESENTE', nome: 'Ci sono', icona: 'presente', acceso: 'border-nvg bg-nvg/20 text-nvg' },
  { stato: 'FORSE', nome: 'Forse', icona: 'forse', acceso: 'border-warn bg-warn/20 text-warn' },
  { stato: 'ASSENTE', nome: 'Non ci sono', icona: 'assente', acceso: 'border-danger bg-danger/20 text-danger' },
];

/** Un'attività mandata in chat: cos'è, quando, e la risposta con un tocco. */
export function EventoInChat({
  e,
  onRispondi,
}: {
  e: EventoVisto | null;
  onRispondi: (stato: string) => void;
}) {
  if (!e) return <p className="italic text-muted">Un’attività che non puoi vedere, o tolta.</p>;
  return (
    <div className="w-60 max-w-full py-0.5">
      <Link href={`/calendario/${e.id}`} className="flex items-start gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nvg text-nvgink">
          <Icona nome="calendario" size={19} />
        </span>
        <span className="min-w-0">
          <span className="block break-words font-semibold">{e.titolo}</span>
          <span className="num block text-xs text-muted">{e.quando}</span>
          {e.dove && <span className="block truncate text-xs text-muted">{e.dove}</span>}
        </span>
      </Link>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
        <span className="num text-xs text-muted">
          {e.annullato
            ? 'Annullata'
            : `${e.presenti === 1 ? '1 presente' : `${e.presenti} presenti`}${e.forse ? ` · ${e.forse} forse` : ''}`}
        </span>
        {e.aperto && (
          <span className="flex gap-1.5">
            {RISPOSTE.map((r) => (
              <button
                key={r.stato}
                type="button"
                aria-label={r.nome}
                title={r.nome}
                aria-pressed={e.mio === r.stato}
                // toccato di nuovo si toglie, come sulla card del calendario
                onClick={() => onRispondi(e.mio === r.stato ? 'NESSUNA' : r.stato)}
                className={`flex h-9 w-9 items-center justify-center rounded-md border ${
                  e.mio === r.stato ? r.acceso : 'border-line bg-surface text-muted hover:text-ink'
                }`}
              >
                <Icona nome={r.icona} size={18} />
              </button>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
