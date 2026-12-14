'use client';

import { useMemo, useState } from 'react';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { inviaPratiche } from '@/actions/rinnovi';

export type Candidato = {
  id: string;
  nome: string;
  sotto: string;
  giocate: number;
  /** Ha già una pratica per l'anno: non si rimanda. */
  gia: boolean;
};

type Modello = { id: string; nome: string; tipo: 'ISCRIZIONE' | 'REISCRIZIONE' };

/**
 * Chi riceve le iscrizioni dell'anno, in due gruppi: i ragazzi della squadra
 * (tutti già spuntati: si rinnova) e i nuovi (nessuno spuntato: si sceglie,
 * e in cima c'è chi ha giocato di più). Ogni gruppo col suo modello.
 */
export function InvioPratiche({
  squadra,
  nuovi,
  modelli,
  anno,
}: {
  squadra: Candidato[];
  nuovi: Candidato[];
  modelli: Modello[];
  anno: string;
}) {
  const [sceltiS, setSceltiS] = useState(
    () => new Set(squadra.filter((c) => !c.gia).map((c) => c.id)),
  );
  const [sceltiN, setSceltiN] = useState(() => new Set<string>());
  const totale = sceltiS.size + sceltiN.size;

  return (
    <FormAzione azione={inviaPratiche} restaAperto>
      <div className="grid gap-4 lg:grid-cols-2">
        <Gruppo
          titolo="La squadra"
          spiega="Chi è in squadra: tutti spuntati, togli chi non rinnova."
          nome="squadra"
          nomeModello="modelloSquadra"
          persone={squadra}
          scelti={sceltiS}
          setScelti={setSceltiS}
          modelli={modelli}
          preferito="REISCRIZIONE"
        />
        <Gruppo
          titolo="I nuovi"
          spiega="In cima chi ha giocato di più: spunta chi vuoi iscrivere."
          nome="nuovi"
          nomeModello="modelloNuovi"
          persone={nuovi}
          scelti={sceltiN}
          setScelti={setSceltiN}
          modelli={modelli}
          preferito="ISCRIZIONE"
          giocate
        />
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="text-xs text-muted">
          {totale === 0
            ? 'Nessuno spuntato.'
            : `${totale} ${totale === 1 ? 'pratica' : 'pratiche'} per il ${anno}: la riceveranno nel riquadro d’oro.`}
        </p>
        <Invia icona="invita">Manda le iscrizioni</Invia>
      </div>
    </FormAzione>
  );
}

function Gruppo({
  titolo,
  spiega,
  nome,
  nomeModello,
  persone,
  scelti,
  setScelti,
  modelli,
  preferito,
  giocate = false,
}: {
  titolo: string;
  spiega: string;
  nome: string;
  nomeModello: string;
  persone: Candidato[];
  scelti: Set<string>;
  setScelti: (s: Set<string>) => void;
  modelli: Modello[];
  preferito: Modello['tipo'];
  giocate?: boolean;
}) {
  const [filtro, setFiltro] = useState('');
  const mostrati = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    return f ? persone.filter((p) => `${p.nome} ${p.sotto}`.toLowerCase().includes(f)) : persone;
  }, [persone, filtro]);
  const libere = persone.filter((p) => !p.gia);
  const ordinati = [...modelli].sort(
    (a, b) => Number(b.tipo === preferito) - Number(a.tipo === preferito),
  );
  const tocca = (id: string) => {
    const s = new Set(scelti);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setScelti(s);
  };

  return (
    <div className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="titolo-sezione">{titolo}</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {scelti.size} spuntati su {libere.length} · {spiega}
          </p>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setScelti(new Set(libere.map((p) => p.id)))}
          >
            Tutti
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setScelti(new Set())}>
            Nessuno
          </button>
        </div>
      </div>
      <label className="mt-3 block">
        <span className="label">Modello</span>
        <select name={nomeModello} className="input mt-1" defaultValue={ordinati[0]?.id ?? ''}>
          {ordinati.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nome}
            </option>
          ))}
        </select>
      </label>
      {persone.length > 8 && (
        <input
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          className="input mt-3"
          placeholder="Cerca per nome"
        />
      )}
      <ul className="mt-2 divide-y divide-line">
        {mostrati.map((p) => (
          <li key={p.id}>
            <label
              className={`flex items-center gap-3 py-2 text-sm ${p.gia ? 'opacity-50' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                name={nome}
                value={p.id}
                checked={!p.gia && scelti.has(p.id)}
                disabled={p.gia}
                onChange={() => tocca(p.id)}
                className="h-4 w-4 accent-nvg"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{p.nome}</span>
                <span className="block truncate text-[11px] text-muted">
                  {p.gia ? 'Ha già la pratica di quest’anno' : p.sotto}
                </span>
              </span>
              {giocate && (
                <span className="num shrink-0 text-xs text-muted">
                  {p.giocate} {p.giocate === 1 ? 'giocata' : 'giocate'}
                </span>
              )}
            </label>
          </li>
        ))}
        {persone.length === 0 && <li className="py-3 text-xs text-muted">Nessuno.</li>}
      </ul>
    </div>
  );
}
