'use client';

import { useEffect, useState } from 'react';
import { aspettoDiTutte, salvaAspettoChat } from '@/actions/chat';
import { ASPETTO_PARTENZA, coloriChat, SFONDI, type Aspetto, type TemaApp } from '@/lib/aspetto-chat';
import { ACCENTI_PRONTI, daHex } from '@/lib/tema';
import { Icona } from '../Icona';
import { PiedeFinestra } from '../PiedeFinestra';
import { mostraToast } from '../Toast';
import { scheda } from './pezzi';

/**
 * Lo sfondo di una chat, da mettere per primo in un riquadro `relative`. Nelle
 * miniature il disegno è a metà misura, così se ne vede abbastanza.
 */
export function Sfondo({ app, aspetto, piccolo }: { app: TemaApp; aspetto: Aspetto; piccolo?: boolean }) {
  const c = coloriChat(app, aspetto);
  const sagoma = `url(/sfondi/${aspetto.sfondo}.svg)`;
  return (
    <div
      aria-hidden
      data-sfondo={aspetto.sfondo}
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          aspetto.sfondo === 'sfumato' ? `linear-gradient(165deg, ${c.lontano}, ${c.fondo} 75%)` : c.fondo,
      }}
    >
      {aspetto.sfondo !== 'semplice' && aspetto.sfondo !== 'sfumato' && (
        <div
          className={piccolo ? 'absolute left-0 top-0 h-[200%] w-[200%] origin-top-left scale-50' : 'absolute inset-0'}
          style={{ background: c.segno, maskImage: sagoma, WebkitMaskImage: sagoma }}
        />
      )}
    </div>
  );
}

/**
 * Il vetro dietro a una barra: i messaggi ci passano sotto sfocati, e il bordo
 * sfuma invece di tagliare, come nella testata delle pagine (Nav). Sta in uno
 * strato a sé perché un `backdrop-filter` sulla barra incastrerebbe le finestre
 * che si aprono da lì.
 */
export function Vetro({ verso }: { verso: 'su' | 'giu' }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 bg-bg/75 backdrop-blur-md ${
        verso === 'giu'
          ? '-bottom-5 top-0 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]'
          : '-top-5 bottom-0 [mask-image:linear-gradient(to_top,black_calc(100%-2rem),transparent)]'
      }`}
    />
  );
}

type Dove = 'questa' | 'tutte';

/** Sfondo e tema: di questa chat, o di tutte. Vale solo per chi lo sceglie. */
export function ScegliAspetto({
  app,
  chat,
  onSalvato,
}: {
  app: TemaApp;
  /** Aperta da una chat; dall'elenco si sceglie solo per tutte. */
  chat?: { id: string; aspetto: Record<Dove, Aspetto | null> };
  onSalvato?: (a: Record<Dove, Aspetto | null>) => void;
}) {
  const [prima, setPrima] = useState(chat?.aspetto ?? null);
  const [ora, setOra] = useState(chat?.aspetto ?? null);
  const [dove, setDove] = useState<Dove>(chat ? 'questa' : 'tutte');
  const [attende, setAttende] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  useEffect(() => {
    if (chat) return;
    aspettoDiTutte()
      .then((tutte) => {
        setPrima({ tutte, questa: null });
        setOra({ tutte, questa: null });
      })
      .catch(() => setErrore('Niente rete: riprova fra poco.'));
    // solo all'apertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ora || !prima)
    return <p className="min-h-[70dvh] text-sm text-muted">{errore ?? 'Un momento…'}</p>;

  const a = (dove === 'questa' && ora.questa) || ora.tutte || ASPETTO_PARTENZA;
  const cambia = (x: Partial<Aspetto>) => setOra({ ...ora, [dove]: { ...a, ...x } });
  const c = coloriChat(app, a);
  const libero = app.personale === 'squadra';

  return (
    <div className="min-h-[70dvh] space-y-5">
      {chat && (
        <div className="-mb-4 flex gap-2">
          <button type="button" className={scheda(dove === 'questa')} onClick={() => setDove('questa')}>
            Questa chat
          </button>
          <button type="button" className={scheda(dove === 'tutte')} onClick={() => setDove('tutte')}>
            Tutte le chat
          </button>
        </div>
      )}

      {/* resta in vista mentre si scorre: si vede subito cosa cambia */}
      <div className="sticky -top-5 z-10 -mx-5 bg-surface px-5 pb-2 pt-4">
        <div
          className="relative space-y-1.5 overflow-hidden rounded-lg border border-line p-3 text-[15px] leading-snug text-ink"
          style={c.variabili}
        >
          <Sfondo app={app} aspetto={a} />
          <p className="relative w-fit rounded-2xl rounded-bl-md bg-surface2 px-3 ring-1 ring-line py-1.5">
            <span className="block text-[13px] font-semibold text-nvg">Wolf</span>
            Ritrovo alle 8?
          </p>
          <p className="relative ml-auto w-fit rounded-2xl rounded-br-md bg-surface px-3 py-1.5 ring-1 ring-nvg/30 [background-image:linear-gradient(rgb(var(--c-nvg)/0.2),rgb(var(--c-nvg)/0.2))]">
            Ci sono <span className="ml-2 inline-block align-middle text-nvg"><Icona nome="letto" size={13} /></span>
          </p>
        </div>
      </div>
      <div className="!mt-0 flex min-h-7 items-start justify-between gap-3 text-xs text-muted">
        <span>
          {dove === 'questa' && !ora.questa
            ? 'Come tutte le altre: cambiando qualcosa vale solo per questa.'
            : 'Lo vedi solo tu.'}
        </span>
        {ora[dove] && (
          <button
            type="button"
            className="shrink-0 font-medium text-nvg"
            onClick={() => setOra({ ...ora, [dove]: null })}
          >
            {dove === 'questa' ? 'Torna come le altre' : 'Torna com’era'}
          </button>
        )}
      </div>

      <section>
        <p className="titolo-sezione mb-2">Sfondo</p>
        <div className="grid grid-cols-4 gap-2">
          {Object.entries(SFONDI).map(([k, nome]) => (
            <button
              key={k}
              type="button"
              aria-pressed={a.sfondo === k}
              onClick={() => cambia({ sfondo: k })}
              className="flex min-w-0 flex-col text-center"
            >
              <span
                className={`relative block h-20 w-full overflow-hidden rounded-lg border-2 ${
                  a.sfondo === k ? 'border-nvg' : 'border-line'
                }`}
              >
                <Sfondo app={app} aspetto={{ ...a, sfondo: k }} piccolo />
              </span>
              <span
                className={`mt-1 block w-full text-[11px] leading-tight ${a.sfondo === k ? 'text-nvg' : 'text-muted'}`}
              >
                {nome}
              </span>
            </button>
          ))}
        </div>
      </section>

      {libero ? (
        <>
          <Colori
            titolo="Colore dello sfondo"
            valore={a.colore}
            vuoto="Come i messaggi"
            onScegli={(colore) => cambia({ colore })}
          />
          <section>
            <p className="titolo-sezione mb-2">Tema della chat</p>
            <div className="flex flex-wrap gap-2">
              {([null, 'scuro', 'chiaro'] as const).map((m) => (
                <button
                  key={m ?? 'app'}
                  type="button"
                  aria-pressed={a.modo === m}
                  className={scheda(a.modo === m)}
                  onClick={() => cambia({ modo: m })}
                >
                  {m === null ? 'Come il gestionale' : m === 'scuro' ? 'Scuro' : 'Chiaro'}
                </button>
              ))}
            </div>
          </section>
          <Colori
            titolo="Colore dei messaggi"
            valore={a.accento}
            vuoto="Come il gestionale"
            onScegli={(accento) => cambia({ accento })}
          />
        </>
      ) : (
        <p className="text-sm text-muted">
          Hai scelto un tema di accessibilità: i colori restano i suoi, così tutto si legge bene.
        </p>
      )}

      <PiedeFinestra>
        {errore && (
          <p role="alert" className="order-first w-full text-sm text-danger">
            {errore}
          </p>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={attende}
          onClick={async () => {
            setAttende(true);
            setErrore(null);
            try {
              for (const d of ['tutte', 'questa'] as const) {
                if (JSON.stringify(ora[d]) === JSON.stringify(prima[d])) continue;
                const e = await salvaAspettoChat(d === 'tutte' ? null : chat!.id, ora[d]);
                if (e.errore) return setErrore(e.errore);
              }
              setPrima(ora);
              mostraToast('Aspetto salvato.', 'ok');
              onSalvato?.(ora);
            } catch {
              setErrore('Niente rete: riprova fra poco.');
            } finally {
              setAttende(false);
            }
          }}
        >
          <Icona nome="salva" size={16} /> Salva
        </button>
      </PiedeFinestra>
    </div>
  );
}

function Colori({
  titolo,
  valore,
  vuoto,
  onScegli,
}: {
  titolo: string;
  valore: string | null;
  /** Cosa vuol dire non sceglierne uno. */
  vuoto: string;
  onScegli: (c: string | null) => void;
}) {
  const suo = !!valore && !ACCENTI_PRONTI.some((x) => x.colore === valore);
  const tondo = 'h-8 w-8 shrink-0 rounded-full border-2';
  return (
    <section>
      <p className="titolo-sezione mb-2">{titolo}</p>
      <button type="button" aria-pressed={!valore} className={scheda(!valore)} onClick={() => onScegli(null)}>
        {vuoto}
      </button>
      <div className="mt-2 flex flex-wrap gap-2">
        {ACCENTI_PRONTI.map((x) => (
          <button
            key={x.colore}
            type="button"
            aria-label={x.nome}
            title={x.nome}
            aria-pressed={valore === x.colore}
            onClick={() => onScegli(x.colore)}
            className={`${tondo} ${valore === x.colore ? 'border-ink' : 'border-transparent'}`}
            style={{ background: x.colore }}
          />
        ))}
        <label
          title="Un altro colore"
          className={`${tondo} relative cursor-pointer overflow-hidden focus-within:outline focus-within:outline-2 focus-within:outline-nvg ${
            suo ? 'border-ink' : 'border-transparent'
          }`}
          style={{ background: suo ? valore : 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}
        >
          <input
            type="color"
            aria-label={`${titolo}: un altro`}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            value={valore ?? '#4cff00'}
            onChange={(e) => daHex(e.target.value) && onScegli(e.target.value)}
          />
        </label>
      </div>
    </section>
  );
}
