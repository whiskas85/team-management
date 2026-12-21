'use client';

import { useRef, useState, type ReactNode } from 'react';
import { EditoreMarkdown } from './EditoreMarkdown';
import { TendinaCerca } from './TendinaCerca';
import { BadgeDati, cancellaDatoIntero } from './BadgeDati';

type Segnaposto = { chiave: string; spiega: string };

/**
 * «+ Inserisci un dato»: la tendina con la ricerca dei segnaposto. Scelto un
 * dato, torna vuota, pronta per il prossimo.
 */
export function ScegliDato({
  segnaposti,
  onScegli,
}: {
  segnaposti: readonly Segnaposto[];
  onScegli: (chiave: string) => void;
}) {
  return (
    <TendinaCerca
      value=""
      onChange={(v) => v && onScegli(v)}
      opzioni={segnaposti.map((s) => ({
        valore: s.chiave,
        etichetta: s.spiega,
        sotto: `{${s.chiave}}`,
      }))}
      segnaposto="+ Inserisci un dato…"
      cerca="Cerca un dato…"
      aria-label="Inserisci un dato"
      className="w-auto"
    />
  );
}

/**
 * Una casella di una riga (la causale di un bonifico) con «+ Inserisci un
 * dato»: il segnaposto va dove sta il cursore.
 */
export function CampoConDati({
  nome,
  valore = '',
  segnaposti,
  segnaposto,
  maxLength,
}: {
  nome: string;
  valore?: string;
  segnaposti: readonly Segnaposto[];
  segnaposto?: string;
  maxLength?: number;
}) {
  const [testo, setTesto] = useState(valore);
  const casella = useRef<HTMLInputElement>(null);
  const chiavi = segnaposti.map((s) => s.chiave);
  const inserisci = (chiave: string) => {
    const el = casella.current;
    const s = `{${chiave}}`;
    const da = el?.selectionStart ?? testo.length;
    const a = el?.selectionEnd ?? da;
    // fra due parole ci vuole lo spazio: chi sceglie un dato dopo l'altro
    // non deve andare a metterlo a mano
    const prima = da > 0 && !/\s$/.test(testo.slice(0, da)) ? ' ' : '';
    const dopo = a < testo.length && !/^\s/.test(testo.slice(a)) ? ' ' : '';
    const pezzo = prima + s + dopo;
    setTesto(testo.slice(0, da) + pezzo + testo.slice(a));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(da + pezzo.length, da + pezzo.length);
    });
  };
  return (
    <div className="space-y-1.5">
      <div className="flex justify-end">
        <ScegliDato segnaposti={segnaposti} onScegli={inserisci} />
      </div>
      <div className="relative">
        <input
          ref={casella}
          name={nome}
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => cancellaDatoIntero(e, chiavi, setTesto)}
          maxLength={maxLength}
          className="input"
          placeholder={segnaposto}
        />
        <BadgeDati campo={casella} testo={testo} chiavi={chiavi} riga />
      </div>
    </div>
  );
}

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
        <ScegliDato segnaposti={segnaposti} onScegli={inserisci} />
        {azioni}
      </div>
      <EditoreMarkdown
        nome={nome}
        righe={righe}
        areaRef={area}
        strumenti={strumenti}
        controllato={{ valore: testo, onChange: setTesto }}
        segnaposto={segnaposto}
        dati={segnaposti.map((s) => s.chiave)}
      />
    </div>
  );
}

/**
 * Una casella di testo semplice, senza Markdown (un messaggio WhatsApp), con
 * i segnaposto come badge e «+ Inserisci un dato».
 */
export function TestoConDati({
  nome,
  valore = '',
  segnaposti,
  righe = 5,
  segnaposto,
}: {
  nome: string;
  valore?: string;
  segnaposti: readonly Segnaposto[];
  righe?: number;
  segnaposto?: string;
}) {
  const [testo, setTesto] = useState(valore);
  const area = useRef<HTMLTextAreaElement>(null);
  const chiavi = segnaposti.map((s) => s.chiave);
  const inserisci = (chiave: string) => {
    const el = area.current;
    const s = `{${chiave}}`;
    const da = el?.selectionStart ?? testo.length;
    const a = el?.selectionEnd ?? da;
    setTesto(testo.slice(0, da) + s + testo.slice(a));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(da + s.length, da + s.length);
    });
  };
  return (
    <div className="space-y-1.5">
      <div className="flex justify-end">
        <ScegliDato segnaposti={segnaposti} onScegli={inserisci} />
      </div>
      <div className="relative">
        <textarea
          ref={area}
          name={nome}
          rows={righe}
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          onKeyDown={(e) => cancellaDatoIntero(e, chiavi, setTesto)}
          className="input"
          placeholder={segnaposto}
        />
        <BadgeDati campo={area} testo={testo} chiavi={chiavi} />
      </div>
    </div>
  );
}
