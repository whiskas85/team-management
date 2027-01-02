'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { schedaRapida, type SchedaRapida } from '@/actions/persona';
import { iniziali } from '@/lib/format';
import { AzioniContatto } from './AzioniContatto';
import { BadgeRuolo } from './BadgeRuolo';
import { Badge } from './ui';
import { Icona } from './Icona';

/**
 * Una persona dove compare il suo nome: l'avatar, il nome, e la scheda rapida.
 *
 * Passandoci sopra col mouse (o toccando l'avatar sul telefono) si apre una
 * finestrella come quella del chip in alto a destra: foto, callsign e nome,
 * stato e ruoli, e i recapiti per chiamare, scrivere su WhatsApp o mandare una
 * mail, se chi guarda li può vedere (actions/persona). La scheda si chiede al
 * server solo quando si apre, e una volta sola per pagina.
 *
 * Il nome resta un link alla scheda completa quando c'è `href`; senza, anche
 * toccare il nome apre la scheda rapida.
 */

type Dati = {
  id: string;
  nome: string;
  cognome: string;
  callsign?: string | null;
  /** Ha una foto: se non si sa (undefined) la si prova, e senza restano le iniziali. */
  foto?: boolean | null;
  /** Le iniziali già decise da chi chiama (es. quelle del callsign). */
  iniziali?: string;
};

const schede = new Map<string, Promise<SchedaRapida | null>>();
const carica = (id: string) => {
  if (!schede.has(id))
    schede.set(
      id,
      schedaRapida(id).catch(() => null),
    );
  return schede.get(id)!;
};

const DIM = {
  xs: 'h-5 w-5 text-[8px]',
  sm: 'h-6 w-6 text-[9px]',
  md: 'h-8 w-8 text-[11px]',
  base: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 text-3xl',
} as const;

/** L'avatar: la foto se c'è, altrimenti le iniziali. */
export function AvatarPersona({
  persona: p,
  size = 'sm',
}: {
  persona: Dati;
  size?: keyof typeof DIM;
}) {
  const [senza, setSenza] = useState(p.foto === false);
  useEffect(() => setSenza(p.foto === false), [p.foto, p.id]);
  const dim = DIM[size];
  if (!senza) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/foto/${p.id}${size === 'xl' ? '' : '?mini=1'}`}
        alt=""
        loading="lazy"
        onError={() => setSenza(true)}
        className={`${dim} shrink-0 rounded-full border border-nvg/30 object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${dim} inline-flex shrink-0 items-center justify-center rounded-full border border-nvg/30 bg-nvg/10 font-semibold leading-none text-nvg`}
    >
      {p.iniziali ?? iniziali(p.nome, p.cognome)}
    </span>
  );
}

export function Persona({
  persona: p,
  href,
  size = 'sm',
  children,
  className = '',
  soloAvatar = false,
}: {
  persona: Dati;
  /** La scheda completa: il nome ci porta. Senza, il nome apre la scheda rapida. */
  href?: string | null;
  size?: keyof typeof DIM;
  /** Il testo al posto del nome (es. «te», o nome e callsign insieme). */
  children?: ReactNode;
  className?: string;
  /** Solo l'avatar, per le righe strette: il nome sta già accanto. */
  soloAvatar?: boolean;
}) {
  const [aperta, setAperta] = useState(false);
  const ancora = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const nome = children ?? (p.callsign || `${p.nome} ${p.cognome}`.trim());

  const apri = useCallback(() => {
    clearTimeout(timer.current);
    setAperta(true);
  }, []);
  const chiudiPresto = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAperta(false), 180);
  }, []);
  // il mouse che passa: si apre dopo un attimo, così scorrere un elenco non
  // fa lampeggiare schede a ogni riga
  const sopra = useCallback(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAperta(true), 350);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const tocca = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(timer.current);
    setAperta((v) => !v);
  };

  return (
    <span
      ref={ancora}
      className={`inline-flex min-w-0 max-w-full items-center gap-1.5 align-middle ${className}`}
      onMouseEnter={sopra}
      onMouseLeave={chiudiPresto}
    >
      <button
        type="button"
        onClick={tocca}
        aria-label={`Scheda di ${p.callsign || `${p.nome} ${p.cognome}`}`}
        aria-expanded={aperta}
        className="shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-nvg"
      >
        <AvatarPersona persona={p} size={size} />
      </button>
      {!soloAvatar &&
        (href ? (
          <Link href={href} className="min-w-0 break-words hover:text-nvg">
            {nome}
          </Link>
        ) : (
          <button
            type="button"
            onClick={tocca}
            className="min-w-0 break-words text-left hover:text-nvg"
          >
            {nome}
          </button>
        ))}
      {aperta && (
        <SchedaFluttuante
          persona={p}
          ancora={ancora}
          onChiudi={() => setAperta(false)}
          onDentro={apri}
          onFuori={chiudiPresto}
        />
      )}
    </span>
  );
}

const LARGA = 288;

function SchedaFluttuante({
  persona: p,
  ancora,
  onChiudi,
  onDentro,
  onFuori,
}: {
  persona: Dati;
  ancora: React.RefObject<HTMLSpanElement | null>;
  onChiudi: () => void;
  onDentro: () => void;
  onFuori: () => void;
}) {
  const [scheda, setScheda] = useState<SchedaRapida | null | undefined>(undefined);
  const [pos, setPos] = useState<{ top: number; left: number; sopra: boolean } | null>(null);
  const riquadro = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    carica(p.id).then((s) => vivo && setScheda(s));
    return () => {
      vivo = false;
    };
  }, [p.id]);

  // sotto il nome, o sopra se sotto non c'è posto; mai fuori dallo schermo
  const misura = useCallback(() => {
    const a = ancora.current?.getBoundingClientRect();
    if (!a) return;
    const alta = riquadro.current?.offsetHeight ?? 220;
    const sopra = a.bottom + 8 + alta > window.innerHeight && a.top - 8 - alta > 0;
    const left = Math.min(Math.max(8, a.left), window.innerWidth - LARGA - 8);
    setPos({ top: sopra ? a.top - 8 - alta : a.bottom + 8, left, sopra });
  }, [ancora]);
  useLayoutEffect(misura, [misura, scheda]);

  // si chiude scorrendo, con Esc o toccando fuori: una scheda che resta lì
  // mentre il nome è scappato via sarebbe una scheda di nessuno
  useEffect(() => {
    const fuori = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!riquadro.current?.contains(t) && !ancora.current?.contains(t)) onChiudi();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onChiudi();
    const scorre = (e: Event) => {
      if (!riquadro.current?.contains(e.target as Node)) onChiudi();
    };
    document.addEventListener('pointerdown', fuori);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', scorre, true);
    window.addEventListener('resize', onChiudi);
    return () => {
      document.removeEventListener('pointerdown', fuori);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', scorre, true);
      window.removeEventListener('resize', onChiudi);
    };
  }, [ancora, onChiudi]);

  const s = scheda;
  // il nome lo decide il server (un nuovo, per chi non lo segue, è «Nome C.»)
  const nomePieno = s ? `${s.nome} ${s.cognome}`.trim() : `${p.nome} ${p.cognome}`.trim();

  return createPortal(
    <div
      ref={riquadro}
      role="dialog"
      aria-label={`Scheda di ${p.callsign || nomePieno}`}
      onMouseEnter={onDentro}
      onMouseLeave={onFuori}
      onClick={(e) => e.stopPropagation()}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, width: LARGA }}
      className="fixed z-[70] whitespace-normal rounded-[20px] border border-line bg-surface p-4 text-left text-sm text-ink shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <AvatarPersona persona={{ ...p, foto: s ? s.foto : p.foto }} size="lg" />
        <div className="min-w-0">
          {p.callsign && (
            <p className="num truncate text-[11px] font-semibold tracking-wide text-nvg">
              {p.callsign}
            </p>
          )}
          <p className="truncate font-medium">{nomePieno}</p>
          {s?.stato && <p className="text-[11px] text-muted">{s.stato}</p>}
        </div>
      </div>

      {s === undefined ? (
        <p className="mt-3 text-xs text-muted">Un attimo…</p>
      ) : s === null ? (
        <p className="mt-3 text-xs text-muted">Scheda non disponibile.</p>
      ) : (
        <>
          {s.frase && (
            <p className="mt-3 border-l-2 border-nvg/40 pl-2 text-xs italic text-ink/80">
              {s.frase}
            </p>
          )}
          {s.ruoli.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {s.ruoli.map((r) => (
                <BadgeRuolo key={r.id} ruolo={r} />
              ))}
            </div>
          )}
          <div className="mt-3 border-t border-line pt-3">
            {s.contatti ? (
              <AzioniContatto telefono={s.telefono} email={s.email} nome={s.nome} compatto />
            ) : (
              <Badge tono="neutro">Recapiti riservati</Badge>
            )}
          </div>
          {s.link && (
            <Link
              href={s.link}
              onClick={onChiudi}
              className="mt-3 inline-flex items-center gap-1 text-xs text-nvg hover:underline"
            >
              Apri la scheda <Icona nome="freccia" size={12} />
            </Link>
          )}
        </>
      )}
    </div>,
    document.body,
  );
}
