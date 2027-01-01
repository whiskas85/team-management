'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Icona, type NomeIcona } from './Icona';

/**
 * Le schede del profilo, a pillole sotto alla testata. Quelle chiuse restano
 * nella pagina, nascoste: un modulo scritto a metà non si perde passando a
 * un'altra. La scheda sta nell'indirizzo (#dati): ricaricando si resta lì.
 */
const Contesto = createContext<{ attiva: string; scegli: (k: string) => void } | null>(null);
const BARRA = 'schede-profilo';

export function SchedeProfilo({
  iniziale,
  chiavi,
  children,
}: {
  iniziale: string;
  chiavi: string[];
  children: ReactNode;
}) {
  const [attiva, setAttiva] = useState(iniziale);
  const note = chiavi.join();

  useEffect(() => {
    const leggi = () => {
      const k = window.location.hash.slice(1);
      if (note.split(',').includes(k)) setAttiva(k);
    };
    leggi();
    window.addEventListener('hashchange', leggi);
    return () => window.removeEventListener('hashchange', leggi);
  }, [note]);

  const scegli = (k: string) => {
    setAttiva(k);
    // senza lo stato di Next: così anche lui impara l'indirizzo nuovo. Passandogli
    // il suo, dopo un salvataggio rimetteva quello senza la scheda
    window.history.replaceState(null, '', `#${k}`);
  };
  return <Contesto.Provider value={{ attiva, scegli }}>{children}</Contesto.Provider>;
}

export function BarraProfilo({ schede }: { schede: { chiave: string; titolo: string }[] }) {
  const c = useContext(Contesto);
  const attiva = c?.attiva;
  // sul telefono non ci stanno tutte: quella aperta si porta in vista
  useEffect(() => {
    const barra = document.getElementById(BARRA);
    const b = barra?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (barra && b) barra.scrollLeft = b.offsetLeft - (barra.clientWidth - b.offsetWidth) / 2;
  }, [attiva]);
  return (
    <div
      id={BARRA}
      role="tablist"
      aria-label="Sezioni del profilo"
      className="relative mb-5 flex scroll-mt-24 gap-1 overflow-x-auto border-b border-line pb-3 [scrollbar-width:none] md:justify-center"
    >
      {schede.map((s) => (
        <button
          key={s.chiave}
          type="button"
          role="tab"
          aria-selected={c?.attiva === s.chiave}
          onClick={() => c?.scegli(s.chiave)}
          className={`shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-sm sm:px-4 ${
            c?.attiva === s.chiave
              ? 'bg-nvg/15 font-medium text-nvg'
              : 'text-muted hover:bg-surface2 hover:text-ink'
          }`}
        >
          {s.titolo}
        </button>
      ))}
    </div>
  );
}

export function SchedaProfilo({ chiave, children }: { chiave: string; children: ReactNode }) {
  const c = useContext(Contesto);
  return (
    <div role="tabpanel" hidden={c?.attiva !== chiave}>
      {children}
    </div>
  );
}

/** Un pulsante che porta a una scheda: «Mostra tutto», la matita in copertina. */
export function VaiAScheda({
  chiave,
  children,
  icona,
  etichetta,
  className = 'text-sm text-nvg hover:underline',
}: {
  chiave: string;
  children?: ReactNode;
  icona?: NomeIcona;
  /** Il nome, quando c'è solo l'icona. */
  etichetta?: string;
  className?: string;
}) {
  const c = useContext(Contesto);
  return (
    <button
      type="button"
      onClick={() => {
        c?.scegli(chiave);
        document.getElementById(BARRA)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }}
      className={className}
      aria-label={etichetta}
      title={etichetta}
    >
      {icona && <Icona nome={icona} size={18} />}
      {children}
    </button>
  );
}
