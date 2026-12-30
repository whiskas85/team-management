'use client';

import { useEffect, useState } from 'react';

/**
 * Sveglia React quando una risposta del server è arrivata.
 *
 * Con Next 15 e React 19 capita, a caso, che l'esito di un'azione arrivi, la
 * pagina dietro si aggiorni, e il modulo resti su «Attendere…»: la fine
 * dell'attesa è pronta ma React non la disegna finché non succede altro (per
 * questo chiudendo la finestra si trovava tutto già fatto). Basta un
 * aggiornamento qualunque a farlo ripartire: qui se ne fa uno minuscolo dopo
 * ogni risposta. Vale per moduli, pulsanti e cambi di pagina, tutti insieme.
 *
 * I ritocchi sono più d'uno perché la risposta si legge a pezzi: quello che
 * serve può essere pronto un attimo dopo che la rete ha finito.
 */
const DOPO = [60, 300, 1000, 2500];

export function Sveglia() {
  const [, tocca] = useState(0);

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    let attese: ReturnType<typeof setTimeout>[] = [];
    const guarda = new PerformanceObserver((elenco) => {
      const nostra = elenco
        .getEntries()
        .some((e) => (e as PerformanceResourceTiming).initiatorType === 'fetch');
      if (!nostra) return;
      attese.forEach(clearTimeout);
      attese = DOPO.map((ms) => setTimeout(() => tocca((n) => n + 1), ms));
    });
    guarda.observe({ type: 'resource' });
    return () => {
      guarda.disconnect();
      attese.forEach(clearTimeout);
    };
  }, []);

  return null;
}
