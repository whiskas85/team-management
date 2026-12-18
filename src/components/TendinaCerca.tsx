'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

/**
 * La tendina con la ricerca: al posto di ogni `<select>` che non sia di
 * pochissime voci.
 *
 * Chiusa sembra una casella come le altre, col valore scelto. Toccata apre un
 * pannello con la ricerca in cima (il cursore è già lì: si scrivono tre lettere)
 * e sotto l'elenco filtrato, coi gruppi se ci sono. Si sceglie toccando, o con
 * le frecce e Invio; Esc chiude. Cerca anche senza accenti e in mezzo alle
 * parole: «decima» trova «Decima Gladio», «alba» trova «101^ Alba Softair».
 *
 * Con poche voci (POCHE o meno) resta il `<select>` di sempre: lì una ricerca
 * è solo un passaggio in più.
 *
 * Nel modulo il valore va come campo nascosto (`name`), come un select. Il
 * pannello sta sopra a tutto (anche alle finestre) e si apre sotto la casella,
 * o sopra se sotto non c'è posto.
 */

export type Opzione = {
  valore: string;
  etichetta: string;
  /** Il titoletto del gruppo, come un `<optgroup>`. */
  gruppo?: string;
  /** Una riga piccola sotto, che conta anche nella ricerca. */
  sotto?: string | null;
  /** Un pallino colorato davanti (un colore CSS), es. la tinta di una tipologia. */
  colore?: string | null;
  disabilitata?: boolean;
};

/** Il pallino del colore davanti all'etichetta. */
const Pallino = ({ colore }: { colore?: string | null }) =>
  colore ? (
    <span
      aria-hidden
      className="mr-2 inline-block h-2.5 w-2.5 shrink-0 rounded-full align-middle"
      style={{ background: colore }}
    />
  ) : null;

const POCHE = 7;

const pulisci = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function TendinaCerca({
  name,
  opzioni,
  defaultValue = '',
  value,
  onChange,
  vuota,
  segnaposto = 'Scegli…',
  cerca = 'Cerca…',
  required = false,
  disabled = false,
  className = '',
  id,
  'aria-label': ariaLabel,
  sempre = false,
}: {
  name?: string;
  opzioni: Opzione[];
  defaultValue?: string;
  /** Per chi la comanda da fuori (controllata). */
  value?: string;
  onChange?: (valore: string) => void;
  /** La voce «nessuno» in cima (es. «— nessuno —»), che vale ''. */
  vuota?: string;
  /** Il testo quando non c'è niente di scelto e non c'è `vuota`. */
  segnaposto?: string;
  /** Il segnaposto della ricerca. */
  cerca?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  'aria-label'?: string;
  /** La ricerca anche con poche voci. */
  sempre?: boolean;
}) {
  const [interno, setInterno] = useState(defaultValue);
  const scelto = value ?? interno;
  const scegli = useCallback(
    (v: string) => {
      if (value === undefined) setInterno(v);
      onChange?.(v);
    },
    [value, onChange],
  );

  const tutte: Opzione[] = useMemo(
    () => (vuota !== undefined ? [{ valore: '', etichetta: vuota }, ...opzioni] : opzioni),
    [opzioni, vuota],
  );

  // poche voci: il select di sempre
  if (!sempre && opzioni.length <= POCHE) {
    const gruppi = raggruppa(tutte);
    return (
      <select
        name={name}
        id={id}
        aria-label={ariaLabel}
        required={required}
        disabled={disabled}
        className={`input ${className}`}
        {...(value !== undefined
          ? { value, onChange: (e) => scegli(e.target.value) }
          : { defaultValue, onChange: (e) => scegli(e.target.value) })}
      >
        {vuota === undefined && !opzioni.some((o) => o.valore === defaultValue) && (
          <option value="">{segnaposto}</option>
        )}
        {gruppi.map(([g, voci]) => {
          const righe = voci.map((o) => (
            <option key={o.valore} value={o.valore} disabled={o.disabilitata}>
              {o.etichetta}
            </option>
          ));
          return g ? (
            <optgroup key={g} label={g}>
              {righe}
            </optgroup>
          ) : (
            righe
          );
        })}
      </select>
    );
  }

  return (
    <ConRicerca
      name={name}
      tutte={tutte}
      scelto={scelto}
      scegli={scegli}
      segnaposto={segnaposto}
      cerca={cerca}
      required={required}
      disabled={disabled}
      className={className}
      id={id}
      ariaLabel={ariaLabel}
    />
  );
}

function raggruppa(opzioni: Opzione[]): [string, Opzione[]][] {
  const out: [string, Opzione[]][] = [];
  for (const o of opzioni) {
    const g = o.gruppo ?? '';
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo[0] === g) ultimo[1].push(o);
    else out.push([g, [o]]);
  }
  return out;
}

function ConRicerca({
  name,
  tutte,
  scelto,
  scegli,
  segnaposto,
  cerca,
  required,
  disabled,
  className,
  id,
  ariaLabel,
}: {
  name?: string;
  tutte: Opzione[];
  scelto: string;
  scegli: (v: string) => void;
  segnaposto: string;
  cerca: string;
  required: boolean;
  disabled: boolean;
  className: string;
  id?: string;
  ariaLabel?: string;
}) {
  const [aperta, setAperta] = useState(false);
  const [testo, setTesto] = useState('');
  const [attiva, setAttiva] = useState(0);
  const casella = useRef<HTMLButtonElement>(null);
  const nascosto = useRef<HTMLInputElement>(null);
  const idElenco = useId();

  const corrente = tutte.find((o) => o.valore === scelto);

  const visibili = useMemo(() => {
    const t = pulisci(testo.trim());
    if (!t) return tutte;
    const parole = t.split(/\s+/);
    return tutte.filter((o) => {
      const dove = pulisci(`${o.etichetta} ${o.sotto ?? ''} ${o.gruppo ?? ''}`);
      return parole.every((p) => dove.includes(p));
    });
  }, [tutte, testo]);
  const sceglibili = visibili.filter((o) => !o.disabilitata);

  const apri = () => {
    if (disabled) return;
    setTesto('');
    setAperta(true);
  };
  const chiudi = useCallback((rimettiFuoco = true) => {
    setAperta(false);
    if (rimettiFuoco) casella.current?.focus();
  }, []);

  useEffect(() => {
    if (!aperta) return;
    const i = sceglibili.findIndex((o) => o.valore === scelto);
    setAttiva(Math.max(0, i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aperta, testo]);

  // il campo nascosto è obbligatorio come un select: il browser lo dice sulla
  // casella visibile
  useEffect(() => {
    const n = nascosto.current;
    if (!n) return;
    n.setCustomValidity(required && !scelto ? 'Scegli una voce dell’elenco.' : '');
  }, [required, scelto]);

  const conferma = (o: Opzione | undefined) => {
    if (!o || o.disabilitata) return;
    scegli(o.valore);
    chiudi();
  };

  return (
    <>
      <input
        ref={nascosto}
        type="text"
        tabIndex={-1}
        aria-hidden
        name={name}
        value={scelto}
        required={required}
        onChange={() => {}}
        onInvalid={() => casella.current?.focus()}
        className="pointer-events-none absolute h-0 w-0 opacity-0"
      />
      <button
        ref={casella}
        type="button"
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={aperta}
        onClick={() => (aperta ? chiudi() : apri())}
        onKeyDown={(e) => {
          if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key) && !aperta) {
            e.preventDefault();
            apri();
          } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !aperta) {
            // si comincia a scrivere sulla casella chiusa: si apre e si cerca
            e.preventDefault();
            setTesto(e.key);
            setAperta(true);
          }
        }}
        className={`input flex items-center justify-between gap-2 text-left disabled:opacity-50 ${className}`}
      >
        <span className={`min-w-0 truncate ${corrente ? '' : 'text-muted/80'}`}>
          {corrente ? (
            <>
              <Pallino colore={corrente.colore} />
              {corrente.etichetta}
            </>
          ) : (
            segnaposto
          )}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 20 20"
          className={`h-4 w-4 shrink-0 text-muted transition-transform ${aperta ? 'rotate-180' : ''}`}
        >
          <path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      {aperta && (
        <Pannello ancora={casella} onChiudi={() => chiudi(false)}>
          <input
            autoFocus
            type="search"
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            placeholder={cerca}
            aria-controls={idElenco}
            aria-activedescendant={sceglibili[attiva] ? `${idElenco}-${attiva}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setAttiva((a) => Math.min(sceglibili.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setAttiva((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                conferma(sceglibili[attiva]);
              } else if (e.key === 'Escape') {
                // chiude il pannello, non la finestra che lo contiene
                e.preventDefault();
                e.stopPropagation();
                chiudi();
              } else if (e.key === 'Tab') {
                chiudi(false);
              }
            }}
            className="input mb-1"
          />
          <ul id={idElenco} role="listbox" className="min-h-0 flex-1 overflow-y-auto">
            {visibili.length === 0 && (
              <li className="px-3 py-3 text-sm text-muted">Nessuna voce con «{testo}».</li>
            )}
            {raggruppa(visibili).map(([g, voci]) => (
              <li key={g || '-'}>
                {g && (
                  <p className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                    {g}
                  </p>
                )}
                <ul>
                  {voci.map((o) => {
                    const i = sceglibili.indexOf(o);
                    const sua = o.valore === scelto;
                    return (
                      <li
                        key={o.valore}
                        id={i >= 0 ? `${idElenco}-${i}` : undefined}
                        role="option"
                        aria-selected={sua}
                        aria-disabled={o.disabilitata}
                        onMouseEnter={() => i >= 0 && setAttiva(i)}
                        // il tocco sceglie prima che la ricerca perda il fuoco
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => conferma(o)}
                        ref={(el) => {
                          if (el && i === attiva) el.scrollIntoView({ block: 'nearest' });
                        }}
                        className={`cursor-pointer rounded-md px-3 py-2 text-sm ${
                          o.disabilitata
                            ? 'cursor-default opacity-40'
                            : i === attiva
                              ? 'bg-surface2'
                              : ''
                        } ${sua ? 'font-medium text-nvg' : 'text-ink'}`}
                      >
                        <span className="break-words">
                          <Pallino colore={o.colore} />
                          {o.etichetta}
                        </span>
                        {o.sotto && (
                          <span className="block text-[11px] font-normal text-muted">
                            {o.sotto}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </Pannello>
      )}
    </>
  );
}

const ALTEZZA = 340;

/** Il pannello sotto (o sopra) la casella, sopra a tutto, largo come lei. */
function Pannello({
  ancora,
  onChiudi,
  children,
}: {
  ancora: React.RefObject<HTMLButtonElement | null>;
  onChiudi: () => void;
  children: ReactNode;
}) {
  const riquadro = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; alta: number }>();

  const misura = useCallback(() => {
    const a = ancora.current?.getBoundingClientRect();
    if (!a) return;
    const sotto = window.innerHeight - a.bottom - 8;
    const sopra = a.top - 8;
    const giu = sotto >= Math.min(ALTEZZA, 220) || sotto >= sopra;
    const alta = Math.max(160, Math.min(ALTEZZA, giu ? sotto : sopra));
    const width = Math.max(a.width, 240);
    const left = Math.min(Math.max(8, a.left), window.innerWidth - width - 8);
    setPos({ top: giu ? a.bottom + 4 : a.top - 4 - alta, left, width, alta });
  }, [ancora]);
  useLayoutEffect(misura, [misura]);

  useEffect(() => {
    const fuori = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!riquadro.current?.contains(t) && !ancora.current?.contains(t)) onChiudi();
    };
    // la finestra che scorre si porta dietro la casella: il pannello la segue.
    // Lo scorrere dell'elenco dentro il pannello non conta
    const scorre = (e: Event) => {
      if (!riquadro.current?.contains(e.target as Node)) misura();
    };
    document.addEventListener('pointerdown', fuori);
    window.addEventListener('scroll', scorre, true);
    window.addEventListener('resize', misura);
    return () => {
      document.removeEventListener('pointerdown', fuori);
      window.removeEventListener('scroll', scorre, true);
      window.removeEventListener('resize', misura);
    };
  }, [ancora, onChiudi, misura]);

  return createPortal(
    <div
      ref={riquadro}
      style={{
        top: pos?.top ?? -9999,
        left: pos?.left ?? 0,
        width: pos?.width,
        height: pos?.alta,
      }}
      className="fixed z-[80] flex flex-col rounded-xl border border-line bg-surface p-1.5 shadow-2xl"
    >
      {children}
    </div>,
    document.body,
  );
}
