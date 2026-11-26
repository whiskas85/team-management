import type { ReactNode } from 'react';
import { fmtDateTime } from '@/lib/format';

const COSA: Record<string, { testo: string; colore: string }> = {
  PRESENTE: { testo: 'ci sono', colore: 'bg-nvg' },
  FORSE: { testo: 'forse', colore: 'bg-warn' },
  ASSENTE: { testo: 'non ci sono', colore: 'bg-danger' },
  TOLTO: { testo: 'tolto dall’attività', colore: 'bg-muted' },
};

// da quando il database tiene lo storico (migrazione 20270113_storico_risposte)
const INIZIO_STORICO = new Date('2026-11-26T00:00:00+01:00');

/**
 * «Ha risposto il …», che si apre sullo storico delle risposte: ogni
 * cambiamento (ci sono, forse, non ci sono, la nota, tolto) col suo quando, dal
 * più recente. Lo storico lo scrive il database (StoricoRisposta).
 *
 * Si apre sempre, anche con una risposta sola: chi guarda vuole sapere se è
 * l'unica o se prima aveva detto altro, e saperlo vale quanto il contrario.
 * Chiuso di partenza; aperto, si prende tutta la larghezza della riga.
 *
 * Lo storico parte dal 3.73.0 (26 novembre 2026): delle risposte di prima
 * resta solo l'ultima, e lo si dice in fondo.
 */
export function StoricoRisposte({
  voci,
  riassunto,
}: {
  voci: { cosa: string; note: string | null; quando: Date }[];
  /** La riga di sempre («ha risposto il …»); vuota ad appello fatto. */
  riassunto: ReactNode;
}) {
  if (voci.length === 0) {
    return <span className="mr-auto text-[11px] text-muted">{riassunto}</span>;
  }
  return (
    <details className="group mr-auto text-[11px] text-muted open:basis-full">
      <summary className="cursor-pointer list-none hover:text-ink [&::-webkit-details-marker]:hidden">
        {riassunto ?? 'risposte'}
        <span className="ml-1.5 inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-px">
          <span className="num">{voci.length}</span> {voci.length === 1 ? 'risposta' : 'risposte'}
          <span className="transition-transform group-open:rotate-180">▾</span>
        </span>
      </summary>
      <ol className="mt-2 space-y-1.5 border-l border-line pl-3">
        {voci.map((v, i) => {
          const c = COSA[v.cosa] ?? { testo: v.cosa, colore: 'bg-muted' };
          const prima = voci[i + 1];
          const notaCambiata = v.note && (!prima || prima.note !== v.note);
          return (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2">
              <span
                className={`relative -left-[16.5px] mr-[-12px] inline-block h-2 w-2 rounded-full ${c.colore}`}
              />
              <span className="num">{fmtDateTime(v.quando)}</span>
              <span className="text-ink">{c.testo}</span>
              {notaCambiata && <span className="italic">«{v.note}»</span>}
              {i === voci.length - 1 && v.quando >= INIZIO_STORICO && <span>· prima risposta</span>}
            </li>
          );
        })}
      </ol>
      {voci[voci.length - 1].quando < INIZIO_STORICO && (
        <p className="mt-2 pl-3 text-[10px]">
          I cambiamenti si registrano dal 26 novembre 2026: di prima resta solo l’ultima risposta.
        </p>
      )}
    </details>
  );
}
