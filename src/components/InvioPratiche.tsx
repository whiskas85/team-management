'use client';

import { useMemo, useState } from 'react';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { PiedeFinestra } from './PiedeFinestra';
import { inviaPratiche, salvaInvioProgrammato } from '@/actions/rinnovi';

export type Candidato = {
  id: string;
  nome: string;
  sotto: string;
  giocate: number;
  /** Ha già una pratica per l'anno: non si rimanda. */
  gia: boolean;
  /** È già in un invio programmato: quando («sab 10 gen, 09:00»). */
  programmato?: string | null;
};

/** Un invio programmato da cambiare: chi c'è, con che modello, quando. */
export type InvioDaModificare = {
  id: string;
  /** Per il campo data e ora: «2027-01-10T09:00». */
  quando: string;
  squadra: string[];
  nuovi: string[];
  modelloSquadra?: string;
  modelloNuovi?: string;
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
  modifica,
  minimo,
}: {
  squadra: Candidato[];
  nuovi: Candidato[];
  modelli: Modello[];
  anno: string;
  /** Per cambiare un invio programmato, nella sua finestra. */
  modifica?: InvioDaModificare;
  /** Il primo momento sceglibile per l'invio: adesso, per il campo data. */
  minimo: string;
}) {
  // la squadra parte spuntata, tranne chi ha già la pratica o è già in un
  // invio programmato; modificando, si parte da chi c'era
  const [sceltiS, setSceltiS] = useState(
    () =>
      new Set(
        modifica?.squadra ?? squadra.filter((c) => !c.gia && !c.programmato).map((c) => c.id),
      ),
  );
  const [sceltiN, setSceltiN] = useState(() => new Set<string>(modifica?.nuovi ?? []));
  const [modo, setModo] = useState<'adesso' | 'programma'>(modifica ? 'programma' : 'adesso');
  const totale = sceltiS.size + sceltiN.size;
  const quando = (
    <label className="block">
      <span className="label">Quando parte</span>
      <input
        type="datetime-local"
        name="quando"
        required
        min={minimo}
        defaultValue={modifica?.quando}
        className="input mt-1 w-auto"
      />
    </label>
  );

  return (
    <FormAzione azione={modifica ? salvaInvioProgrammato : inviaPratiche} restaAperto={!modifica}>
      {modifica && <input type="hidden" name="invioId" value={modifica.id} />}
      {modifica && <div className="mb-4">{quando}</div>}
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
          modello={modifica?.modelloSquadra}
          inModifica={!!modifica}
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
          modello={modifica?.modelloNuovi}
          inModifica={!!modifica}
        />
      </div>
      {modifica ? (
        <PiedeFinestra>
          <p className="mr-auto text-xs text-muted">
            {totale} {totale === 1 ? 'persona' : 'persone'}
          </p>
          <Invia>Salva</Invia>
        </PiedeFinestra>
      ) : (
        <div className="mt-4 flex flex-wrap items-end justify-end gap-3">
          <input type="hidden" name="modo" value={modo} />
          <div className="mr-auto flex flex-wrap items-end gap-3">
            <div
              role="radiogroup"
              aria-label="Quando"
              className="flex rounded-md border border-line p-0.5"
            >
              {(
                [
                  ['adesso', 'Adesso'],
                  ['programma', 'Programma'],
                ] as const
              ).map(([k, t]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={modo === k}
                  onClick={() => setModo(k)}
                  className={`rounded px-3 py-1.5 text-sm ${
                    modo === k ? 'bg-nvg/15 font-medium text-nvg' : 'text-muted hover:text-ink'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {modo === 'programma' && quando}
          </div>
          <p className="text-xs text-muted">
            {totale === 0
              ? 'Nessuno spuntato.'
              : `${totale} ${totale === 1 ? 'pratica' : 'pratiche'} per il ${anno}${
                  modo === 'programma' ? ', all’ora scelta' : ''
                }: la riceveranno nel riquadro d’oro.`}
          </p>
          <Invia icona="invita">
            {modo === 'programma' ? 'Programma l’invio' : 'Manda le iscrizioni'}
          </Invia>
        </div>
      )}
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
  modello,
  inModifica = false,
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
  /** Il modello già scelto (modificando un invio). */
  modello?: string;
  /** Modificando un invio: chi è già spuntato non è «già in un invio». */
  inModifica?: boolean;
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
        <select
          name={nomeModello}
          className="input mt-1"
          defaultValue={modello ?? ordinati[0]?.id ?? ''}
        >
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
                  {p.gia
                    ? 'Ha già la pratica di quest’anno'
                    : p.programmato && !(inModifica && scelti.has(p.id))
                      ? `In un invio programmato: ${p.programmato}`
                      : p.sotto}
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
