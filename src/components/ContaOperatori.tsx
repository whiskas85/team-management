'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import type { StatoForm } from '@/lib/form';
import { mostraToast } from './Toast';

/**
 * Quanti operatori porta una squadra ospite: − il numero +.
 *
 * Il numero è grande e si legge da lontano, non è una casella: toccandolo
 * diventa modificabile, e si salva uscendo dal campo o con Invio. Niente
 * pulsante «Segna»: − e + salvano subito, e se se ne premono diversi di fila
 * si salva una volta sola, quando ci si ferma. Sotto, una spunta quando è
 * salvato.
 *
 * Lo usano chi gestisce gli ospiti (segnaOperatoriOspite, con l'id) e il
 * referente dal suo link (rispondiInvito, col token): l'azione e i campi
 * nascosti arrivano da fuori. `grande` è la versione da pagina, al centro.
 */
export function ContaOperatori({
  nome,
  iniziale,
  azione,
  valori,
  grande = false,
}: {
  nome: string;
  iniziale: number | null;
  azione: (stato: StatoForm, fd: FormData) => Promise<StatoForm>;
  valori: Record<string, string>;
  grande?: boolean;
}) {
  const [valore, setValore] = useState(iniziale === null ? '' : String(iniziale));
  const [salvato, setSalvato] = useState(iniziale === null ? '' : String(iniziale));
  const [inCorso, avvia] = useTransition();
  const [fatto, setFatto] = useState(false);
  const [scrive, setScrive] = useState(false);
  const [errore, setErrore] = useState('');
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
      for (const [k, x] of Object.entries(valori)) fd.set(k, x);
      fd.set('operatori', v);
      const esito = await azione({}, fd);
      if (esito.errore) {
        mostraToast(esito.errore, 'errore');
        setErrore(esito.errore);
        setValore(salvato);
        return;
      }
      setErrore('');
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

  const tasto = `flex items-center justify-center rounded-full border border-line text-muted transition-colors hover:border-nvg hover:text-nvg disabled:opacity-40 ${
    grande ? 'h-14 w-14 text-2xl' : 'h-8 w-8 text-base'
  }`;

  const conta = (
    <span className={`inline-flex items-center ${grande ? 'gap-5' : 'gap-2'}`}>
      <button
        type="button"
        onClick={() => passo(-1)}
        disabled={valore === '' || Number(valore) <= 0}
        aria-label={`Un operatore in meno per ${nome}`}
        className={tasto}
      >
        −
      </button>
      <span
        className={`flex flex-col items-center leading-none ${grande ? 'min-w-[6rem]' : 'min-w-[3.5rem]'}`}
      >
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
            className={`num rounded-md border border-nvg bg-surface2 text-center font-semibold text-ink outline-none ${grande ? 'h-16 w-28 text-5xl' : 'h-9 w-16 text-2xl'} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setScrive(true)}
            aria-label={`Operatori di ${nome}: ${valore || 'nessuna risposta'}, tocca per scriverlo`}
            title="Tocca per scriverlo"
            className={`num rounded-md px-2 font-semibold text-ink hover:bg-surface2 ${
              grande ? 'h-16 min-w-[4rem] text-6xl' : 'h-9 min-w-[2.5rem] text-3xl'
            }`}
          >
            {valore === '' ? <span className="text-muted">—</span> : valore}
          </button>
        )}
        {/* sotto il numero: cosa conta, o lo stato del salvataggio */}
        <span
          className={`h-3 uppercase tracking-[0.08em] text-muted ${
            grande ? 'mt-2 text-[11px]' : 'mt-1 text-[10px]'
          }`}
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

  if (!grande) return conta;
  return (
    <div className="flex flex-col items-center">
      {conta}
      {errore && (
        <p role="alert" className="mt-3 text-center text-sm text-danger">
          {errore}
        </p>
      )}
    </div>
  );
}
