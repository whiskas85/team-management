'use client';

import { useState } from 'react';
import { Campo } from './ui';

/** L'anno delle iscrizioni: una stagione che c'è, o una nuova scritta qui. */
export function SceltaAnno({
  stagioni,
  attuale,
  proposta,
  inizio,
}: {
  stagioni: { id: string; nome: string }[];
  attuale: string;
  /** Il nome proposto per un anno nuovo («2027/2028»). */
  proposta: string;
  inizio: string;
}) {
  const [scelta, setScelta] = useState(attuale);
  const fine = (() => {
    const d = new Date(inizio);
    if (Number.isNaN(d.getTime())) return '';
    d.setFullYear(d.getFullYear() + 1);
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  })();
  return (
    <div className="space-y-4">
      <Campo label="Anno">
        <select
          name="stagioneId"
          value={scelta}
          onChange={(e) => setScelta(e.target.value)}
          className="input"
        >
          {stagioni.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
          <option value="nuova">+ Un anno nuovo…</option>
        </select>
      </Campo>
      {scelta === 'nuova' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Nome *">
            <input
              name="nome"
              defaultValue={proposta}
              required
              className="input"
              placeholder="es. 2027/2028"
            />
          </Campo>
          <Campo label="Dal *">
            <input name="inizio" type="date" defaultValue={inizio} required className="input" />
          </Campo>
          <Campo label="Al *">
            <input name="fine" type="date" defaultValue={fine} required className="input" />
          </Campo>
        </div>
      )}
    </div>
  );
}
