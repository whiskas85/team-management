'use client';

import type { ReactNode } from 'react';
import { Foglio } from '../Foglio';
import { Icona } from '../Icona';
import { ChiudeIlPannello, SoloChiudi } from '../Modale';

/**
 * Una finestra aperta da altro che un pulsante (un messaggio toccato, una voce
 * di un elenco): la stessa di `BottoneModale`, montata da chi la apre.
 */
export function Finestra({
  titolo,
  onChiuso,
  azioni,
  senzaTitolo = false,
  children,
}: {
  titolo: string;
  /** In cima c'è già un banner: resta solo la × sopra. Il titolo lo legge la voce. */
  senzaTitolo?: boolean;
  onChiuso: () => void;
  /** Cestino e matita, in alto a destra sulla riga del titolo. */
  azioni?: (chiudi: () => void) => ReactNode;
  children: (chiudi: () => void) => ReactNode;
}) {
  return (
    <Foglio
      onChiuso={onChiuso}
      etichetta={titolo}
      foglio="sm:max-w-md"
      contenuto="p-5"
      aFilo={senzaTitolo}
      testata={(chiudi) => senzaTitolo ? <SoloChiudi chiudi={chiudi} /> : (
        <div className="flex items-center gap-2 px-5 pb-2 pt-3 sm:pt-4">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{titolo}</h2>
          {azioni?.(chiudi)}
          <button
            type="button"
            onClick={chiudi}
            className="-mr-1.5 shrink-0 rounded-md p-1.5 text-muted hover:text-ink"
            aria-label="Chiudi"
          >
            <Icona nome="chiudi" size={16} />
          </button>
        </div>
      )}
    >
      {(chiudi) => <ChiudeIlPannello chiudi={chiudi}>{children(chiudi)}</ChiudeIlPannello>}
    </Foglio>
  );
}
