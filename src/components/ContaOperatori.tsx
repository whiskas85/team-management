'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { segnaOperatoriOspite } from '@/actions/ospiti';
import { mostraToast } from './Toast';
import { Icona } from './Icona';

/**
 * Quanti operatori porta una squadra ospite: − il numero +.
 *
 * Niente pulsante «Segna»: si salva da solo. I pulsanti salvano subito, e se
 * se ne premono diversi di fila si salva una volta sola, quando ci si ferma; il
 * numero scritto a mano si salva appena si smette di scrivere (o con Invio).
 * Accanto, una spunta quando è salvato.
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

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={() => passo(-1)}
        disabled={valore === '' || Number(valore) <= 0}
        aria-label={`Un operatore in meno per ${nome}`}
        className="btn-ghost btn-sm h-8 w-8 justify-center px-0 text-base"
      >
        −
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={500}
        value={valore}
        placeholder="—"
        aria-label={`Operatori di ${nome}`}
        onChange={(e) => {
          setValore(e.target.value);
          fraPoco(e.target.value, 900);
        }}
        onBlur={() => salva(valore)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            salva(valore);
          }
        }}
        className="input num h-8 w-14 text-center text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => passo(1)}
        aria-label={`Un operatore in più per ${nome}`}
        className="btn-ghost btn-sm h-8 w-8 justify-center px-0 text-base"
      >
        +
      </button>
      {/* lo stato del salvataggio, nello spazio di un'icona: niente salti */}
      <span className="inline-flex w-5 justify-center text-nvg" aria-live="polite">
        {inCorso ? (
          <span className="text-[11px] text-muted">…</span>
        ) : fatto ? (
          <>
            <Icona nome="approva" size={14} />
            <span className="sr-only">Salvato</span>
          </>
        ) : null}
      </span>
    </span>
  );
}
