'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icona, type NomeIcona } from './Icona';
import { useModale } from './Modale';
import { Credenziali } from './Credenziali';
import { mostraBenvenuto } from './Benvenuto';
import { ChiaveMcp } from './ChiaveMcp';
import { ChiaveSito } from './ChiaveSito';
import { mostraToast } from './Toast';
import { ContestoAttesa, useAzione } from './usaAzione';
import type { StatoForm } from '@/lib/form';

type Azione = (prev: StatoForm, fd: FormData) => Promise<StatoForm>;

/**
 * Form collegato a una server action, con esito mostrato in linea.
 * Evita di duplicare la gestione di errore/conferma in ogni pagina.
 */
export function FormAzione({
  azione,
  children,
  className = 'space-y-4',
  restaAperto = false,
  indirizzo,
  toast = false,
}: {
  azione: Azione;
  children: ReactNode;
  className?: string;
  /** Nelle finestre dove si fanno più inserimenti di fila. */
  restaAperto?: boolean;
  /** Indirizzo del gestionale, da mettere nel messaggio delle credenziali. */
  indirizzo?: string;
  /**
   * L'esito anche in un avviso a comparsa: per i moduli lunghi, dove il
   * pulsante sta in fondo e il riquadro dell'esito in cima, fuori vista.
   */
  toast?: boolean;
}) {
  // Il benvenuto a una persona appena creata si consegna al contenitore del
  // guscio **qui**, appena arriva la risposta: il modulo che l'ha chiesto può
  // sparire un istante dopo insieme alla sua riga, e il messaggio con lui.
  const modulo = useRef<HTMLFormElement>(null);
  const inviato = useRef<FormData | null>(null);
  const { stato, finito, action, onSubmit, attende, tarda } = useAzione(async (prev: StatoForm, fd: FormData) => {
    inviato.current = fd;
    const esito = await azione(prev, fd);
    if (esito.credenziali?.benvenuto) mostraBenvenuto({ ...esito.credenziali, indirizzo });
    return esito;
  }, {});
  const modale = useModale();

  useEffect(() => {
    if (toast && stato.ok) mostraToast(stato.ok, 'ok');
  }, [stato, toast]);

  // L'errore si scrive in cima al modulo, ma il pulsante premuto sta in fondo:
  // in una finestra lunga finiva fuori dallo schermo e sembrava che il
  // salvataggio non facesse niente. Lo si porta in vista.
  const riquadroErrore = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stato.errore) riquadroErrore.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [stato]);

  // React, dopo ogni invio, rimette il modulo com'era all'inizio: anche quando
  // torna un errore, e chi aveva scritto tutto si ritrovava i campi vuoti per
  // un numero di telefono sbagliato. Con un errore si rimette quello scritto.
  useEffect(() => {
    const form = modulo.current;
    const fd = inviato.current;
    if (!stato.errore || !form || !fd) return;
    const visti = new Map<string, number>();
    for (const el of Array.from(form.elements)) {
      const c = el as HTMLInputElement;
      if (!c.name || ['file', 'submit', 'button', 'reset'].includes(c.type)) continue;
      const valori = fd.getAll(c.name).map(String);
      if (c.type === 'checkbox' || c.type === 'radio') {
        c.checked = valori.includes(c.value);
      } else if (el instanceof HTMLSelectElement && el.multiple) {
        for (const o of Array.from(el.options)) o.selected = valori.includes(o.value);
      } else {
        // più campi con lo stesso nome (le righe): ognuno il suo, in ordine
        const i = visti.get(c.name) ?? 0;
        visti.set(c.name, i + 1);
        if (i < valori.length) c.value = valori[i];
      }
    }
  }, [stato, finito]);

  // salvato: la finestra si chiude da sola sui dati ormai aggiornati
  useEffect(() => {
    const inLinea = stato.credenziali && !stato.credenziali.benvenuto;
    if (stato.ok && modale && !restaAperto && !inLinea && !stato.chiave && !stato.chiaveSito) {
      modale.chiudi();
    }
  }, [stato.ok, stato.credenziali, stato.chiave, stato.chiaveSito, modale, restaAperto]);

  return (
    <form ref={modulo} action={action} onSubmit={onSubmit} className={className}>
      {stato.errore && (
        <div
          ref={riquadroErrore}
          role="alert"
          className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          {stato.errore}
        </div>
      )}
      {stato.ok && !toast && (
        <div className="rounded-md border border-nvg/40 bg-nvg/10 px-3 py-2 text-sm text-nvg">
          {stato.ok}
        </div>
      )}
      {/* password appena generata: si consegna copiandola, non ricopiandola */}
      {stato.credenziali && !stato.credenziali.benvenuto && (
        <Credenziali
          utente={stato.credenziali.utente}
          password={stato.credenziali.password}
          link={stato.credenziali.link}
          telefono={stato.credenziali.telefono}
          userId={stato.credenziali.userId}
          benvenuto={stato.credenziali.benvenuto}
          indirizzo={indirizzo}
        />
      )}
      {/* chiave per un assistente: stessa logica, si vede una volta sola */}
      {stato.chiave && (
        <ChiaveMcp nome={stato.chiave.nome} token={stato.chiave.token} indirizzo={indirizzo} />
      )}
      {stato.chiaveSito && (
        <ChiaveSito
          nome={stato.chiaveSito.nome}
          chiave={stato.chiaveSito.chiave}
          indirizzo={stato.chiaveSito.indirizzo}
        />
      )}
      {tarda && (
        <div
          role="status"
          className="rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn"
        >
          La risposta non arriva: forse è la rete. Se stai mandando un file, aspetta ancora.
          Altrimenti ricarica e controlla: potrebbe essere già salvato.
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-ghost btn-sm ml-auto mt-2 flex"
          >
            Ricarica
          </button>
        </div>
      )}
      <ContestoAttesa.Provider value={attende}>{children}</ContestoAttesa.Provider>
    </form>
  );
}

/** Blocco richiudibile: su telefono i form lunghi restano chiusi finché servono. */
export function Fisarmonica({
  titolo,
  children,
  apertoIniziale = false,
}: {
  titolo: string;
  children: ReactNode;
  apertoIniziale?: boolean;
}) {
  const [aperto, setAperto] = useState(apertoIniziale);
  return (
    <div className="mb-6 rounded-lg border border-line bg-surface">
      <button
        type="button"
        onClick={() => setAperto((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left"
      >
        <span className="num text-[11px] uppercase tracking-[0.2em] text-nvg">{titolo}</span>
        <span className="text-lg leading-none text-muted">{aperto ? '−' : '+'}</span>
      </button>
      {aperto && <div className="border-t border-line p-4">{children}</div>}
    </div>
  );
}

/** Bottone che chiede conferma prima di inviare (eliminazioni, revoche…). */
export function Conferma({
  messaggio,
  children,
  className = 'btn-danger btn-sm',
  icona,
}: {
  messaggio: string;
  children: ReactNode;
  className?: string;
  icona?: NomeIcona;
}) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(messaggio)) e.preventDefault();
      }}
    >
      {icona && <Icona nome={icona} size={15} />}
      {children}
    </button>
  );
}
