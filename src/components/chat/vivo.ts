'use client';

import { useEffect, useRef } from 'react';
import type { Novita } from '@/lib/chat-vivo';

/**
 * Il filo con il server: uno solo per scheda, qualunque cosa lo ascolti.
 *
 * A schermo spento si stacca (così chi è «collegato» lo è davvero, e le
 * notifiche arrivano) e tornando si riattacca. Quello che è successo nel
 * frattempo non si recupera messaggio per messaggio: `riparti` dice a tutti di
 * richiedere quello che stanno mostrando.
 */
type Evento = Novita | { tipo: 'riparti' };
type Ascolto = (e: Evento) => void;

const ascolti = new Set<Ascolto>();
let filo: EventSource | null = null;
let prossimo: ReturnType<typeof setTimeout> | undefined;
let caduto = false;

const dillo = (e: Evento) => ascolti.forEach((f) => f(e));

function attacca() {
  clearTimeout(prossimo);
  if (filo || ascolti.size === 0 || document.visibilityState !== 'visible') return;
  const f = new EventSource('/api/chat/vivo');
  filo = f;
  f.onopen = () => {
    if (caduto) dillo({ tipo: 'riparti' });
    caduto = false;
  };
  f.onmessage = (m) => dillo(JSON.parse(m.data) as Novita);
  f.onerror = () => {
    caduto = true;
    // il browser riprova da sé, tranne quando il server ha risposto male
    if (f.readyState !== EventSource.CLOSED) return;
    filo = null;
    prossimo = setTimeout(attacca, 10_000);
  };
}

function stacca() {
  clearTimeout(prossimo);
  filo?.close();
  filo = null;
}

const visibilita = () => {
  if (document.visibilityState === 'visible') attacca();
  else {
    caduto = true;
    stacca();
  }
};

export function useVivo(f: Ascolto) {
  const ref = useRef(f);
  ref.current = f;
  useEffect(() => {
    const io: Ascolto = (e) => ref.current(e);
    if (ascolti.size === 0) document.addEventListener('visibilitychange', visibilita);
    ascolti.add(io);
    attacca();
    return () => {
      ascolti.delete(io);
      if (ascolti.size > 0) return;
      document.removeEventListener('visibilitychange', visibilita);
      stacca();
    };
  }, []);
}

/** Chiede al server e dà indietro i dati, o un errore con le sue parole. */
export async function chiedi<T>(url: string, corpo?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(
      url,
      corpo === undefined
        ? { cache: 'no-store' }
        : corpo instanceof FormData
          ? { method: 'POST', body: corpo }
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(corpo),
            },
    );
  } catch {
    throw new Error('Niente rete: riprova fra poco.');
  }
  const d = (await r.json().catch(() => null)) as (T & { errore?: string }) | null;
  if (!r.ok || !d) throw new Error(d?.errore ?? 'Qualcosa è andato storto: riprova.');
  return d;
}

export const messaggioErrore = (e: unknown) =>
  e instanceof Error ? e.message : 'Qualcosa è andato storto: riprova.';
