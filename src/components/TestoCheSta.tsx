'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Un testo su una riga che rimpicciolisce il carattere finché ci sta.
 *
 * Per il nome della squadra nella barra in alto: grande quando c'è spazio, più
 * piccolo su un telefono stretto o con un nome lungo, invece di finire sotto
 * il nick. Sotto il minimo non scende: lì si accorcia coi puntini.
 */
export function TestoCheSta({
  children,
  max,
  min,
  className = '',
}: {
  children: ReactNode;
  /** La misura del carattere quando c'è spazio, in pixel. */
  max: number;
  /** Sotto questa non si scende: lì si accorcia coi puntini. */
  min: number;
  className?: string;
}) {
  const testo = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = testo.current;
    if (!el) return;
    const adatta = () => {
      // si riparte dal grande a ogni misura: se lo schermo si allarga, il
      // nome torna grande
      let dim = max;
      el.style.fontSize = `${dim}px`;
      while (dim > min && el.scrollWidth > el.clientWidth + 0.5) {
        dim -= 0.5;
        el.style.fontSize = `${dim}px`;
      }
    };
    adatta();
    // la riga cambia larghezza col telefono girato, e il carattere giusto
    // arriva un attimo dopo: si rimisura in tutti e due i casi
    const osserva = new ResizeObserver(adatta);
    if (el.parentElement?.parentElement) osserva.observe(el.parentElement.parentElement);
    document.fonts?.ready.then(adatta).catch(() => {});
    return () => osserva.disconnect();
  }, [max, min, children]);

  return (
    <span
      ref={testo}
      style={{ fontSize: max }}
      className={`block w-full overflow-hidden text-ellipsis whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}
