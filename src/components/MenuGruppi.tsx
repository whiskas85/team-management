'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { mostraVoce } from '@/actions/preferiti';
import { VERSIONE } from '@/lib/versione';
import { Icona, type NomeIcona } from './Icona';
import { Logo } from './Logo';
import { ETICHETTA_GRUPPO, type VoceMenu } from './Nav';
import { useRicerca } from './Omnisearch';
import { ElencoPreferiti } from './Preferiti';
import { mostraToast } from './Toast';

/** L'icona di ogni gruppo nella colonna: una per gruppo, mai la stessa. */
const ICONA_GRUPPO: Record<string, NomeIcona> = {
  principale: 'dashboard',
  annunci: 'bacheca',
  sondaggi: 'commento',
  segnalazioni: 'scudo',
  mercatino: 'mercatino',
  regolamenti: 'regolamento',
  persone: 'operatori',
  amministrazione: 'tessera',
  segreteria: 'incassa',
  comando: 'squadra',
  sistema: 'impostazioni',
};

/**
 * Le voci con il loro «nascosta», che cambia sotto il dito e si corregge se il
 * server dice di no.
 */
export function useNascoste(voci: VoceMenu[]) {
  const [fatte, setFatte] = useState<Record<string, boolean>>({});
  // il menu è arrivato nuovo dal server: vale quello che dice lui
  useEffect(() => setFatte({}), [voci]);

  const conStato = useMemo(
    () => voci.map((v) => (v.href in fatte ? { ...v, nascosta: fatte[v.href] } : v)),
    [voci, fatte],
  );
  const commuta = async (v: VoceMenu) => {
    const nascondi = !v.nascosta;
    setFatte((f) => ({ ...f, [v.href]: nascondi }));
    const esito = await mostraVoce(v.href, !nascondi).catch(() => ({
      errore: 'Non sono riuscito a salvarlo: riprova.',
    }));
    if ('errore' in esito && esito.errore) {
      setFatte((f) => ({ ...f, [v.href]: !nascondi }));
      mostraToast(esito.errore, 'errore');
    }
  };
  return { conStato, commuta };
}

type Commuta = (v: VoceMenu) => void;

/** L'occhietto e la matita: cosa si vede, e cosa si vuole vedere. */
function Comandi({
  quanteNascoste,
  tutte,
  setTutte,
  modifica,
  setModifica,
}: {
  quanteNascoste: number;
  tutte: boolean;
  setTutte: (v: boolean) => void;
  modifica: boolean;
  setModifica: (v: boolean) => void;
}) {
  if (modifica)
    return (
      <button type="button" onClick={() => setModifica(false)} className="btn-primary btn-sm">
        Fatto
      </button>
    );
  const occhio = tutte
    ? 'Togli di mezzo le voci nascoste'
    : `Mostra anche le voci nascoste (${quanteNascoste})`;
  return (
    <span className="flex shrink-0 items-center gap-1">
      {quanteNascoste > 0 && (
        <button
          type="button"
          onClick={() => setTutte(!tutte)}
          aria-pressed={tutte}
          aria-label={occhio}
          title={occhio}
          className={`flex items-center gap-1.5 rounded-md p-2 text-xs ${
            tutte ? 'bg-nvg/15 text-nvg' : 'text-muted hover:text-ink'
          }`}
        >
          <Icona nome={tutte ? 'occhio' : 'occhioChiuso'} size={18} />
          <span className="num">{quanteNascoste}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setModifica(true)}
        aria-label="Scegli le voci del menu"
        title="Scegli le voci del menu"
        className="rounded-md p-2 text-muted hover:text-ink"
      >
        <Icona nome="modifica" size={18} />
      </button>
    </span>
  );
}

/**
 * Una voce in un riquadro. Nascosta, è tratteggiata, spenta e con l'occhio
 * barrato: si deve capire senza provare. Mentre si sceglie, toccarla la
 * nasconde o la rimette invece di aprirla.
 */
function Riquadro({
  voce: v,
  acceso,
  modifica,
  commuta,
  onVai,
  telefono,
}: {
  voce: VoceMenu;
  acceso: boolean;
  modifica: boolean;
  commuta: Commuta;
  onVai: () => void;
  telefono: boolean;
}) {
  const classi = `relative flex w-full items-center rounded-md border ${
    telefono
      ? 'h-full gap-2 px-3 py-3 text-sm'
      : 'h-full min-h-[92px] flex-col justify-center gap-2 rounded-xl px-2 py-3 text-center text-[13px] leading-tight transition-colors'
  } ${
    v.nascosta
      ? 'border-dashed border-line text-muted'
      : acceso
        ? 'border-nvg/40 bg-nvg/10 text-nvg'
        : 'border-line bg-surface2 text-ink hover:border-nvg/40'
  }`;
  const dentro = (
    <>
      <span className={v.nascosta || telefono ? '' : 'text-nvg'}>
        <Icona nome={v.icona} size={telefono ? 18 : 28} />
      </span>
      <span className={telefono ? 'min-w-0 flex-1 truncate text-left' : 'line-clamp-2 max-w-full'}>
        {v.label}
      </span>
      {!modifica && !!v.badge && (
        <span
          className={`num rounded-full bg-warn/20 px-1.5 py-0.5 text-[10px] text-warn ${
            telefono ? '' : 'absolute right-2 top-2'
          }`}
        >
          {v.badge}
        </span>
      )}
      {(modifica || v.nascosta) && (
        <span
          className={`${telefono ? '' : 'absolute left-2 top-2'} ${v.nascosta ? 'text-muted' : 'text-nvg'}`}
        >
          <Icona nome={v.nascosta ? 'occhioChiuso' : 'occhio'} size={16} />
          {v.nascosta && <span className="sr-only">nascosta</span>}
        </span>
      )}
    </>
  );
  return modifica ? (
    <button
      type="button"
      onClick={() => commuta(v)}
      aria-pressed={!v.nascosta}
      title={v.nascosta ? `Rimetti «${v.label}» nel menu` : `Nascondi «${v.label}» dal menu`}
      className={classi}
    >
      {dentro}
    </button>
  ) : (
    <Link href={v.href} onClick={onVai} className={classi}>
      {dentro}
    </Link>
  );
}

/** Le voci divise per gruppo, con l'occhietto e la matita. */
export function VociPerGruppo({
  voci,
  gruppi,
  acceso,
  onVai,
  commuta,
  telefono = false,
  testata,
}: {
  voci: VoceMenu[];
  gruppi: string[];
  acceso: string | null;
  onVai: () => void;
  commuta: Commuta;
  telefono?: boolean;
  /** Quello che sta a sinistra dei comandi: il nome del pannello. */
  testata?: ReactNode;
}) {
  const [tutte, setTutte] = useState(false);
  const [modifica, setModifica] = useState(false);
  const mie = voci.filter((v) => gruppi.includes(v.gruppo));
  const quanteNascoste = mie.filter((v) => v.nascosta).length;
  const uno = gruppi.length === 1;

  return (
    <>
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <div className="min-w-0">
          {testata}
          {modifica && (
            <p className="text-xs text-muted">Tocca una voce per nasconderla o rimetterla.</p>
          )}
        </div>
        <Comandi {...{ quanteNascoste, tutte, setTutte, modifica, setModifica }} />
      </div>
      {/* tutti i gruppi insieme: su due colonne, o quelli corti sprecano una riga */}
      <div className={telefono || uno ? '' : 'gap-8 lg:columns-2'}>
        {gruppi.map((g) => {
          const sue = mie.filter((v) => v.gruppo === g && (modifica || tutte || !v.nascosta));
          if (sue.length === 0) return null;
          return (
            <div key={g} className={telefono ? 'mb-4' : 'mb-6 break-inside-avoid'}>
              {!uno && <p className="titolo-sezione pb-2">{ETICHETTA_GRUPPO[g]}</p>}
              <div
                className={
                  telefono
                    ? 'grid grid-cols-2 gap-2'
                    : uno
                      ? 'grid grid-cols-3 gap-2.5'
                      : 'grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5'
                }
              >
                {sue.map((v) => (
                  <Riquadro
                    key={v.href}
                    voce={v}
                    acceso={acceso === v.href}
                    {...{ modifica, commuta, onVai, telefono }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!modifica && !tutte && mie.length > 0 && quanteNascoste === mie.length && (
        <p className="text-sm text-muted">Qui le voci sono tutte nascoste: l’occhio le mostra.</p>
      )}
    </>
  );
}

const TUTTO = 'tutto';
const PREFERITI = 'preferiti';

/**
 * Il menu del computer: una colonna stretta con i gruppi, e accanto il pannello
 * con le voci in grande.
 *
 * Aperto, il cursore è già nella ricerca: si preme e si scrive, come nel menu
 * Start. Cerca fra tutte le voci, non solo in quelle del gruppo aperto, e anche
 * fra le nascoste. Si chiude con Esc, cliccando fuori o scegliendo una voce.
 */
export function BarraGruppi({
  voci,
  gruppi,
  preferite,
  acceso,
  marchio,
  commuta,
}: {
  voci: VoceMenu[];
  gruppi: string[];
  preferite: VoceMenu[];
  acceso: string | null;
  marchio: { nomeGestionale: string; motto: string; logoUrl: string };
  commuta: Commuta;
}) {
  const [aperto, setAperto] = useState<string | null>(null);
  const pathname = usePathname();
  useEffect(() => setAperto(null), [pathname]);

  useEffect(() => {
    if (!aperto) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAperto(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aperto]);

  const gruppoAcceso = voci.find((v) => v.href === acceso)?.gruppo;
  const visibili = (g: string) => voci.filter((v) => v.gruppo === g && !v.nascosta);

  const porta = (
    chiave: string,
    nome: string,
    icona: NomeIcona,
    extra: { numero?: number; voci?: VoceMenu[]; giro?: string } = {},
  ) => {
    const qui = aperto ? aperto === chiave : gruppoAcceso === chiave;
    return (
      <li key={chiave}>
        <button
          type="button"
          onClick={() => setAperto(aperto === chiave ? null : chiave)}
          aria-expanded={aperto === chiave}
          data-giro={extra.giro}
          data-voci={extra.voci?.map((v) => v.href).join(' ')}
          className={`relative flex w-full flex-col items-center gap-1 rounded-lg px-0.5 py-1.5 text-[10.5px] leading-tight transition-colors ${
            qui ? 'bg-nvg/10 text-nvg' : 'text-ink/80 hover:bg-surface2 hover:text-ink'
          }`}
        >
          <Icona nome={icona} size={21} />
          {nome}
          {!!extra.numero && (
            <span className="num absolute right-3 top-1 min-w-[15px] rounded-full bg-warn px-1 text-center text-[9px] font-semibold leading-[15px] text-bg">
              {extra.numero}
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <>
      <aside
        data-giro="menu"
        className="fixed inset-y-0 left-0 z-[45] hidden w-[104px] flex-col border-r border-line bg-surface md:flex"
      >
        <Link
          href="/dashboard"
          title={marchio.nomeGestionale}
          className="flex flex-col items-center gap-1 pb-2 pt-3"
        >
          <Logo size={48} src={marchio.logoUrl} />
          <span className="rounded border border-nvg/40 bg-nvg/10 px-1 text-[9px] font-semibold leading-[13px] text-nvg">
            v{VERSIONE}
          </span>
        </Link>
        <nav className="flex-1 overflow-y-auto px-2 pb-3 [scrollbar-width:none]">
          <ul className="space-y-0.5">
            {porta(TUTTO, 'Tutto', 'menu', { giro: 'apri-menu' })}
            {preferite.length > 0 && porta(PREFERITI, 'Preferiti', 'titolare')}
            {gruppi
              .filter((g) => visibili(g).length > 0)
              .map((g) =>
                porta(g, ETICHETTA_GRUPPO[g], ICONA_GRUPPO[g], {
                  voci: visibili(g),
                  // le voci riepilogo ripetono i numeri delle altre
                  numero: visibili(g).reduce((t, v) => t + (v.riepilogo ? 0 : (v.badge ?? 0)), 0),
                }),
              )}
          </ul>
        </nav>
      </aside>

      {aperto && (
        <>
          <div
            aria-hidden
            onClick={() => setAperto(null)}
            className="fixed inset-0 z-[44] hidden bg-black/40 md:block"
          />
          <Pannello
            key={aperto}
            voci={voci}
            gruppi={aperto === TUTTO ? gruppi : aperto === PREFERITI ? [] : [aperto]}
            titolo={
              aperto === TUTTO
                ? marchio.nomeGestionale
                : aperto === PREFERITI
                  ? 'Preferiti'
                  : ETICHETTA_GRUPPO[aperto]
            }
            preferite={aperto === PREFERITI ? preferite : undefined}
            largo={aperto === TUTTO}
            acceso={acceso}
            commuta={commuta}
            chiudi={() => setAperto(null)}
          />
        </>
      )}
    </>
  );
}

function Pannello({
  voci,
  gruppi,
  titolo,
  preferite,
  largo,
  acceso,
  commuta,
  chiudi,
}: {
  voci: VoceMenu[];
  gruppi: string[];
  titolo: string;
  preferite?: VoceMenu[];
  largo: boolean;
  acceso: string | null;
  commuta: Commuta;
  chiudi: () => void;
}) {
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [testo, setTesto] = useState('');
  const [scelto, setScelto] = useState(0);
  const { risultati, cercando } = useRicerca(voci, testo);
  const cerca = testo.trim() !== '';

  useEffect(() => campo.current?.focus(), []);

  const vai = (href?: string) => {
    if (!href) return;
    chiudi();
    router.push(href);
  };

  return (
    <div
      role="dialog"
      aria-label={`Menu: ${titolo}`}
      className={`fixed inset-y-0 left-[104px] z-[45] hidden flex-col border-r border-line bg-surface shadow-2xl shadow-black/60 md:flex ${
        largo ? 'w-[min(1080px,calc(100vw-104px))]' : 'w-[min(440px,calc(100vw-104px))]'
      }`}
    >
      <div className="relative px-6 pb-4 pt-5">
        <span className="pointer-events-none absolute left-9 top-5 flex h-11 items-center text-muted">
          <Icona nome="cerca" size={17} />
        </span>
        <input
          ref={campo}
          value={testo}
          onChange={(e) => {
            setTesto(e.target.value);
            setScelto(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setScelto((s) => Math.max(0, Math.min(s + 1, risultati.length - 1)));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setScelto((s) => Math.max(s - 1, 0));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (cerca) vai(risultati[scelto]?.href);
            }
          }}
          placeholder="Cerca una pagina, una persona, un’attività…"
          aria-label="Cerca nel menu"
          className="input h-11 w-full pl-10 text-sm"
        />
      </div>
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        {cerca ? (
          risultati.length === 0 ? (
            <p className="text-sm text-muted">
              {cercando ? 'Sto cercando…' : 'Niente con questo nome.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {risultati.map((r, i) => (
                <li key={r.href}>
                  <Link
                    href={r.href}
                    onClick={chiudi}
                    onMouseEnter={() => setScelto(i)}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-3 text-sm ${
                      r.nascosta ? 'border-dashed border-line' : 'border-transparent'
                    } ${i === scelto ? 'bg-nvg/10 text-nvg' : r.nascosta ? 'text-muted' : 'text-ink'}`}
                  >
                    <Icona nome={r.icona} size={20} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{r.titolo}</span>
                      {r.dettaglio && (
                        <span className="block truncate text-[11px] text-muted">{r.dettaglio}</span>
                      )}
                    </span>
                    {r.nascosta && (
                      <span className="flex items-center gap-1 text-[11px] text-muted">
                        <Icona nome="occhioChiuso" size={14} /> nascosta
                      </span>
                    )}
                    <span className="shrink-0 text-[10px] uppercase tracking-[0.06em] text-muted">
                      {ETICHETTA_GRUPPO[r.gruppo] ?? r.gruppo}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : preferite ? (
          <>
            <h2 className="mb-3 text-lg font-semibold">{titolo}</h2>
            <ElencoPreferiti
              voci={preferite}
              acceso={acceso}
              onVai={chiudi}
              riga={(v, { attivo, presa }) => (
                <span
                  className={`mb-1.5 flex items-center gap-3 rounded-xl border px-4 py-3.5 text-sm ${
                    presa
                      ? 'border-nvg bg-nvg/20 text-nvg shadow-lg'
                      : attivo
                        ? 'border-nvg/40 bg-nvg/10 text-nvg'
                        : 'border-line bg-surface2 text-ink hover:border-nvg/40'
                  }`}
                >
                  <span className="text-nvg">
                    <Icona nome={v.icona} size={22} />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{v.label}</span>
                  {!!v.badge && (
                    <span className="num rounded-full bg-warn/20 px-1.5 py-0.5 text-[10px] text-warn">
                      {v.badge}
                    </span>
                  )}
                </span>
              )}
            />
            <p className="pt-1 text-[11px] text-muted">Tieni premuto per riordinarli</p>
          </>
        ) : (
          <VociPerGruppo
            voci={voci}
            gruppi={gruppi}
            acceso={acceso}
            onVai={chiudi}
            commuta={commuta}
            testata={<h2 className="truncate text-lg font-semibold">{titolo}</h2>}
          />
        )}
      </div>
    </div>
  );
}
