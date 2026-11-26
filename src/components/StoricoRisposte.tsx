import type { ReactNode } from 'react';
import { fmtDateTime } from '@/lib/format';

const COSA: Record<string, { testo: string; colore: string }> = {
  PRESENTE: { testo: 'ci sono', colore: 'bg-nvg' },
  FORSE: { testo: 'forse', colore: 'bg-warn' },
  ASSENTE: { testo: 'non ci sono', colore: 'bg-danger' },
  TOLTO: { testo: 'tolto dall’attività', colore: 'bg-muted' },
};

/**
 * «Ha risposto il …», che si apre sullo storico delle risposte: ogni
 * cambiamento (ci sono, forse, non ci sono, la nota, tolto) col suo quando, dal
 * più recente. Lo storico lo scrive il database (StoricoRisposta).
 *
 * Con una risposta sola non c'è niente da aprire: resta la riga di sempre.
 * Aperto, si prende tutta la larghezza della riga.
 */
export function StoricoRisposte({
  voci,
  riassunto,
}: {
  voci: { cosa: string; note: string | null; quando: Date }[];
  /** La riga di sempre («ha risposto il …»); vuota ad appello fatto. */
  riassunto: ReactNode;
}) {
  if (voci.length <= 1) {
    return <span className="mr-auto text-[11px] text-muted">{riassunto}</span>;
  }
  return (
    <details className="group mr-auto text-[11px] text-muted open:basis-full">
      <summary className="cursor-pointer list-none hover:text-ink [&::-webkit-details-marker]:hidden">
        {riassunto ?? 'risposte'}
        <span className="ml-1.5 inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-px">
          <span className="num">{voci.length}</span> risposte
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
              {i === voci.length - 1 && <span>· prima risposta</span>}
            </li>
          );
        })}
      </ol>
    </details>
  );
}
