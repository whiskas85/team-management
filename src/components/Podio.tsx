/**
 * La classifica delle presenze: il podio dei primi tre e, sotto, i cinque
 * dopo. A pari presenze si è a pari posto (1, 1, 3…). Solo chi ha almeno una
 * presenza: un podio di zeri non premia nessuno.
 */
export type VoceClassifica = { etichetta: string; sotto?: string | null; valore: number };

export function Podio({ dati, unita = 'presenze' }: { dati: VoceClassifica[]; unita?: string }) {
  const ordinati = dati.filter((d) => d.valore > 0).sort((a, b) => b.valore - a.valore);
  // il posto: a pari valore, pari posto
  const conPosto = ordinati.map((d, i) => ({
    ...d,
    posto: ordinati.findIndex((x) => x.valore === d.valore) + 1,
  }));
  const podio = conPosto.slice(0, 3);
  const altri = conPosto.slice(3, 8);
  // in mezzo il primo, a sinistra il secondo, a destra il terzo
  const disposizione = [podio[1], podio[0], podio[2]];
  // l'altezza del gradino e il colore della medaglia vanno col posto: a pari
  // merito si è alla stessa altezza, con la stessa medaglia
  const altezza: Record<number, string> = { 1: 'h-28', 2: 'h-20', 3: 'h-14' };
  const medaglia: Record<number, string> = { 1: '#e8b931', 2: '#c0c7cf', 3: '#c98a4b' };

  return (
    <div>
      <div className="grid grid-cols-3 items-end gap-2">
        {disposizione.map((d, i) =>
          d ? (
            <div key={d.etichetta} className="flex min-w-0 flex-col items-center text-center">
              <p className="w-full break-words text-sm font-semibold leading-tight">{d.etichetta}</p>
              {d.sotto && <p className="w-full truncate text-[11px] text-muted">{d.sotto}</p>}
              <p className="num mt-1 text-xs text-muted">
                <span className="text-base font-semibold text-ink">{d.valore}</span> {unita}
              </p>
              <div
                className={`mt-2 flex w-full items-start justify-center rounded-t-md border border-b-0 border-line bg-surface2 pt-2 ${altezza[d.posto] ?? 'h-14'}`}
              >
                <span
                  className="num flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-[#1a1a1a]"
                  style={{ background: medaglia[d.posto] ?? medaglia[3] }}
                  aria-label={`${d.posto}° posto`}
                >
                  {d.posto}
                </span>
              </div>
            </div>
          ) : (
            <div key={i} />
          ),
        )}
      </div>
      {altri.length > 0 && (
        <ol className="mt-3 divide-y divide-line border-t border-line">
          {altri.map((d) => (
            <li key={d.etichetta} className="flex items-center gap-3 py-2 text-sm">
              <span className="num w-6 shrink-0 text-right text-muted">{d.posto}.</span>
              <span className="min-w-0 flex-1 truncate">
                {d.etichetta}
                {d.sotto && <span className="text-muted"> · {d.sotto}</span>}
              </span>
              <span className="num shrink-0">
                <span className="font-semibold">{d.valore}</span>{' '}
                <span className="text-[11px] text-muted">{unita}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
