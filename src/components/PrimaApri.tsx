'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Icona } from './Icona';

/**
 * Prima si apre il documento, poi si firma: finché non lo si apre c'è un
 * pulsante solo, «Leggi e firma»; gli altri modi compaiono dopo. Spenti ma in
 * vista sembravano un blocco. Il documento aperto si
 * ricorda in questo browser, così tornando sulla pagina non si riapre per forza.
 * Il documento si legge dentro l'app (`href` è la pagina che lo mostra, con
 * «Firma» in fondo): aperto a parte, sul telefono tornare indietro chiudeva l'app.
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
  const leggi = (
    <Link
      href={href}
      onClick={apri}
      className={
        aperto
          ? 'inline-flex items-center gap-1.5 text-sm text-nvg underline underline-offset-2'
          : 'btn-primary btn-sm'
      }
    >
      <Icona nome="apri" size={14} /> {aperto ? 'Rileggi il documento' : 'Leggi e firma'}
    </Link>
  );
  return (
    <div className="mt-3 space-y-3">
      {aperto && leggi}
      <div className="flex flex-wrap justify-end gap-2">
        {prima}
        {aperto ? children : leggi}
      </div>
    </div>
  );
}
