'use client';

import { useRef, useState, type ReactNode } from 'react';
import { EditoreMarkdown } from './EditoreMarkdown';

type Segnaposto = { chiave: string; spiega: string };

/**
 * L'editor Markdown con in più «+ Inserisci un dato»: mette il segnaposto
 * ({nomeCompleto}, {anno}…) dove sta il cursore. Per i documenti dei rinnovi e
 * per il messaggio di inoltro: i dati si riempiono con quelli di chi si iscrive.
 */
export function EditoreConDati({
  nome,
  valore = '',
  segnaposti,
  righe = 8,
  segnaposto,
  strumenti,
  controllato,
  azioni,
}: {
  nome: string;
  valore?: string;
  segnaposti: readonly Segnaposto[];
  righe?: number;
  segnaposto?: string;
  /** Solo questi strumenti (es. STRUMENTI_EMAIL). */
  strumenti?: string[];
  /** Il testo lo tiene chi usa l'editor (per importarlo da Word, per esempio). */
  controllato?: { valore: string; onChange: (v: string) => void };
  /** Altri pulsanti accanto a «Inserisci un dato». */
  azioni?: ReactNode;
}) {
  const [interno, setInterno] = useState(valore);
  const testo = controllato ? controllato.valore : interno;
  const setTesto = controllato ? controllato.onChange : setInterno;
  const area = useRef<HTMLTextAreaElement>(null);

  const inserisci = (chiave: string) => {
    const el = area.current;
    const s = `{${chiave}}`;
    if (!el) return setTesto(testo + s);
    const da = el.selectionStart ?? testo.length;
    const a = el.selectionEnd ?? da;
    setTesto(testo.slice(0, da) + s + testo.slice(a));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(da + s.length, da + s.length);
    });
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-end gap-2">
        <select
          value=""
          onChange={(e) => e.target.value && inserisci(e.target.value)}
          className="input h-8 w-auto py-0 text-xs"
          aria-label="Inserisci un dato"
        >
          <option value="">+ Inserisci un dato…</option>
          {segnaposti.map((s) => (
            <option key={s.chiave} value={s.chiave}>
              {s.spiega} {`{${s.chiave}}`}
            </option>
          ))}
        </select>
        {azioni}
      </div>
      <EditoreMarkdown
        nome={nome}
        righe={righe}
        areaRef={area}
        strumenti={strumenti}
        controllato={{ valore: testo, onChange: setTesto }}
        segnaposto={segnaposto}
      />
    </div>
  );
}
