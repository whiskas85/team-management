'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icona, type NomeIcona } from './Icona';
import { Foglio } from './Foglio';

/**
 * Permette a un form annidato di chiudere la finestra che lo contiene: senza,
 * dopo il salvataggio la modale resterebbe aperta sopra i dati già aggiornati.
 */
const ContestoModale = createContext<{ chiudi: () => void } | null>(null);

export const useModale = () => useContext(ContestoModale);

/**
 * Un pannello che si apre in linea (non una finestra) ma si comporta come
 * una: il modulo dentro, salvato, chiude questo pannello e non la finestra
 * che magari lo contiene (gli allegati nella modifica di un'attività).
 */
export function ChiudeIlPannello({
  chiudi,
  children,
}: {
  chiudi: () => void;
  children: ReactNode;
}) {
  return <ContestoModale.Provider value={{ chiudi }}>{children}</ContestoModale.Provider>;
}

/** La × da sola, sopra un banner che arriva in cima alla finestra. */
export function SoloChiudi({ chiudi }: { chiudi: () => void }) {
  return (
    <button
      type="button"
      onClick={chiudi}
      className="m-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"
      aria-label="Chiudi"
    >
      <Icona nome="chiudi" size={16} />
    </button>
  );
}

/**
 * Pulsante che apre una finestra: il testo dice cosa succede ("Crea operatore"),
 * non è un semplice "+". Su telefono la finestra occupa tutta la larghezza.
 */
export function BottoneModale({
  etichetta,
  icona,
  titolo,
  children,
  className = 'btn-primary',
  larga = false,
  compatto = false,
  soloIcona = false,
  faccia,
  apriCon,
  senzaTitolo = false,
}: {
  etichetta: string;
  icona?: NomeIcona;
  titolo?: string;
  children: ReactNode | ((chiudi: () => void) => ReactNode);
  className?: string;
  /** «molto»: per chi scrive con l'anteprima accanto (le email HTML). */
  larga?: boolean | 'molto';
  /**
   * Sul telefono solo l'icona, la scritta dal tablet in su.
   *
   * Per i pulsanti che stanno accanto a un titolo in una riga che resta in
   * cima: su uno schermo stretto «Scrivi» e «Configura» per intero mangerebbero
   * il titolo, e il titolo è la cosa che quella riga esiste per mostrare.
   */
  compatto?: boolean;
  /**
   * Solo l'icona, sempre: per le righe strette dove accanto ci sono già
   * altre icone (la matita vicino al cestino). Il nome resta per chi passa
   * sopra col mouse e per chi legge lo schermo con la voce.
   */
  soloIcona?: boolean;
  /**
   * Quello che si vede sul pulsante, quando non basta una scritta: i conteggi
   * delle risposte nella card di un'attività. L'etichetta resta per la voce.
   */
  faccia?: ReactNode;
  /**
   * Si apre da sola arrivando con `?apri=` uguale a questo: «Carica
   * certificato» da una notifica porta dritto al modulo.
   */
  apriCon?: string;
  /** In cima c'è un banner: niente riga del titolo, solo la × sopra. */
  senzaTitolo?: boolean;
}) {
  const [aperto, setAperto] = useState(false);
  const pulsante = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!apriCon) return;
    const qui = new URL(window.location.href);
    // lo stesso pulsante può esserci due volte, nella card e nella tabella:
    // vale quello che si vede
    if (qui.searchParams.get('apri') !== apriCon || !pulsante.current?.offsetParent) return;
    // una volta sola: ricaricando non si riapre
    qui.searchParams.delete('apri');
    window.history.replaceState(null, '', qui);
    setAperto(true);
  }, [apriCon]);
  // «Modifica» non si scrive mai: è la matita, da sola (regola del progetto).
  // Il nome resta per chi passa sopra col mouse e per chi legge con la voce
  const matita = !faccia && /^Modifica\b/.test(etichetta);
  const solo = soloIcona || matita;
  const simbolo = matita ? 'modifica' : icona;
  return (
    <>
      <button
        ref={pulsante}
        type="button"
        onClick={() => setAperto(true)}
        className={className}
        {...(compatto || solo || faccia ? { 'aria-label': etichetta, title: etichetta } : {})}
      >
        {faccia ?? (simbolo && <Icona nome={simbolo} size={15} />)}
        {faccia || solo ? null : compatto ? (
          <span className="hidden sm:inline">{etichetta}</span>
        ) : (
          etichetta
        )}
      </button>

      {/* Sale dal fondo e ci riscende, si tira giù col dito, e scorre solo
          sotto il titolo: lo stesso foglio del menu (components/Foglio). */}
      {aperto && (
        <Foglio
          onChiuso={() => setAperto(false)}
          etichetta={titolo ?? etichetta}
          foglio={larga === 'molto' ? 'sm:max-w-6xl' : larga ? 'sm:max-w-3xl' : 'sm:max-w-xl'}
          contenuto="p-5"
          aFilo={senzaTitolo}
          testata={(chiudi) => senzaTitolo ? <SoloChiudi chiudi={chiudi} /> : (
            <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-4">
              <h2 className="min-w-0 truncate text-base font-semibold">{titolo ?? etichetta}</h2>
              <button
                type="button"
                onClick={chiudi}
                className="shrink-0 -mr-1.5 rounded-md p-1.5 text-muted hover:text-ink"
                aria-label="Chiudi"
              >
                <Icona nome="chiudi" size={16} />
              </button>
            </div>
          )}
        >
          {(chiudi) => (
            <ContestoModale.Provider value={{ chiudi }}>
              <div className="min-w-0 max-w-full">
                {typeof children === 'function' ? children(chiudi) : children}
              </div>
            </ContestoModale.Provider>
          )}
        </Foglio>
      )}
    </>
  );
}
