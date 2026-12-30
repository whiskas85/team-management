'use client';

import { useEffect, type ReactNode } from 'react';
import { Icona, type NomeIcona } from './Icona';
import { mostraToast } from './Toast';
import { ContestoAttesa, useAzione, useInAttesa } from './usaAzione';
import type { StatoForm } from '@/lib/form';

type Azione = (prev: StatoForm, fd: FormData) => Promise<StatoForm>;

/**
 * Pulsante che esegue una server action portandosi dietro i propri valori.
 *
 * I valori viaggiano in campi nascosti e non come `name`/`value` del bottone:
 * con `useActionState` il submitter non finisce nel FormData, quindi un gruppo
 * di bottoni nello stesso form perderebbe la scelta fatta.
 */
export function AzioneBottone({
  azione,
  valori,
  children,
  icona,
  className = 'btn-ghost',
  conferma,
  disabilitato = false,
  attesa,
}: {
  azione: Azione;
  valori: Record<string, string>;
  children: ReactNode;
  icona?: NomeIcona;
  className?: string;
  /** Se valorizzato, chiede conferma prima di procedere. */
  conferma?: string;
  disabilitato?: boolean;
  attesa?: string;
}) {
  const { stato, action, onSubmit, attende, tarda } = useAzione(azione, {});

  // L'esito non si scrive dentro la riga: il testo la allargherebbe, e per far
  // posto si accorcerebbe il nome della persona. Va nella pila di avvisi in
  // basso a destra, che ha lo spazio per essere letta e non deforma niente.
  useEffect(() => {
    if (stato.errore) mostraToast(stato.errore, 'errore');
    else if (stato.ok) mostraToast(stato.ok, 'ok');
  }, [stato]);

  useEffect(() => {
    if (tarda)
      mostraToast(
        'La risposta non arriva. Ricarica e controlla: potrebbe essere già fatto.',
        'warn',
      );
  }, [tarda]);

  return (
    <form action={action} onSubmit={onSubmit} className="contents">
      {Object.entries(valori).map(([nome, valore]) => (
        <input key={nome} type="hidden" name={nome} value={valore} />
      ))}
      <ContestoAttesa.Provider value={attende}>
        <Bottone
          className={className}
          conferma={conferma}
          disabilitato={disabilitato}
          attesa={attesa}
          icona={icona}
        >
          {children}
        </Bottone>
      </ContestoAttesa.Provider>
    </form>
  );
}

function Bottone({
  className,
  conferma,
  disabilitato,
  attesa,
  icona,
  children,
}: {
  className: string;
  conferma?: string;
  disabilitato: boolean;
  attesa?: string;
  icona?: NomeIcona;
  children: ReactNode;
}) {
  const pending = useInAttesa();

  return (
    <button
      type="submit"
      disabled={disabilitato || pending}
      className={className}
      onClick={(e) => {
        if (conferma && !window.confirm(conferma)) e.preventDefault();
      }}
    >
      {icona && <Icona nome={icona} size={15} />}
      {pending && attesa ? attesa : children}
    </button>
  );
}
