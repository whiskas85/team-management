'use client';

import { useState, type ReactNode } from 'react';
import { ChiudeIlPannello } from './Modale';
import { Icona, type NomeIcona } from './Icona';

/**
 * Gestire una lista restando nella pagina: i moduli si aprono sotto la riga
 * o sotto l'elenco, non in una finestra sopra. Serve dove si è già dentro una
 * finestra (la scheda Allegati della modifica di un'attività), e una seconda
 * finestra sopra la prima nasconde proprio quello che si sta sistemando.
 *
 * Salvato il modulo, il pannello si richiude da solo (ChiudeIlPannello).
 */

function Pannello({ chiudi, children }: { chiudi: () => void; children: ReactNode }) {
  return (
    <div className="relative mb-2 mt-1 rounded-lg border border-line bg-surface2 p-4">
      <button
        type="button"
        onClick={chiudi}
        aria-label="Chiudi"
        title="Chiudi"
        className="absolute right-2 top-2 rounded p-1 text-muted hover:text-ink"
      >
        <Icona nome="chiudi" size={15} />
      </button>
      <ChiudeIlPannello chiudi={chiudi}>{children}</ChiudeIlPannello>
    </div>
  );
}

/** Una riga con la matita: toccandola il modulo si apre sotto la riga stessa. */
export function RigaConPannello({
  principale,
  dopo,
  pannello,
  etichetta,
}: {
  /** Quello che sta prima della matita: titolo, peso, scarica. */
  principale: ReactNode;
  /** Quello che sta dopo: il cestino. */
  dopo?: ReactNode;
  pannello: ReactNode;
  /** Per chi legge con la voce: «Modifica Book di missione». */
  etichetta: string;
}) {
  const [aperto, setAperto] = useState(false);
  return (
    <div className="border-b border-line last:border-b-0">
      <div className="flex min-w-0 items-center gap-2 py-1.5 text-sm">
        {principale}
        <button
          type="button"
          onClick={() => setAperto((a) => !a)}
          aria-expanded={aperto}
          aria-label={etichetta}
          title={etichetta}
          className={`shrink-0 rounded p-1 transition-colors hover:bg-surface2 hover:text-nvg ${aperto ? 'text-nvg' : 'text-muted'}`}
        >
          <Icona nome="modifica" size={15} />
        </button>
        {dopo}
      </div>
      {aperto && <Pannello chiudi={() => setAperto(false)}>{pannello}</Pannello>}
    </div>
  );
}

/**
 * Un titolo con, a destra, due o più pulsanti che aprono uno alla volta il
 * loro modulo subito sotto il titolo; sotto ancora, il contenuto (l'elenco).
 * I pulsanti stanno sulla riga del titolo, dove si cercano.
 */
export function ScelteInLinea({
  intestazione,
  scelte,
  children,
}: {
  intestazione: ReactNode;
  scelte: { chiave: string; etichetta: string; icona: NomeIcona; contenuto: ReactNode }[];
  children?: ReactNode;
}) {
  const [aperta, setAperta] = useState<string | null>(null);
  const scelta = scelte.find((s) => s.chiave === aperta);
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-x-3">
        {intestazione}
        <span className="ml-auto flex shrink-0 gap-1.5">
          {scelte.map((s) => (
            <button
              key={s.chiave}
              type="button"
              onClick={() => setAperta(aperta === s.chiave ? null : s.chiave)}
              aria-expanded={aperta === s.chiave}
              aria-label={s.etichetta}
              title={s.etichetta}
              className={aperta === s.chiave ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
            >
              <Icona nome={s.icona} size={15} />
              {/* sul telefono solo l'icona: la riga del titolo non va a capo */}
              <span className="hidden sm:inline">{s.etichetta}</span>
            </button>
          ))}
        </span>
      </div>
      {scelta && (
        <Pannello key={scelta.chiave} chiudi={() => setAperta(null)}>
          {scelta.contenuto}
        </Pannello>
      )}
      {children}
    </div>
  );
}
