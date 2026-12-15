'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Icona } from './Icona';

/**
 * Prima si apre il documento, poi si firma: i modi di firmare restano spenti
 * finché non si tocca il link del PDF, e sopra lo dice. Il documento aperto si
 * ricorda in questo browser, così tornando sulla pagina non si riapre per forza.
 */
export function PrimaApri({
  href,
  chiave,
  prima,
  children,
}: {
  href: string;
  /** Il passo: identifica il documento aperto. */
  chiave: string;
  /** Quello che resta sempre attivo (es. «Non lo firmo»), prima dei modi di firmare. */
  prima?: ReactNode;
  children: ReactNode;
}) {
  const nome = `documento-aperto-${chiave}`;
  const [aperto, setAperto] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(nome)) setAperto(true);
    } catch {
      /* senza memoria del browser si riapre: va bene lo stesso */
    }
  }, [nome]);
  const apri = () => {
    setAperto(true);
    try {
      localStorage.setItem(nome, '1');
    } catch {
      /* idem */
    }
  };
  return (
    <div className="mt-3 space-y-3">
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={apri}
        className="inline-flex items-center gap-1.5 text-sm text-nvg underline underline-offset-2"
      >
        <Icona nome="apri" size={14} /> Apri il documento (PDF)
      </a>
      {!aperto && (
        <p className="text-xs text-warn">
          Prima di firmare apri il documento: tocca il link qui sopra e leggilo.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {prima}
        <div
          className={`flex flex-wrap justify-end gap-2 ${aperto ? '' : 'pointer-events-none opacity-40'}`}
          aria-disabled={!aperto}
          inert={!aperto}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
