'use client';

import { useActionState } from 'react';
import { accessoDebug, type StatoForm } from '@/actions/auth';

export type Figura = { etichetta: string; email: string; descrizione: string };

/**
 * Scorciatoie di sviluppo: un pulsante per figura, entra senza digitare nulla.
 * Il pannello viene renderizzato solo se DEBUG_LOGIN=1 lato server.
 */
export function AccessoRapido({ figure, demo = false }: { figure: Figura[]; demo?: boolean }) {
  const [stato, azione] = useActionState(accessoDebug, {} as StatoForm);

  return (
    <div
      className={
        demo
          ? 'rounded-lg border border-nvg/40 bg-surface/80 p-5'
          : 'rounded-lg border border-dashed border-warn/40 bg-warn/5 p-4'
      }
    >
      {/* nel portale demo è la porta d'ingresso: si sceglie con chi entrare */}
      {demo ? (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-nvg">
            Prova il gestionale
          </p>
          <p className="mt-1 text-sm text-muted">
            Scegli con chi entrare: ognuno vede il gestionale con i suoi permessi. La squadra è
            inventata e si azzera ogni notte, prova pure tutto.
          </p>
        </>
      ) : (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-warn">
            Accesso rapido · solo sviluppo
          </p>
          <p className="mt-1 text-xs text-muted">
            Entra come una delle figure senza digitare le credenziali.
          </p>
        </>
      )}

      {stato.errore && <p className="mt-2 text-xs text-danger">{stato.errore}</p>}

      <form action={azione} className="mt-3 grid gap-2">
        {figure.map((f) => (
          <button
            key={f.email}
            type="submit"
            name="email"
            value={f.email}
            className="flex items-center justify-between rounded-md border border-line bg-surface2 px-3 py-2 text-left transition-colors hover:border-nvgdim"
          >
            <span>
              <span className="block text-sm font-medium text-ink">{f.etichetta}</span>
              <span className="block text-[11px] text-muted">{f.descrizione}</span>
            </span>
            <span className="text-xs text-nvg">entra →</span>
          </button>
        ))}
      </form>
    </div>
  );
}
