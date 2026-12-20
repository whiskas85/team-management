import { Icona, type NomeIcona } from './Icona';

/**
 * I premi della squadra: riconoscimenti per ridere, non classifiche serie.
 * Ognuno ha il suo vincitore (o i suoi, a pari merito) e il numero che glielo
 * ha fatto vincere. Nessuno sopra lo zero: il premio resta da assegnare.
 */
export type Premio = {
  chiave: string;
  titolo: string;
  /** Per cosa lo si vince, in una riga. */
  perche: string;
  icona: NomeIcona;
  tono: 'ok' | 'warn' | 'danger' | 'info';
  /** L'unità al singolare e al plurale: «1 cambio», «5 cambi». */
  unita: [string, string];
  dati: { etichetta: string; valore: number }[];
};

/** Sopra il premio ci stanno al massimo tanti nomi a pari merito. */
const NOMI = 3;

const COLORE: Record<Premio['tono'], string> = {
  ok: 'text-nvg border-nvg/40 bg-nvg/10',
  warn: 'text-warn border-warn/40 bg-warn/10',
  danger: 'text-danger border-danger/40 bg-danger/10',
  info: 'text-info border-info/40 bg-info/10',
};

export function Premi({ premi }: { premi: Premio[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {premi.map((p) => {
        const max = Math.max(0, ...p.dati.map((d) => d.valore));
        const vincitori = max > 0 ? p.dati.filter((d) => d.valore === max) : [];
        return (
          <div key={p.chiave} className="card flex flex-col">
            <div className="flex items-start gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${COLORE[p.tono]}`}
              >
                <Icona nome={p.icona} size={18} />
              </span>
              <div className="min-w-0">
                <p className="font-medium leading-tight">{p.titolo}</p>
                <p className="mt-0.5 text-xs text-muted">{p.perche}</p>
              </div>
            </div>
            <div className="mt-3 flex-1 border-t border-line pt-3">
              {vincitori.length === 0 ? (
                <p className="text-sm text-muted">Ancora da assegnare</p>
              ) : (
                <>
                  <p className="break-words text-base font-semibold leading-tight">
                    {vincitori
                      .slice(0, NOMI)
                      .map((v) => v.etichetta)
                      .join(', ')}
                    {vincitori.length > NOMI && (
                      <span className="text-sm font-normal text-muted">
                        {' '}
                        e altri {vincitori.length - NOMI}
                      </span>
                    )}
                  </p>
                  <p className="num mt-1 text-xs text-muted">
                    <span className="font-semibold text-ink">{max}</span>{' '}
                    {max === 1 ? p.unita[0] : p.unita[1]}
                    {vincitori.length > 1 && ' a testa'}
                  </p>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
