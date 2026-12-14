'use client';

import { useRef, useState, useTransition } from 'react';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Campo } from './ui';
import { EditoreMarkdown } from './EditoreMarkdown';
import { PiedeFinestra } from './PiedeFinestra';
import { Icona } from './Icona';
import { mostraToast } from './Toast';
import { leggiDocx, salvaPasso } from '@/actions/rinnovi';

type Segnaposto = { chiave: string; spiega: string };

export type PassoDaModificare = {
  id: string;
  tipo: 'LETTURA' | 'FIRMA';
  titolo: string;
  testo: string;
  obbligatorio: boolean;
  inoltra: boolean;
  pdfNome: string | null;
  mappaCampi: Record<string, string>;
};

/**
 * Un passo di un modello: un testo da accettare, o un documento da firmare.
 *
 * Il documento nasce dal testo (si importa il .docx, si sistema, si mettono i
 * segnaposto dove vanno i dati) oppure da un PDF con i campi, abbinati qui ai
 * dati. Chi firma sceglie poi se col dito o su carta.
 */
export function FormPasso({
  modelloId,
  passo,
  segnaposti,
  campiPdf = [],
}: {
  modelloId: string;
  passo?: PassoDaModificare;
  segnaposti: readonly Segnaposto[];
  /** I campi del PDF già caricato, da abbinare. */
  campiPdf?: string[];
}) {
  const [tipo, setTipo] = useState<'LETTURA' | 'FIRMA'>(passo?.tipo ?? 'LETTURA');
  const [testo, setTesto] = useState(passo?.testo ?? '');
  const [titolo, setTitolo] = useState(passo?.titolo ?? '');
  const [importando, avvia] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const fileDocx = useRef<HTMLInputElement>(null);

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

  const importa = (f: File) =>
    avvia(async () => {
      const fd = new FormData();
      fd.set('docx', f);
      const r = await leggiDocx(fd);
      if (r.errore) mostraToast(r.errore, 'errore');
      else if (r.testo) {
        setTesto(r.testo);
        if (!titolo) setTitolo(f.name.replace(/\.docx$/i, ''));
        mostraToast('Testo importato: ora metti i segnaposto dove vanno i dati.', 'ok');
      }
    });

  return (
    <FormAzione azione={salvaPasso}>
      {passo && <input type="hidden" name="id" value={passo.id} />}
      <input type="hidden" name="modelloId" value={modelloId} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo label="Cosa chiede">
          <select
            name="tipo"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as 'LETTURA' | 'FIRMA')}
            className="input"
          >
            <option value="LETTURA">Un testo da leggere e accettare</option>
            <option value="FIRMA">Un documento da firmare</option>
          </select>
        </Campo>
        <Campo label="Titolo *">
          <input
            name="titolo"
            value={titolo}
            onChange={(e) => setTitolo(e.target.value)}
            required
            className="input"
            placeholder={
              tipo === 'FIRMA' ? 'es. Modulo di reiscrizione' : 'es. Cosa vuol dire reiscriversi'
            }
          />
        </Campo>
      </div>

      <div>
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <span className="label">{tipo === 'FIRMA' ? 'Il documento' : 'Il testo'}</span>
          <div className="flex flex-wrap gap-2">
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
            <button
              type="button"
              onClick={() => fileDocx.current?.click()}
              disabled={importando}
              className="btn-ghost btn-sm"
            >
              <Icona nome="carica" size={14} />
              {importando ? 'Importo…' : 'Importa da Word'}
            </button>
            <input
              ref={fileDocx}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importa(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
        <EditoreMarkdown
          nome="testo"
          righe={12}
          areaRef={area}
          controllato={{ valore: testo, onChange: setTesto }}
          segnaposto={
            tipo === 'FIRMA'
              ? 'Il testo del documento. I dati della persona con i segnaposto: «Io sottoscritto {nomeCompleto}, nato a {luogoNascita} il {dataNascita}…»'
              : 'Cosa significa, cosa si accetta.'
          }
        />
        <p className="mt-1 text-[11px] text-muted">
          I segnaposto fra graffe ({'{nome}'}, {'{anno}'}…) si riempiono coi dati di chi firma.
          {tipo === 'FIRMA' && ' In fondo al PDF il portale mette data e spazio per la firma.'}
        </p>
      </div>

      {tipo === 'FIRMA' && (
        <div className="rounded-lg border border-line p-3">
          <p className="label">Oppure un PDF con i campi</p>
          <p className="mt-0.5 text-[11px] text-muted">
            Per un modulo già fatto (quello della federazione): il portale ne riempie i campi coi
            dati. Se c’è il PDF, il testo qui sopra non si usa.
          </p>
          {passo?.pdfNome && (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <a
                href={`/api/rinnovi/modello/${passo.id}`}
                target="_blank"
                className="text-nvg underline"
              >
                {passo.pdfNome}
              </a>
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" name="togliPdf" className="h-4 w-4 accent-nvg" /> Toglilo
              </label>
            </div>
          )}
          <input type="file" name="pdf" accept="application/pdf,.pdf" className="input mt-2" />
          {campiPdf.length > 0 && (
            <div className="mt-3">
              <p className="label">Quale dato in quale campo</p>
              <div className="mt-1 grid gap-2 sm:grid-cols-2">
                {campiPdf.map((c) => (
                  <label key={c} className="flex items-center gap-2 text-xs">
                    <span className="min-w-0 flex-1 truncate" title={c}>
                      {c}
                    </span>
                    <select
                      name={`mappa_${c}`}
                      defaultValue={passo?.mappaCampi[c] ?? indovina(c, segnaposti)}
                      className="input h-8 w-40 py-0 text-xs"
                    >
                      <option value="">— niente —</option>
                      {segnaposti.map((s) => (
                        <option key={s.chiave} value={s.chiave}>
                          {s.spiega}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}
          {passo?.pdfNome && campiPdf.length === 0 && (
            <p className="mt-2 text-[11px] text-warn">
              Questo PDF non ha campi compilabili: si scarica com’è, e i dati si scrivono a mano.
            </p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="obbligatorio"
            defaultChecked={passo?.obbligatorio ?? true}
            className="mt-0.5 h-4 w-4 accent-nvg"
          />
          <span>
            Obbligatorio
            <span className="block text-[11px] text-muted">
              {tipo === 'LETTURA'
                ? 'Spento: si può rispondere anche «no» (es. il permesso di pubblicare le foto).'
                : 'Spento: si può non firmarlo.'}
            </span>
          </span>
        </label>
        {tipo === 'FIRMA' && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="inoltra"
              defaultChecked={passo?.inoltra ?? false}
              className="mt-0.5 h-4 w-4 accent-nvg"
            />
            <span>
              Da inoltrare
              <span className="block text-[11px] text-muted">
                Firmati tutti quelli da inoltrare, partono insieme per email agli indirizzi del
                modello.
              </span>
            </span>
          </label>
        )}
      </div>

      <PiedeFinestra>
        <Invia icona="salva">Salva</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}

/** Un campo che si chiama come un dato («cognome», «CodiceFiscale») si abbina da solo. */
function indovina(campo: string, segnaposti: readonly Segnaposto[]) {
  const c = campo.toLowerCase().replace(/[^a-z]/g, '');
  return segnaposti.find((s) => s.chiave.toLowerCase() === c)?.chiave ?? '';
}
