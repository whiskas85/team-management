'use client';

import { useState } from 'react';
import { Campo } from './ui';
import { TendinaCerca } from './TendinaCerca';

/**
 * A chi si dà un account, e per cosa. Se l'admin dà la lettura a sé stesso
 * serve la password: la posta di un altro non se la apre da solo.
 */
export function CampiAssegna({
  persone,
  io,
  soloMandare,
  collegata,
}: {
  persone: { id: string; nome: string }[];
  io: string;
  /** Il fornitore non lascia leggere. */
  soloMandare: boolean;
  collegata: boolean;
}) {
  const [chi, setChi] = useState('');
  const [cosa, setCosa] = useState(soloMandare ? 'mandare' : 'leggere');
  const scelte = [
    ['leggere', 'Legge e risponde', 'La trova in «Posta», con le notifiche. Può anche mandare.'],
    ['mandare', 'Manda soltanto', 'Può scrivere da questo indirizzo, senza vedere cosa arriva.'],
  ] as const;
  return (
    <div className="space-y-4">
      <Campo label="Persona *">
        <TendinaCerca
          name="userId"
          required
          value={chi}
          onChange={setChi}
          cerca="Cerca una persona…"
          opzioni={persone.map((p) => ({ valore: p.id, etichetta: p.nome }))}
        />
      </Campo>
      <fieldset>
        <legend className="label">Cosa può fare</legend>
        <div className="space-y-2">
          {scelte
            .filter(([v]) => !soloMandare || v === 'mandare')
            .map(([v, nome, spiega]) => (
              <label key={v} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="cosa"
                  value={v}
                  checked={cosa === v}
                  onChange={() => setCosa(v)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
                />
                <span>
                  {nome}
                  <span className="block text-[11px] text-muted">{spiega}</span>
                </span>
              </label>
            ))}
        </div>
      </fieldset>
      {chi === io && cosa === 'leggere' && collegata && (
        <Campo label="Password della casella *">
          <input
            name="password"
            type="password"
            required
            autoComplete="new-password"
            className="input"
          />
          <p className="mt-1 text-[11px] text-muted">
            La stai dando a te: per leggere questa posta serve la sua password.
          </p>
        </Campo>
      )}
    </div>
  );
}
