'use client';

import type { ReactNode } from 'react';
import { useModale } from './Modale';

/**
 * Il piede di un modulo in una finestra: «Annulla» e il pulsante che salva, in
 * basso a destra, sempre in vista.
 *
 * Il modulo scorre dentro la finestra; il piede no: sta attaccato al fondo
 * (sticky, come la barra delle schede in cima), così «Salva» non va cercato in
 * fondo a una scheda lunga, e c'è anche quando la scheda aperta è corta. Una
 * barra di scorrimento sola, quella della finestra.
 *
 * I margini negativi pareggiano il margine interno della finestra (p-5 in
 * Modale): la fascia va da bordo a bordo e tocca il fondo. Fuori da una
 * finestra restano solo i pulsanti, a destra.
 */
export function PiedeFinestra({ children }: { children?: ReactNode }) {
  const modale = useModale();
  if (!modale) return <div className="flex justify-end gap-2">{children}</div>;
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
      <button type="button" onClick={modale.chiudi} className="btn-ghost">
        Annulla
      </button>
      {children}
    </div>
  );
}
