'use client';

import {
  createContext,
  useActionState,
  useCallback,
  useContext,
  useEffect,
  useState,
  type FormEvent,
} from 'react';
import { useFormStatus } from 'react-dom';
import type { StatoForm } from '@/lib/form';

/** Il modulo aspetta la risposta? Nullo fuori da un modulo che lo dice. */
export const ContestoAttesa = createContext<boolean | null>(null);

/** Come `useFormStatus().pending`, ma finisce appena arriva l'esito. */
export function useInAttesa() {
  const { pending } = useFormStatus();
  return useContext(ContestoAttesa) ?? pending;
}

/** Oltre questo tempo si dice che qualcosa non va, invece di girare a vuoto. */
const TROPPO = 20_000;

/**
 * `useActionState`, con l'esito mostrato appena arriva.
 *
 * Da solo aspetta che sia arrivata anche la pagina ridisegnata, tutta: col
 * telefono in movimento la rete si ferma a metà, e il modulo resta su
 * «Attendere…» per una cosa già fatta. Qui l'esito si scrive a parte, subito.
 */
export function useAzione(
  azione: (prev: StatoForm, fd: FormData) => Promise<StatoForm>,
  iniziale: StatoForm,
) {
  const [arrivato, setArrivato] = useState<StatoForm | null>(null);
  const [attende, setAttende] = useState(false);
  const [tarda, setTarda] = useState(false);

  const [stato, action] = useActionState(async (prev: StatoForm, fd: FormData) => {
    try {
      const esito = await azione(prev, fd);
      // dopo l'await non si è più nella transizione: si disegna subito
      setArrivato(esito);
      return esito;
    } finally {
      setAttende(false);
    }
  }, iniziale);

  useEffect(() => {
    setTarda(false);
    if (!attende) return;
    const t = setTimeout(() => setTarda(true), TROPPO);
    return () => clearTimeout(t);
  }, [attende]);

  const onSubmit = useCallback((e: FormEvent<HTMLFormElement>) => {
    // un modulo dentro una finestra aperta da questo modulo: non è il nostro
    if (e.target === e.currentTarget && !e.defaultPrevented) setAttende(true);
  }, []);

  // `finito` cambia quando React chiude l'invio, e lì azzera i campi del modulo:
  // può succedere dopo che l'esito si è già visto
  return { stato: arrivato ?? stato, finito: stato, action, onSubmit, attende, tarda };
}
