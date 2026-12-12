'use client';

import { useState } from 'react';
import { Campo } from './ui';
import { Icona } from './Icona';
import { Mappa } from './Mappa';
import { SceltaPosto, type PostoScelto } from './SceltaPosto';

/**
 * Un posto che si cerca invece di digitarlo.
 *
 * Una casella di testo con scritto *«autogrill A4 uscita Bergamo»* si legge ma
 * non porta nessuno da nessuna parte: la domenica mattina serve un pulsante
 * che apre il navigatore. Qui si scrive il nome del posto **oppure** si incolla
 * un link di Google Maps, si preme Cerca, e le coordinate arrivano da sole con
 * l'anteprima sulla mappa.
 *
 * Il nome scritto resta comunque quello che si legge nella pagina: se la
 * ricerca non trova niente, non si perde il testo — si perde solo il pulsante
 * per farsi portare, che è esattamente quanto si aveva prima.
 */
export function CercaLuogo({
  nome,
  etichetta,
  valore,
  lat,
  lng,
  segnaposto,
  aiuto,
  nomePosto,
}: {
  /**
   * Un campo in più, sopra, per il nome del posto («Bar Puccini»): si riempie
   * da solo quando si incolla un link di Maps che il nome lo dice, e si scrive
   * a mano altrimenti.
   */
  nomePosto?: { nome: string; valore?: string | null; etichetta?: string; segnaposto?: string };
  /** Nome del campo di testo; le coordinate viaggiano come <nome>Lat e <nome>Lng. */
  nome: string;
  etichetta: string;
  valore?: string | null;
  lat?: number | null;
  lng?: number | null;
  segnaposto?: string;
  aiuto?: string;
}) {
  const [testo, setTesto] = useState(valore ?? '');
  const [nomeDato, setNomeDato] = useState(nomePosto?.valore ?? '');
  const [punto, setPunto] = useState<{ lat: number; lng: number } | null>(
    lat != null && lng != null ? { lat, lng } : null,
  );
  const [esito, setEsito] = useState<{ ok: boolean; testo: string } | null>(null);
  // la finestra della ricerca: aperta per cercare, o per correggere il punto
  const [finestra, setFinestra] = useState<null | 'cerca' | 'correggi'>(null);

  const scelto = (p: PostoScelto) => {
    setPunto({ lat: p.lat, lng: p.lng });
    // col campo del nome a parte, qui va l'indirizzo; senza, nome e indirizzo
    // insieme («Valsusa Rugby, Via …, Sant'Ambrogio di Torino»)
    if (nomePosto) {
      if (!nomeDato.trim() && p.nome) setNomeDato(p.nome);
      setTesto(p.indirizzo || p.nome);
    } else {
      setTesto([p.nome, p.indirizzo].filter(Boolean).join(', '));
    }
    setEsito({ ok: true, testo: 'Posizione presa: è quella del segnaposto.' });
  };

  return (
    <div className="sm:col-span-2">
      {nomePosto && (
        <div className="mb-3">
          <Campo label={nomePosto.etichetta ?? 'Nome del posto'}>
            <input
              name={nomePosto.nome}
              value={nomeDato}
              onChange={(e) => setNomeDato(e.target.value)}
              className="input"
              placeholder={nomePosto.segnaposto ?? 'es. Bar Puccini'}
            />
          </Campo>
        </div>
      )}
      <Campo label={etichetta}>
        <div className="flex gap-2">
          <input
            name={nome}
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value);
              setEsito(null);
            }}
            onKeyDown={(e) => {
              // invio cerca invece di inviare tutto il modulo: qui dentro si
              // sta ancora scegliendo il posto, non si sta salvando l'attività
              if (e.key === 'Enter') {
                e.preventDefault();
                if (testo.trim()) setFinestra('cerca');
              }
            }}
            className="input flex-1"
            placeholder={segnaposto}
          />
          <button
            type="button"
            onClick={() => setFinestra('cerca')}
            className="btn-ghost btn-sm shrink-0"
          >
            <Icona nome="cerca" size={15} />
            Cerca
          </button>
        </div>
      </Campo>

      {/* le coordinate viaggiano nascoste: nessuno le digita a mano */}
      <input type="hidden" name={`${nome}Lat`} value={punto?.lat ?? ''} />
      <input type="hidden" name={`${nome}Lng`} value={punto?.lng ?? ''} />

      {esito && (
        <p className={`mt-1 text-[11px] ${esito.ok ? 'text-nvg' : 'text-warn'}`}>{esito.testo}</p>
      )}
      {!esito && aiuto && <p className="mt-1 text-[11px] text-muted">{aiuto}</p>}

      {finestra && (
        <SceltaPosto
          testo={finestra === 'correggi' ? '' : testo}
          punto={finestra === 'correggi' ? punto : null}
          onScelto={scelto}
          onChiuso={() => setFinestra(null)}
        />
      )}

      {punto && (
        <div className="mt-2">
          <Mappa lat={punto.lat} lng={punto.lng} nome={testo || etichetta} altezza={170} />
          <div className="mt-1.5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setFinestra('correggi')}
              className="btn-ghost btn-sm"
            >
              <Icona nome="naviga" size={14} />
              Correggi sulla mappa
            </button>
            <button
              type="button"
              onClick={() => {
                setPunto(null);
                setEsito(null);
              }}
              className="btn-ghost btn-sm"
            >
              <Icona nome="elimina" size={14} />
              Togli la posizione
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
