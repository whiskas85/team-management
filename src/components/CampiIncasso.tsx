'use client';

import { useState } from 'react';
import { calcolaTrattenuta, type Tariffa } from '@/lib/trattenuta';
import { fmtEuro } from '@/lib/format';
import { Campo } from './ui';

export type MetodoIncasso = { id: string; nome: string; tariffa: Tariffa | null };

/**
 * Importo, data e metodo di un incasso, con il tick «beni e servizi».
 *
 * Il tick compare quando il metodo ha una tariffa (PayPal): spuntato, propone
 * quanto è stato trattenuto e dice quanto entra in cassa davvero. La cifra si
 * corregge: quella giusta è quella che si legge sul conto.
 *
 * Restituisce solo i campi: la griglia la mette il modulo che li usa.
 */
export function CampiIncasso({
  metodi,
  importo,
  data,
  metodoIniziale = '',
  credito = 0,
  giaIncassato = 0,
  trattenutaIniziale = 0,
  conTick = true,
}: {
  metodi: MetodoIncasso[];
  /** Senza `nome` l'importo è fisso: si corregge solo il resto. */
  importo: { nome?: string; etichetta?: string; valore: number | null; max?: number };
  /** Senza data (un acconto) il campo non c'è. */
  data: { nome: string; valore: string } | null;
  metodoIniziale?: string;
  /** Il credito della persona: se ne ha, è uno dei modi di pagare. */
  credito?: number;
  /** Quanto era già entrato prima di questo incasso, con la sua trattenuta. */
  giaIncassato?: number;
  trattenutaIniziale?: number;
  /** Su un rimborso non si trattiene niente. */
  conTick?: boolean;
}) {
  const [cifra, setCifra] = useState(importo.valore == null ? '' : String(importo.valore));
  const [metodoId, setMetodoId] = useState(metodoIniziale);
  const [spuntato, setSpuntato] = useState(trattenutaIniziale > 0);
  // null finché non la si scrive a mano: così segue importo e metodo
  const [scritta, setScritta] = useState<string | null>(
    trattenutaIniziale > 0 && importo.nome === undefined ? String(trattenutaIniziale) : null,
  );

  const totale = Number(cifra.replace(',', '.')) || 0;
  const metodo = metodi.find((m) => m.id === metodoId);
  const tariffa = metodo?.tariffa ?? null;
  const mostra = conTick && (tariffa !== null || (!!metodo && trattenutaIniziale > 0));
  // un secondo acconto paga la tariffa sul suo, e si somma a quella di prima
  const proposta = tariffa
    ? trattenutaIniziale * (importo.nome === undefined ? 0 : 1) +
      calcolaTrattenuta(totale - giaIncassato, tariffa)
    : trattenutaIniziale;
  const valore = scritta ?? (proposta > 0 ? proposta.toFixed(2) : '');
  const netto = totale - (Number(valore.replace(',', '.')) || 0);

  return (
    <>
      {importo.nome !== undefined && (
        <Campo label={importo.etichetta ?? 'Importo (€)'}>
          <input
            name={importo.nome}
            type="number"
            step="0.01"
            min="0.01"
            max={importo.max}
            required
            value={cifra}
            onChange={(e) => setCifra(e.target.value)}
            className="input"
          />
        </Campo>
      )}

      {data && (
        <Campo label="Data">
          <input type="date" name={data.nome} defaultValue={data.valore} className="input" />
        </Campo>
      )}

      <Campo label="Metodo">
        <select
          name="metodoId"
          value={metodoId}
          onChange={(e) => {
            setMetodoId(e.target.value);
            setScritta(null);
          }}
          className="input"
        >
          {credito > 0 && <option value="CREDITO">Credito · {fmtEuro(credito)} disponibili</option>}
          <option value="">— non indicato —</option>
          {metodi.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
      </Campo>

      {mostra && (
        <div className="col-span-full rounded-md border border-line bg-surface2 px-3 py-2.5">
          <label className="flex min-w-0 items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="conTrattenuta"
              checked={spuntato}
              onChange={(e) => setSpuntato(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
            />
            <span className="min-w-0">
              Pagato come «beni e servizi»
              <span className="block text-[11px] text-muted">
                {metodo?.nome} si è tenuto la tariffa: in cassa entra di meno, ma per chi ha pagato
                non cambia niente.
              </span>
            </span>
          </label>
          {spuntato && (
            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <label className="block w-36">
                <span className="mb-1 block text-xs text-muted">Trattenuti (€)</span>
                <input
                  name="trattenuta"
                  type="number"
                  step="0.01"
                  min="0"
                  max={totale || undefined}
                  required
                  value={valore}
                  onChange={(e) => setScritta(e.target.value)}
                  className="input num"
                />
              </label>
              <p className="text-right text-sm">
                <span className="block text-[11px] text-muted">In cassa entrano</span>
                <span className="num font-semibold text-nvg">{fmtEuro(netto)}</span>
              </p>
              <p className="w-full text-[11px] text-muted">
                È un calcolo sulla tariffa
                {tariffa &&
                  ` (${String(tariffa.perc).replace('.', ',')}% + ${fmtEuro(tariffa.fissa)})`}
                : se sul conto leggi un’altra cifra, scrivi quella.
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
