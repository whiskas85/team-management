'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { segnaOperatoriOspite } from '@/actions/ospiti';
import { mostraToast } from './Toast';

/**
 * Quanti operatori porta una squadra ospite: − il numero +.
 *
 * Il numero è grande e si legge da lontano, non è una casella: toccandolo
 * diventa modificabile, e si salva uscendo dal campo o con Invio. Niente
 * pulsante «Segna»: − e + salvano subito, e se se ne premono diversi di fila
 * si salva una volta sola, quando ci si ferma. Sotto, una spunta quando è
 * salvato.
 */
export function ContaOperatori({
  id,
  nome,
  iniziale,
}: {
  id: string;
  nome: string;
  iniziale: number | null;
}) {
  const [valore, setValore] = useState(iniziale === null ? '' : String(iniziale));
  const [salvato, setSalvato] = useState(iniziale === null ? '' : String(iniziale));
  const [inCorso, avvia] = useTransition();
  const [fatto, setFatto] = useState(false);
  const [scrive, setScrive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // il server può cambiarlo (il referente risponde dal suo link): ci si allinea
  useEffect(() => {
    const v = iniziale === null ? '' : String(iniziale);
    setSalvato(v);
    setValore((attuale) => (attuale === salvato ? v : attuale));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iniziale]);

  const salva = (v: string) => {
    clearTimeout(timer.current);
    if (v === '' || v === salvato) return;
    avvia(async () => {
      const fd = new FormData();
      fd.set('id', id);
      fd.set('operatori', v);
      const esito = await segnaOperatoriOspite({}, fd);
      if (esito.errore) {
        mostraToast(esito.errore, 'errore');
        setValore(salvato);
        return;
      }
      setSalvato(v);
      setFatto(true);
      setTimeout(() => setFatto(false), 1800);
    });
  };

  const fraPoco = (v: string, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => salva(v), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const passo = (d: number) => {
    const n = Math.min(500, Math.max(0, (Number(valore) || 0) + d));
    const v = String(n);
    setValore(v);
    fraPoco(v, 500);
  };

  const tasto =
    'flex h-8 w-8 items-center justify-center rounded-full border border-line text-base text-muted transition-colors hover:border-nvg hover:text-nvg disabled:opacity-40';

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => passo(-1)}
        disabled={valore === '' || Number(valore) <= 0}
        aria-label={`Un operatore in meno per ${nome}`}
        className={tasto}
      >
        −
      </button>
      <span className="flex min-w-[3.5rem] flex-col items-center leading-none">
        {scrive ? (
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={500}
            autoFocus
            value={valore}
            aria-label={`Operatori di ${nome}`}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setValore(e.target.value)}
            onBlur={() => {
              setScrive(false);
              salva(valore);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'Escape') {
                e.preventDefault();
                if (e.key === 'Escape') setValore(salvato);
                e.currentTarget.blur();
              }
            }}
            className="num h-9 w-16 rounded-md border border-nvg bg-surface2 text-center text-2xl font-semibold text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setScrive(true)}
            aria-label={`Operatori di ${nome}: ${valore || 'nessuna risposta'}, tocca per scriverlo`}
            title="Tocca per scriverlo"
            className="num h-9 min-w-[2.5rem] rounded-md px-1 text-3xl font-semibold text-ink hover:bg-surface2"
          >
            {valore === '' ? <span className="text-muted">—</span> : valore}
          </button>
        )}
        {/* sotto il numero: cosa conta, o lo stato del salvataggio */}
        <span
          className="mt-1 h-3 text-[10px] uppercase tracking-[0.08em] text-muted"
          aria-live="polite"
        >
          {inCorso ? 'salvo…' : fatto ? <span className="text-nvg">salvato ✓</span> : 'operatori'}
        </span>
      </span>
      <button
        type="button"
        onClick={() => passo(1)}
        aria-label={`Un operatore in più per ${nome}`}
        className={tasto}
      >
        +
      </button>
    </span>
  );
}
