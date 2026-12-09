'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSchedeCondivise } from './SchedeCondivise';

/**
 * Un modulo lungo, diviso in schede: cosa e quando, dove, responsabili,
 * partecipanti, pagamenti. Si compila la scheda che serve e si salta il resto.
 *
 * Le schede chiuse restano nel modulo, solo nascoste: salvando partono tutti i
 * campi, anche quelli che non si sono guardati. E se il browser ferma il
 * salvataggio per un campo obbligatorio rimasto vuoto in una scheda chiusa, la
 * scheda si apre da sola: altrimenti il pulsante sembrerebbe non fare niente.
 */
export function SchedeModulo({
  schede,
  esterne = [],
}: {
  schede: { chiave: string; titolo: string; contenuto: ReactNode }[];
  /**
   * Schede il cui contenuto sta fuori dal modulo (gli allegati: ognuno ha il
   * suo modulo). Qui c'è solo il titolo nella barra; il contenuto lo mostra
   * `SoloInScheda` (components/SchedeCondivise).
   */
  esterne?: { chiave: string; titolo: string }[];
}) {
  const [attiva, impostaAttiva] = useState(schede[0]?.chiave);
  const condivise = useSchedeCondivise();
  const setAttiva = (k: string) => {
    impostaAttiva(k);
    condivise?.scegli(k);
  };
  const pannelli = useRef<Record<string, HTMLDivElement | null>>({});

  // Le schede che non ci stanno si raggiungono: col dito trascinando, col mouse
  // con la rotellina o con le frecce ai lati. Senza, sul computer le ultime
  // («Eliminazione») restavano tagliate e non c'era modo di arrivarci
  const barra = useRef<HTMLDivElement>(null);
  const [lati, setLati] = useState({ sx: false, dx: false });
  const misura = useCallback(() => {
    const b = barra.current;
    if (!b) return;
    setLati({ sx: b.scrollLeft > 2, dx: b.scrollLeft + b.clientWidth < b.scrollWidth - 2 });
  }, []);
  useEffect(() => {
    const b = barra.current;
    if (!b) return;
    misura();
    const osserva = new ResizeObserver(misura);
    osserva.observe(b);
    // la rotellina verticale sposta le schede di lato, solo se c'è da spostare
    const ruota = (e: WheelEvent) => {
      if (b.scrollWidth <= b.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      b.scrollLeft += e.deltaY;
    };
    b.addEventListener('wheel', ruota, { passive: false });
    return () => {
      osserva.disconnect();
      b.removeEventListener('wheel', ruota);
    };
  }, [misura]);
  // la scheda scelta sempre in vista, anche se era in fondo alla fila
  useEffect(() => {
    barra.current
      ?.querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [attiva]);
  const sposta = (verso: number) =>
    barra.current?.scrollBy({ left: verso * barra.current.clientWidth * 0.6, behavior: 'smooth' });
  const freccia = 'absolute bottom-0 top-5 z-20 flex w-9 items-center text-xl text-muted hover:text-ink';

  return (
    <div
      onInvalidCapture={(e) => {
        const campo = e.target as HTMLElement;
        const dove = schede.find((s) => pannelli.current[s.chiave]?.contains(campo));
        if (dove && dove.chiave !== attiva) setAttiva(dove.chiave);
      }}
    >
      {/* Ferma in cima mentre il modulo scorre sotto: la barra di
          scorrimento è una sola, quella della finestra (-top-5: il margine
          interno della finestra, così si attacca al bordo). */}
      <div className="sticky -top-5 z-10 -mx-1 -mt-5 mb-4 bg-surface pt-5">
        {lati.sx && (
          <button
            type="button"
            aria-label="Schede precedenti"
            onClick={() => sposta(-1)}
            className={`${freccia} left-0 justify-start bg-gradient-to-r from-surface via-surface to-transparent pl-0.5`}
          >
            ‹
          </button>
        )}
        {lati.dx && (
          <button
            type="button"
            aria-label="Schede successive"
            onClick={() => sposta(1)}
            className={`${freccia} right-0 justify-end bg-gradient-to-l from-surface via-surface to-transparent pr-0.5`}
          >
            ›
          </button>
        )}
        <div
          ref={barra}
          role="tablist"
          onScroll={misura}
          // solo di lato: mentre si scorrono le schede la pagina non va su e
          // giù, e il foglio che le contiene non si chiude
          className="flex touch-pan-x gap-1 overflow-x-auto overscroll-x-contain border-b border-line px-1 [scrollbar-width:none]"
        >
          {[...schede, ...(condivise ? esterne : [])].map((s) => (
            <button
              key={s.chiave}
              type="button"
              role="tab"
              aria-selected={s.chiave === attiva}
              onClick={() => setAttiva(s.chiave)}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
                s.chiave === attiva
                  ? 'border-nvg font-medium text-nvg'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {s.titolo}
            </button>
          ))}
        </div>
      </div>
      {/* Niente scorrimento qui dentro: scorre la finestra, una barra sola.
          Due barre una dentro l'altra non vanno mai bene. */}
      <div>
        {schede.map((s) => (
          <div
            key={s.chiave}
            role="tabpanel"
            ref={(el) => {
              pannelli.current[s.chiave] = el;
            }}
            hidden={s.chiave !== attiva}
            className="space-y-4"
          >
            {s.contenuto}
          </div>
        ))}
      </div>
    </div>
  );
}
