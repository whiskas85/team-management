'use client';

import { Conversazione } from './Conversazione';

const niente = () => undefined;

/**
 * La chat di un'attività dentro la sua scheda: gli ultimi messaggi e la casella
 * per rispondere. È la stessa conversazione di `/chat`, senza testata e senza
 * una barra di scorrimento sua: per rileggere si apre quella intera.
 */
export function ChatVeloce({ id }: { id: string }) {
  return <Conversazione id={id} veloce onIndietro={niente} onCambiata={niente} />;
}
