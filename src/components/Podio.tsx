/**
 * La classifica delle presenze: il podio con oro, argento e bronzo e, sotto,
 * i cinque dopo. Ogni gradino è un numero di presenze: chi è a pari merito sta
 * sullo stesso gradino, con la stessa medaglia, e il gradino dopo è la medaglia
 * seguente, così il podio ha sempre oro, argento e bronzo. Solo chi ha almeno
 * una presenza: un podio di zeri non premia nessuno.
 */
export type VoceClassifica = { etichetta: string; sotto?: string | null; valore: number };

/** Sopra un gradino ci stanno al massimo tanti nomi; gli altri si contano. */
const NOMI_PER_GRADINO = 3;

export function Podio({ dati, unita = 'presenze' }: { dati: VoceClassifica[]; unita?: string }) {
  const ordinati = dati.filter((d) => d.valore > 0).sort((a, b) => b.valore - a.valore);
  const valori = [...new Set(ordinati.map((d) => d.valore))];
  const gradini = valori.slice(0, 3).map((valore, i) => ({
    posto: i + 1,
    valore,
    persone: ordinati.filter((d) => d.valore === valore),
  }));
  // sotto il podio i cinque che vengono dopo, col loro posto
  const altri = ordinati
    .filter((d) => d.valore < (valori[2] ?? 0))
    .slice(0, 5)
    .map((d) => ({ ...d, posto: valori.indexOf(d.valore) + 1 }));
  // in mezzo l'oro, a sinistra l'argento, a destra il bronzo
  const disposizione = [gradini[1], gradini[0], gradini[2]];
  const altezza: Record<number, string> = { 1: 'h-28', 2: 'h-20', 3: 'h-14' };

  return (
    <div>
      <div className="grid grid-cols-3 items-end gap-2">
        {disposizione.map((g, i) =>
          g ? (
            <div key={g.posto} className="flex min-w-0 flex-col items-center text-center">
              <ul className="w-full space-y-1">
                {g.persone.slice(0, NOMI_PER_GRADINO).map((d) => (
                  <li key={d.etichetta}>
                    <p className="w-full break-words text-sm font-semibold leading-tight">
                      {d.etichetta}
                    </p>
                    {d.sotto && <p className="w-full truncate text-[11px] text-muted">{d.sotto}</p>}
                  </li>
                ))}
              </ul>
              {g.persone.length > NOMI_PER_GRADINO && (
                <p className="mt-1 text-[11px] text-muted">
                  e altri {g.persone.length - NOMI_PER_GRADINO}
                </p>
              )}
              <p className="num mt-1 text-xs text-muted">
                <span className="text-base font-semibold text-ink">{g.valore}</span>{' '}
                {g.valore === 1 && unita === 'presenze' ? 'presenza' : unita}
              </p>
              <div
                className={`mt-2 flex w-full items-start justify-center rounded-t-md border border-b-0 border-line bg-surface2 pt-2 ${altezza[g.posto]}`}
              >
                <Medaglia posto={g.posto} />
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
                <span className="text-[11px] text-muted">
                  {d.valore === 1 && unita === 'presenze' ? 'presenza' : unita}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Oro, argento, bronzo: il colore del metallo e quello, più scuro, del bordo. */
const METALLI: Record<number, { fondo: string; bordo: string; nome: string }> = {
  1: { fondo: '#f2c94c', bordo: '#b8860b', nome: 'oro' },
  2: { fondo: '#d5dbe1', bordo: '#8a949e', nome: 'argento' },
  3: { fondo: '#d9955a', bordo: '#8b5a2b', nome: 'bronzo' },
};

/** Una medaglia col nastro: il numero del posto inciso nel disco. */
function Medaglia({ posto }: { posto: number }) {
  const m = METALLI[posto] ?? METALLI[3];
  const lato = 40;
  return (
    <svg
      width={lato}
      height={lato * 1.3}
      viewBox="0 0 40 52"
      role="img"
      aria-label={`Medaglia di ${m.nome}, ${posto}° posto`}
      className="shrink-0 drop-shadow"
    >
      <path d="M9 0h9l6 16h-9z" fill="#c0392b" />
      <path d="M31 0h-9l-6 16h9z" fill="#2c6fbb" />
      <circle cx="20" cy="33" r="16" fill={m.bordo} />
      <circle cx="20" cy="33" r="13" fill={m.fondo} />
      <circle
        cx="20"
        cy="33"
        r="13"
        fill="none"
        stroke="#fff"
        strokeOpacity=".35"
        strokeWidth="1"
      />
      <text
        x="20"
        y="38.5"
        textAnchor="middle"
        fontSize="15"
        fontWeight="700"
        fill="#2a2a2a"
        fontFamily="inherit"
      >
        {posto}
      </text>
    </svg>
  );
}
