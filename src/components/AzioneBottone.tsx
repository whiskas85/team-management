'use client';

import { startTransition, useActionState, useEffect, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { Icona, type NomeIcona } from './Icona';
import { mostraToast } from './Toast';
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
  nelModulo = false,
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
  /**
   * Il pulsante sta dentro un altro modulo (es. «Cancella» accanto a «Salva»):
   * un `<form>` dentro un `<form>` non è HTML valido e rompe l'idratazione.
   * Così diventa un semplice pulsante che manda solo i suoi `valori`, senza
   * inviare né azzerare il modulo che lo contiene.
   */
  nelModulo?: boolean;
}) {
  const [stato, action, inCorso] = useActionState(azione, {} as StatoForm);

  // L'esito non si scrive dentro la riga: il testo la allargherebbe, e per far
  // posto si accorcerebbe il nome della persona. Va nella pila di avvisi in
  // basso a destra, che ha lo spazio per essere letta e non deforma niente.
  useEffect(() => {
    if (stato.errore) mostraToast(stato.errore, 'errore');
    else if (stato.ok) mostraToast(stato.ok, 'ok');
  }, [stato]);

  if (nelModulo) {
    return (
      <button
        type="button"
        disabled={disabilitato || inCorso}
        className={className}
        onClick={() => {
          if (conferma && !window.confirm(conferma)) return;
          const dati = new FormData();
          for (const [nome, valore] of Object.entries(valori)) dati.set(nome, valore);
          startTransition(() => action(dati));
        }}
      >
        {icona && <Icona nome={icona} size={15} />}
        {inCorso && attesa ? attesa : children}
      </button>
    );
  }

  return (
    <form action={action} className="contents">
      {Object.entries(valori).map(([nome, valore]) => (
        <input key={nome} type="hidden" name={nome} value={valore} />
      ))}
      <Bottone
        className={className}
        conferma={conferma}
        disabilitato={disabilitato}
        attesa={attesa}
        icona={icona}
      >
        {children}
      </Bottone>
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
  const { pending } = useFormStatus();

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
