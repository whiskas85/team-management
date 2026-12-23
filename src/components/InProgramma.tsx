'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { passaFiltri, type DatiFiltro } from '@/lib/filtri-calendario';
import { useFiltriCalendario } from './FiltriCalendario';
import { Icona } from './Icona';
import { TestataFissa } from './TestataFissa';

export type VoceInProgramma = {
  id: string;
  /** L'anno dell'inizio, letto sull'ora di qui. */
  anno: number;
  /** Il mese dell'inizio, da 0 (gennaio) a 11. */
  mese: number;
  /** Il giorno, come si legge accanto al mese mentre si scorre: «sab 27». */
  giorno: string;
  /** Stato, per chi e tipologia: quello che guardano i filtri. */
  filtri: DatiFiltro;
  /** Tutto il testo in cui si cerca, già messo insieme dal server. */
  cerca: string;
  /** La card, disegnata dal server come sempre. */
  card: ReactNode;
  /** Cominciata e non ancora chiusa: sta fra le correnti, sopra ai mesi. */
  fase?: 'in corso' | 'terminata' | null;
};

/** Minuscole e senza accenti: «Città» e «citta» sono la stessa ricerca. */
const normalizza = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Il nome del mese, con l'anno solo se non è quello in corso. */
const nomeMese = (anno: number, mese: number, annoCorrente: number) => {
  const nome = new Date(anno, mese, 1).toLocaleDateString('it-IT', { month: 'long' });
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${anno === annoCorrente ? '' : ` ${anno}`}`;
};

/** Come si chiama un mese rispetto a quello in corso. */
const quando = (chiave: number, corrente: number) =>
  chiave === corrente ? 'questo mese' : chiave === corrente + 1 ? 'il mese prossimo' : null;

/**
 * Le attività in programma, con la ricerca e divise per mese.
 *
 * Le card le disegna il server, come prima: qui arrivano già fatte, con i
 * pulsanti per rispondere e quelli di gestione dentro. Questo componente
 * decide soltanto quali mostrare e sotto quale anno, e lo fa nel browser —
 * filtrare mentre si scrive non deve ricaricare la pagina a ogni lettera.
 *
 * **Divise per mese**, prima quello in corso: chi scorre sa cosa c'è questo
 * mese e cosa il prossimo, senza leggere le date una a una. L'anno si scrive
 * solo quando non è quello in corso, così gennaio prossimo non si confonde
 * con quello passato. Le correnti restano un gruppo solo in cima, e le
 * passate stanno nello storico. **La ricerca** guarda titolo, tipologia, campo e data scritta
 * per esteso, con tutte le parole in qualsiasi ordine: «k9 ottobre» trova il
 * corso di ottobre. Se non trova niente lo dice, invece di lasciare la pagina
 * vuota come se non ci fosse nulla in programma.
 */
export function InProgramma({
  voci,
  annoCorrente,
  meseCorrente,
}: {
  voci: VoceInProgramma[];
  annoCorrente: number;
  meseCorrente: number;
}) {
  const [q, setQ] = useState('');

  // il testo di ogni voce si prepara una volta sola, non a ogni lettera
  const preparate = useMemo(() => voci.map((v) => ({ ...v, testo: normalizza(v.cerca) })), [voci]);

  // i filtri (bozze, per la squadra, PLR…) stanno nell'indirizzo: qui si leggono
  const filtri = useFiltriCalendario();
  const firma = JSON.stringify(filtri);
  const trovate = useMemo(() => {
    const parole = normalizza(q).split(/\s+/).filter(Boolean);
    return preparate.filter(
      (v) => passaFiltri(v.filtri, filtri) && parole.every((p) => v.testo.includes(p)),
    );
    // `filtri` è nuovo a ogni disegno: cambia davvero solo quando cambia la firma
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preparate, q, firma]);

  // Le correnti — in corso, o finite e ancora da chiudere — stanno sopra a
  // tutto e fuori dai mesi: sono quelle su cui c'è da fare qualcosa adesso,
  // e una giornata finita resta lì a ricordare che va chiusa.
  const [correnti, resto] = useMemo(
    () => [trovate.filter((v) => v.fase), trovate.filter((v) => !v.fase)],
    [trovate],
  );

  // Quelle che verranno, mese per mese: la chiave è anno*12+mese, così
  // dicembre e il gennaio dopo stanno in fila
  const mesi = useMemo(() => {
    const perMese = new Map<number, typeof resto>();
    for (const v of resto) {
      const chiave = v.anno * 12 + v.mese;
      perMese.set(chiave, [...(perMese.get(chiave) ?? []), v]);
    }
    return [...perMese.entries()].sort(([a], [b]) => a - b);
  }, [resto]);
  const adesso = annoCorrente * 12 + meseCorrente;

  const cercando = q.trim() !== '';

  // Mentre si scorre, accanto al mese fermo in cima si legge il giorno
  // dell'attività che sta passando lì sotto: si sa sempre dove si è arrivati
  const elenco = useRef<HTMLDivElement>(null);
  const [inVista, setInVista] = useState<{ sezione: string; giorno: string } | null>(null);
  useEffect(() => {
    const guarda = () => {
      const radice = elenco.current;
      if (!radice) return;
      let trovato: { sezione: string; giorno: string } | null = null;
      for (const sez of radice.querySelectorAll<HTMLElement>('[data-sezione]')) {
        const testa = sez.querySelector<HTMLElement>('[data-testata-fissa]');
        if (!testa) continue;
        const r = testa.getBoundingClientRect();
        // la testata è attaccata in cima solo se sta al suo posto fisso e la
        // sezione è già cominciata più su
        const fermo = parseFloat(testa.style.top || '0');
        const sezTop = sez.getBoundingClientRect().top;
        if (!(r.top <= fermo + 1 && sezTop < r.top - 1)) continue;
        const card = [...sez.querySelectorAll<HTMLElement>('[data-giorno]')].find(
          // la card che si sta leggendo, non quella di sopra che sporge ancora
          // di qualche pixel sotto la testata
          (c) => c.getBoundingClientRect().bottom > r.bottom + 90,
        );
        if (card) trovato = { sezione: sez.dataset.sezione!, giorno: card.dataset.giorno! };
      }
      setInVista((p) =>
        p?.sezione === trovato?.sezione && p?.giorno === trovato?.giorno ? p : trovato,
      );
    };
    guarda();
    window.addEventListener('scroll', guarda, { passive: true });
    window.addEventListener('resize', guarda);
    return () => {
      window.removeEventListener('scroll', guarda);
      window.removeEventListener('resize', guarda);
    };
  }, [mesi, correnti]);

  /** Il giorno in vista, se la testata di questa sezione è ferma in cima. */
  const giornoQui = (sezione: string) =>
    inVista?.sezione === sezione ? (
      <span className="num shrink-0 rounded-full border border-nvg/40 bg-nvg/10 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-nvg">
        {inVista.giorno}
      </span>
    ) : null;

  return (
    <div ref={elenco} className="space-y-6">
      <div>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <Icona nome="cerca" size={16} />
          </span>
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQ('');
            }}
            className="input pl-9 pr-9"
            placeholder="Cerca per titolo, tipologia, campo o data…"
            aria-label="Cerca fra le attività in programma"
            autoComplete="off"
          />
          {cercando && (
            <button
              type="button"
              onClick={() => setQ('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-1.5 text-lg leading-none text-muted transition-colors hover:text-ink"
              aria-label="Cancella la ricerca"
            >
              ×
            </button>
          )}
        </div>
        {cercando && trovate.length > 0 && (
          <p className="num mt-1.5 text-xs text-muted">
            {trovate.length} di {voci.length}
          </p>
        )}
      </div>

      {correnti.length > 0 && (
        <section data-sezione="correnti">
          <TestataFissa>
            <h2 className="titolo-sezione flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">
                <span className="text-warn">Correnti</span> · in corso o da chiudere{' '}
                <span className="num">
                  · {correnti.length === 1 ? '1 attività' : `${correnti.length} attività`}
                </span>
              </span>
              {giornoQui('correnti')}
            </h2>
          </TestataFissa>
          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {correnti.map((v) => (
              <div key={v.id} data-giorno={v.giorno} className="min-w-0">
                {v.card}
              </div>
            ))}
          </div>
        </section>
      )}

      {mesi.length === 0 && correnti.length === 0 ? (
        // senza ricerca, che non c'è niente lo dicono già i filtri qui sopra
        !cercando ? null : (
          <div className="rounded-lg border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
            Nessuna attività in programma corrisponde a «{q.trim()}».{' '}
            <button type="button" onClick={() => setQ('')} className="text-nvg hover:underline">
              Cancella la ricerca
            </button>
          </div>
        )
      ) : (
        mesi.map(([chiave, delMese]) => (
          <section key={chiave} data-sezione={String(chiave)}>
            {/* il mese resta fermo in cima finché si scorrono le sue attività;
                arriva il mese dopo e lo spinge via */}
            <TestataFissa>
              <h2 className="titolo-sezione flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">
                  <span className={chiave === adesso ? 'text-nvg' : 'text-ink'}>
                    {nomeMese(Math.floor(chiave / 12), chiave % 12, annoCorrente)}
                  </span>
                  {quando(chiave, adesso) && ` · ${quando(chiave, adesso)}`}{' '}
                  <span className="num">
                    · {delMese.length === 1 ? '1 attività' : `${delMese.length} attività`}
                  </span>
                </span>
                {giornoQui(String(chiave))}
              </h2>
            </TestataFissa>
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {delMese.map((v) => (
                <div key={v.id} data-giorno={v.giorno} className="min-w-0">
                  {v.card}
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
