'use client';

import { useState } from 'react';
import { salvaCopertina, salvaFotoProfilo } from '@/actions/foto';
import { Icona } from './Icona';
import { RitagliaFoto } from './RitagliaFoto';
import { Foglio } from './Foglio';

/**
 * La macchina fotografica sulla foto e sulla copertina: si cambiano da dove si
 * vedono, non da una casella a parte in fondo alla pagina.
 */
export function CambiaFoto({
  cosa,
  attuale,
  className = '',
}: {
  cosa: 'foto' | 'copertina';
  /** L'indirizzo dell'immagine di adesso, se c'è. */
  attuale: string | null;
  className?: string;
}) {
  const [aperto, setAperto] = useState(false);
  const titolo = cosa === 'foto' ? 'Foto del profilo' : 'Copertina';
  const nome = `${attuale ? 'Cambia' : 'Aggiungi'} ${cosa === 'foto' ? 'la foto del profilo' : 'la copertina'}`;

  return (
    <>
      <button
        type="button"
        onClick={() => setAperto(true)}
        className={`flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-nvg hover:text-nvg ${className}`}
        aria-label={nome}
        title={nome}
      >
        <Icona nome="fotocamera" size={19} />
      </button>

      {aperto && (
        <Foglio
          onChiuso={() => setAperto(false)}
          etichetta={titolo}
          foglio="sm:max-w-xl"
          contenuto="p-5"
          testata={(chiudi) => (
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-4">
              <h2 className="text-base font-semibold">{titolo}</h2>
              <button
                type="button"
                onClick={chiudi}
                className="-mr-1.5 rounded-md p-1.5 text-muted hover:text-ink"
                aria-label="Chiudi"
              >
                <Icona nome="chiudi" size={16} />
              </button>
            </div>
          )}
        >
          {(chiudi) => (
            <RitagliaFoto
              fotoAttuale={attuale}
              cosa={cosa}
              forma={cosa === 'foto' ? 'tonda' : 'larga'}
              azione={cosa === 'foto' ? salvaFotoProfilo : salvaCopertina}
              onFatto={chiudi}
            />
          )}
        </Foglio>
      )}
    </>
  );
}
