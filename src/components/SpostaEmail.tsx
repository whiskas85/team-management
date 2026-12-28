'use client';

import { useRef } from 'react';
import { FormAzione } from './Form';
import { TendinaCerca } from './TendinaCerca';
import { spostaEmail } from '@/actions/caselle';

/** «Sposta in…»: scelta la cartella, l'email ci va subito. */
export function SpostaEmail({
  valori,
  cartelle,
}: {
  valori: { c: string; f: string; u: string };
  cartelle: { path: string; nome: string }[];
}) {
  const radice = useRef<HTMLDivElement>(null);
  return (
    <div ref={radice} className="w-40">
      <FormAzione azione={spostaEmail} className="">
        {Object.entries(valori).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <TendinaCerca
          name="verso"
          opzioni={cartelle.map((x) => ({ valore: x.path, etichetta: x.nome }))}
          vuota="Sposta in…"
          aria-label="Sposta in un’altra cartella"
          onChange={(v) => {
            // il valore arriva nel modulo al prossimo disegno
            if (v) setTimeout(() => radice.current?.querySelector('form')?.requestSubmit(), 0);
          }}
        />
      </FormAzione>
    </div>
  );
}
