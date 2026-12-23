'use client';

import { Children, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { tintaColore } from '@/lib/domain';
import {
  GRUPPI_FILTRO,
  PER_CHI_FILTRO,
  STATI_FILTRO,
  filtriAttivi,
  leggiFiltri,
  passaFiltri,
  valoreFiltro,
  type DatiFiltro,
  type GruppoFiltro,
} from '@/lib/filtri-calendario';
import { TendinaCerca } from './TendinaCerca';

/** I filtri scelti, dall'indirizzo. */
export const useFiltriCalendario = () => leggiFiltri(useSearchParams());

/** Cambia i filtri nell'indirizzo senza chiedere niente al server. */
function scrivi(cambia: (p: URLSearchParams) => void) {
  const p = new URLSearchParams(window.location.search);
  cambia(p);
  const q = p.toString();
  window.history.replaceState(null, '', q ? `?${q}` : window.location.pathname);
}

/**
 * I filtri del calendario, sopra a ogni vista: bozze o già a calendario, per la
 * squadra o per tutti, e le tipologie. Si toccano e l'elenco cambia subito.
 *
 * Compaiono solo le scelte che servono: chi non vede le bozze non trova il
 * filtro, e un gruppo con una voce sola non c'è. Il numero accanto dice quante
 * ne resterebbero.
 */
export function FiltriCalendario({ voci }: { voci: DatiFiltro[] }) {
  const f = useFiltriCalendario();
  const attivi = filtriAttivi(f);
  const quante = voci.filter((v) => passaFiltri(v, f)).length;

  const tocca = (g: GruppoFiltro, valore: string) =>
    scrivi((p) => {
      const ora = p.getAll(g);
      p.delete(g);
      for (const v of ora.includes(valore) ? ora.filter((x) => x !== valore) : [...ora, valore])
        p.append(g, v);
    });
  const conta = (g: GruppoFiltro, valore: string) =>
    voci.filter((v) => passaFiltri(v, f, g) && valoreFiltro(v, g) === valore).length;

  /** Le voci di un gruppo che esistono in questa vista, più quelle scelte. */
  const presenti = <T extends { valore: string }>(g: GruppoFiltro, tutte: readonly T[]) => {
    const ci = tutte.filter(
      (o) => f[g].includes(o.valore) || voci.some((v) => valoreFiltro(v, g) === o.valore),
    );
    return ci.length > 1 || f[g].length > 0 ? ci : [];
  };
  const stati = presenti('stato', STATI_FILTRO);
  const perChi = presenti('per', PER_CHI_FILTRO);
  const tipi = presenti(
    'tipo',
    [...new Map(voci.map((v) => [v.tipo, v.colore]))]
      .map(([valore, colore]) => ({ valore, colore: colore as string | null }))
      .concat(
        // una tipologia scelta in un'altra vista, che qui non c'è
        f.tipo
          .filter((t) => !voci.some((v) => v.tipo === t))
          .map((valore) => ({ valore, colore: null })),
      )
      .sort((a, b) => a.valore.localeCompare(b.valore, 'it')),
  );
  if (stati.length + perChi.length + tipi.length === 0) return null;

  const pastiglia = (g: GruppoFiltro, valore: string, testo: string) => {
    const scelta = f[g].includes(valore);
    return (
      <button
        key={valore}
        type="button"
        aria-pressed={scelta}
        onClick={() => tocca(g, valore)}
        className={`rounded-full border px-3 py-1 text-xs transition-colors ${
          scelta ? 'border-nvg bg-nvg/15 text-nvg' : 'border-line text-muted hover:text-ink'
        }`}
      >
        {testo} <span className="num">· {conta(g, valore)}</span>
      </button>
    );
  };

  return (
    <div className="mb-4" role="group" aria-label="Filtri del calendario">
      <div className="flex flex-wrap items-center gap-1.5">
        {stati.map((s) => pastiglia('stato', s.valore, s.testo))}
        {stati.length > 0 && perChi.length > 0 && (
          <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        )}
        {perChi.map((s) => pastiglia('per', s.valore, s.testo))}
        {tipi.length > 0 && (
          <>
            {(stati.length > 0 || perChi.length > 0) && (
              <span className="mx-1 h-4 w-px bg-line" aria-hidden />
            )}
            {f.tipo.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => tocca('tipo', t)}
                aria-label={`Togli il filtro ${t}`}
                className="rounded-full border border-nvg bg-nvg/15 px-3 py-1 text-xs text-nvg"
              >
                {t} <span className="num">· {conta('tipo', t)}</span> ×
              </button>
            ))}
            {tipi.length > f.tipo.length && (
              <TendinaCerca
                value=""
                onChange={(v) => v && tocca('tipo', v)}
                opzioni={tipi
                  .filter((t) => !f.tipo.includes(t.valore))
                  .map((t) => ({
                    valore: t.valore,
                    etichetta: `${t.valore} · ${conta('tipo', t.valore)}`,
                    colore: t.colore ? tintaColore(t.colore) : null,
                  }))}
                segnaposto={f.tipo.length > 0 ? 'Altra tipologia' : 'Tipologia'}
                cerca="Cerca una tipologia…"
                aria-label="Filtra per tipologia"
                className="w-auto"
                sempre
              />
            )}
          </>
        )}
      </div>
      {attivi && (
        <p className="mt-2 text-xs text-muted">
          {quante === 0 ? (
            'Nessuna attività con questi filtri.'
          ) : (
            <span className="num">
              {quante} di {voci.length}
            </span>
          )}{' '}
          <button
            type="button"
            onClick={() => scrivi((p) => GRUPPI_FILTRO.forEach((g) => p.delete(g)))}
            className="text-nvg hover:underline"
          >
            Togli i filtri
          </button>
        </p>
      )}
    </div>
  );
}

/**
 * Pezzi già disegnati dal server, mostrati solo se la loro attività passa i
 * filtri: i figli e `dati` vanno nello stesso ordine.
 */
export function SoloFiltrate({
  dati,
  massimo,
  children,
}: {
  dati: DatiFiltro[];
  massimo?: number;
  children: ReactNode;
}) {
  const f = useFiltriCalendario();
  const passano = Children.toArray(children).filter((_, i) => passaFiltri(dati[i], f));
  return <>{massimo ? passano.slice(0, massimo) : passano}</>;
}

/** Un link a un'altra vista del calendario, che si porta dietro i filtri. */
export function LinkVista({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const f = useFiltriCalendario();
  const q = new URLSearchParams(href.split('?')[1] ?? '');
  for (const g of GRUPPI_FILTRO) for (const v of f[g]) q.append(g, v);
  const s = q.toString();
  return (
    <Link href={`${href.split('?')[0]}${s ? `?${s}` : ''}`} className={className}>
      {children}
    </Link>
  );
}
