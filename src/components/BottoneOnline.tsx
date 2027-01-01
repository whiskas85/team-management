'use client';

import { useEffect, useState } from 'react';
import { pagaOnline, provaCollegamento } from '@/actions/paga-online';
import { Icona } from './Icona';
import { mostraToast } from './Toast';

/** Il pulsante che porta a pagare su PayPal o Satispay, con l'importo già scritto. */
export function BottoneOnline({
  metodoId,
  paymentId,
  children,
  className = 'btn-primary btn-sm',
}: {
  metodoId: string;
  /** La quota da pagare; senza, è la prova del collegamento. */
  paymentId?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [attende, setAttende] = useState(false);

  // tornando indietro dal loro sito il browser può rimettere la pagina com'era
  useEffect(() => {
    const torna = () => setAttende(false);
    window.addEventListener('pageshow', torna);
    return () => window.removeEventListener('pageshow', torna);
  }, []);

  const vai = async () => {
    setAttende(true);
    try {
      const r = paymentId
        ? await pagaOnline(paymentId, metodoId)
        : await provaCollegamento(metodoId);
      if (r.vai) {
        window.location.assign(r.vai);
        return; // resta «Un momento…» finché la pagina cambia
      }
      mostraToast(r.errore ?? r.ok ?? 'Ricarica la pagina.', r.ok ? 'ok' : 'errore');
    } catch {
      mostraToast('Non c’è connessione. Riprova.', 'errore');
    }
    setAttende(false);
  };

  return (
    <button type="button" onClick={vai} disabled={attende} className={className}>
      <Icona nome="apri" size={15} />
      {attende ? 'Un momento…' : children}
    </button>
  );
}
