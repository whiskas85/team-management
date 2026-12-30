'use client';

import { useState, type ReactNode } from 'react';
import { EditoreMarkdown, STRUMENTI_EMAIL } from './EditoreMarkdown';
import { TendinaCerca } from './TendinaCerca';

const conFirma = (firma: string) => (firma ? `\n\n${firma}` : '');

/**
 * Da quale account si scrive, e il testo. La firma è di quell'account:
 * cambiandolo cambia solo lei, e solo se nel testo c'è ancora com'era.
 */
export function CorpoEmailNuova({
  da,
  scelto,
  firma,
  sotto,
  children,
}: {
  /** Gli account da cui può mandare; nullo in una risposta, che parte da dov'è arrivata. */
  da: { id: string; nome: string; firma: string }[] | null;
  scelto: string;
  firma: string;
  /** L'email a cui si risponde o che si inoltra. */
  sotto: string;
  /** Destinatari e oggetto: stanno fra l'account e il testo. */
  children: ReactNode;
}) {
  const [account, setAccount] = useState(scelto);
  const [testo, setTesto] = useState(conFirma(firma) + sotto);

  function cambia(id: string) {
    const prima = conFirma(da?.find((x) => x.id === account)?.firma ?? '');
    const dopo = conFirma(da?.find((x) => x.id === id)?.firma ?? '');
    if (testo.endsWith(prima)) setTesto(testo.slice(0, testo.length - prima.length) + dopo);
    setAccount(id);
  }

  return (
    <>
      {da && (
        <div>
          <span className="label">Da</span>
          <TendinaCerca
            name="c"
            value={account}
            onChange={cambia}
            opzioni={da.map((x) => ({ valore: x.id, etichetta: x.nome }))}
            aria-label="Da quale account"
          />
        </div>
      )}
      {children}
      <div>
        <span className="label">Messaggio *</span>
        <EditoreMarkdown
          nome="testo"
          controllato={{ valore: testo, onChange: setTesto }}
          righe={14}
          strumenti={STRUMENTI_EMAIL}
        />
      </div>
    </>
  );
}
