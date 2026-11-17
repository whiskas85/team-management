'use client';

import { useMemo, useState } from 'react';
import { CATALOGO, PROPRIE, type Azione } from '@/lib/permessi';
import { Icona } from './Icona';

/**
 * L'albero dei permessi di un ruolo: area → pagina → azione, con una casella
 * per azione. Le azioni che hanno anche il livello «solo le sue» hanno tre
 * scelte: no, solo le sue, su tutto.
 *
 * Ogni area si apre e si chiude, e ha «tutto» e «niente» per fare in fretta;
 * accanto al titolo il conto di quante azioni sono accese. Le caselle sono
 * normali campi del modulo (`permessi`): si salva col pulsante del modulo.
 */

type Livello = 'no' | 'proprie' | 'tutto';

function livelloDi(permessi: Set<string>, a: Azione): Livello {
  if (permessi.has(a.chiave)) return 'tutto';
  if (a.ambito && permessi.has(a.chiave + PROPRIE)) return 'proprie';
  return 'no';
}

export function EditorRuolo({
  iniziali,
  solaLettura = false,
}: {
  iniziali: string[];
  /** L'Admin: si vede tutto acceso, e non si cambia. */
  solaLettura?: boolean;
}) {
  const [scelti, setScelti] = useState(() => new Set(iniziali));
  const [aperte, setAperte] = useState<Set<string>>(() => new Set());
  const [cerca, setCerca] = useState('');

  const imposta = (a: Azione, l: Livello) =>
    setScelti((prima) => {
      const s = new Set(prima);
      s.delete(a.chiave);
      s.delete(a.chiave + PROPRIE);
      if (l === 'tutto') s.add(a.chiave);
      if (l === 'proprie') s.add(a.chiave + PROPRIE);
      return s;
    });

  const tuttaArea = (azioni: Azione[], acceso: boolean) =>
    setScelti((prima) => {
      const s = new Set(prima);
      for (const a of azioni) {
        s.delete(a.chiave);
        s.delete(a.chiave + PROPRIE);
        if (acceso) s.add(a.chiave);
      }
      return s;
    });

  const filtro = cerca.trim().toLowerCase();
  const corrisponde = (a: Azione) =>
    !filtro ||
    a.titolo.toLowerCase().includes(filtro) ||
    (a.spiega ?? '').toLowerCase().includes(filtro);

  const valori = useMemo(() => [...scelti].sort(), [scelti]);

  return (
    <div className="space-y-3">
      {/* quello che si salva: un campo per permesso */}
      {valori.map((k) => (
        <input key={k} type="hidden" name="permessi" value={k} />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
          placeholder="Cerca un’azione…"
          aria-label="Cerca un’azione"
          className="input max-w-xs"
        />
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() =>
            setAperte(aperte.size ? new Set() : new Set(CATALOGO.map((a) => a.chiave)))
          }
        >
          {aperte.size ? 'Chiudi tutto' : 'Apri tutto'}
        </button>
        <span className="num text-xs text-muted">{scelti.size} azioni accese</span>
      </div>

      {CATALOGO.map((area) => {
        const azioni = area.pagine.flatMap((p) => p.azioni);
        const accese = azioni.filter((a) => livelloDi(scelti, a) !== 'no').length;
        const visibili = azioni.filter(corrisponde);
        if (filtro && visibili.length === 0) return null;
        const aperta = !!filtro || aperte.has(area.chiave);
        return (
          <section key={area.chiave} className="rounded-lg border border-line">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <button
                type="button"
                onClick={() =>
                  setAperte((p) => {
                    const s = new Set(p);
                    if (s.has(area.chiave)) s.delete(area.chiave);
                    else s.add(area.chiave);
                    return s;
                  })
                }
                aria-expanded={aperta}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span
                  className={`inline-flex text-muted transition-transform ${aperta ? 'rotate-90' : ''}`}
                >
                  <Icona nome="freccia" size={14} />
                </span>
                <span className="font-medium">{area.titolo}</span>
                <span
                  className={`num text-xs ${accese === 0 ? 'text-muted' : accese === azioni.length ? 'text-nvg' : 'text-warn'}`}
                >
                  {accese}/{azioni.length}
                </span>
              </button>
              {!solaLettura && (
                <span className="flex gap-1">
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => tuttaArea(azioni, true)}
                  >
                    Tutto
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => tuttaArea(azioni, false)}
                  >
                    Niente
                  </button>
                </span>
              )}
            </div>

            {aperta && (
              <div className="space-y-3 border-t border-line px-3 py-3">
                {area.pagine.map((pagina) => {
                  const qui = pagina.azioni.filter(corrisponde);
                  if (qui.length === 0) return null;
                  return (
                    <div key={pagina.chiave}>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
                        {pagina.titolo}
                      </p>
                      <ul className="space-y-1.5">
                        {qui.map((a) => (
                          <RigaAzione
                            key={a.chiave}
                            azione={a}
                            livello={livelloDi(scelti, a)}
                            onCambia={(l) => imposta(a, l)}
                            solaLettura={solaLettura}
                          />
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function RigaAzione({
  azione: a,
  livello,
  onCambia,
  solaLettura,
}: {
  azione: Azione;
  livello: Livello;
  onCambia: (l: Livello) => void;
  solaLettura: boolean;
}) {
  return (
    <li className="flex flex-col gap-1.5 rounded-md bg-surface2 px-3 py-2 sm:flex-row sm:items-center">
      <span className="min-w-0 flex-1">
        <span className="block text-sm">{a.titolo}</span>
        {a.spiega && <span className="block text-[11px] text-muted">{a.spiega}</span>}
        {a.ambito && (
          <span className="block text-[11px] text-muted">«Solo le sue»: {a.ambito}.</span>
        )}
      </span>
      {a.ambito ? (
        <span
          role="radiogroup"
          aria-label={a.titolo}
          className="inline-flex shrink-0 overflow-hidden rounded-md border border-line text-xs"
        >
          {(
            [
              ['no', 'No'],
              ['proprie', 'Solo le sue'],
              ['tutto', 'Su tutto'],
            ] as const
          ).map(([l, t]) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={livello === l}
              disabled={solaLettura}
              onClick={() => onCambia(l)}
              className={`px-2.5 py-1.5 ${livello === l ? 'bg-nvg/20 text-nvg' : 'text-muted hover:text-ink'}`}
            >
              {t}
            </button>
          ))}
        </span>
      ) : (
        <label className="inline-flex shrink-0 items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={livello === 'tutto'}
            disabled={solaLettura}
            onChange={(e) => onCambia(e.target.checked ? 'tutto' : 'no')}
            className="h-4 w-4 accent-[color:var(--nvg)]"
          />
          <span className="sr-only">{a.titolo}</span>
        </label>
      )}
    </li>
  );
}
