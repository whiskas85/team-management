'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { TipoChat } from '@prisma/client';
import type { PersonaChat } from '@/lib/chat-tipi';
import { AvatarPersona } from '../Persona';
import { Icona, type NomeIcona } from '../Icona';
import { chiedi, messaggioErrore } from './vivo';

const SIMBOLO: Record<TipoChat, NomeIcona> = {
  PRIVATA: 'profilo',
  GRUPPO: 'operatori',
  EVENTO: 'calendario',
  ROSA: 'maglietta',
  NUOVI: 'nuovi',
};

export function Faccia({ p, size = 'base' }: { p: PersonaChat; size?: 'sm' | 'md' | 'base' | 'lg' | 'xl' }) {
  return (
    <AvatarPersona
      size={size}
      persona={{ id: p.id, nome: p.nome, cognome: '', foto: p.foto, iniziali: p.iniziali }}
    />
  );
}

/** L'immagine di una chat: la faccia dell'altro, o il simbolo di che chat è. */
export function FacciaChat({
  tipo,
  persona,
  size = 'base',
}: {
  tipo: TipoChat;
  persona: PersonaChat | null;
  size?: 'md' | 'base' | 'xl';
}) {
  if (persona) return <Faccia p={persona} size={size} />;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-nvg/30 bg-nvg/10 text-nvg ${
        size === 'xl' ? 'h-24 w-24' : size === 'md' ? 'h-8 w-8' : 'h-11 w-11'
      }`}
    >
      <Icona nome={SIMBOLO[tipo]} size={size === 'xl' ? 40 : size === 'md' ? 16 : 20} />
    </span>
  );
}

const ORA = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
const GIORNO = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
const CORTO = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: '2-digit', year: '2-digit' });

export const ora = (iso: string) => ORA.format(new Date(iso));

const giorniFa = (iso: string) => {
  const mezzanotte = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((mezzanotte(new Date()) - mezzanotte(new Date(iso))) / 86_400_000);
};
export const giorno = (iso: string) => {
  const g = giorniFa(iso);
  return g === 0 ? 'Oggi' : g === 1 ? 'Ieri' : GIORNO.format(new Date(iso));
};
/** Nell'elenco: l'ora se è di oggi, altrimenti il giorno. */
export const quando = (iso: string) => {
  const g = giorniFa(iso);
  return g === 0 ? ora(iso) : g === 1 ? 'ieri' : CORTO.format(new Date(iso));
};

export const minuti = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export type PersonaTrovata = PersonaChat & { cerca: string; nota: string | null; nuovo: boolean };

/** Gli operatori e i nuovi, ognuno sotto il suo titolo. Senza nuovi è un elenco solo. */
export function InGruppi<T extends { nuovo: boolean }>({
  persone,
  riga,
}: {
  persone: T[];
  riga: (p: T) => ReactNode;
}) {
  const nuovi = persone.filter((p) => p.nuovo);
  if (nuovi.length === 0) return <ul className="-mx-5">{persone.map(riga)}</ul>;
  const operatori = persone.filter((p) => !p.nuovo);
  return (
    <div className="space-y-4">
      {[
        { titolo: 'Operatori', chi: operatori },
        { titolo: 'Nuovi', chi: nuovi },
      ]
        .filter((g) => g.chi.length > 0)
        .map((g) => (
          <section key={g.titolo} aria-label={g.titolo}>
            <p className="titolo-sezione pb-1 pt-1">
              {g.titolo} <span className="num">({g.chi.length})</span>
            </p>
            <ul className="-mx-5">{g.chi.map(riga)}</ul>
          </section>
        ))}
    </div>
  );
}

const piatto = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * L'elenco delle persone con la ricerca in cima. Non ha una sua barra di
 * scorrimento: scorre la finestra che lo contiene.
 */
export function ElencoPersone({
  scelte,
  onTocca,
  tranne = [],
  chat,
}: {
  /** Con le spunte, per sceglierne più d'una; senza, un tocco e via. */
  scelte?: string[];
  onTocca: (p: PersonaTrovata) => void;
  tranne?: string[];
  /** La chat a cui si aggiunge: in quella dei nuovi non entrano tutti. */
  chat?: string;
}) {
  const [persone, setPersone] = useState<PersonaTrovata[] | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [cerca, setCerca] = useState('');
  useEffect(() => {
    chiedi<{ persone: PersonaTrovata[] }>(`/api/chat/persone${chat ? `?chat=${chat}` : ''}`)
      .then((d) => setPersone(d.persone))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, [chat]);
  const trovate = useMemo(() => {
    const parole = piatto(cerca).split(/\s+/).filter(Boolean);
    return (persone ?? []).filter(
      (p) => !tranne.includes(p.id) && parole.every((w) => piatto(p.cerca).includes(w)),
    );
  }, [persone, cerca, tranne]);

  return (
    <div>
      <div className="sticky top-0 z-10 bg-surface pb-2">
        <input
          className="input"
          type="search"
          placeholder="Cerca una persona"
          aria-label="Cerca una persona"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
        />
      </div>
      {errore && <p className="py-3 text-sm text-danger">{errore}</p>}
      {!persone && !errore && <p className="py-3 text-sm text-muted">Un momento…</p>}
      {persone && trovate.length === 0 && (
        <p className="py-3 text-sm text-muted">Nessuno con questo nome.</p>
      )}
      <InGruppi
        persone={trovate}
        riga={(p) => {
          const scelta = scelte?.includes(p.id);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onTocca(p)}
                aria-pressed={scelte ? !!scelta : undefined}
                className="flex w-full items-center gap-3 px-5 py-2 text-left hover:bg-surface2"
              >
                <Faccia p={p} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.nome}</span>
                  {p.nota && <span className="block truncate text-xs text-muted">{p.nota}</span>}
                </span>
                {scelte && (
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      scelta ? 'border-nvg bg-nvg text-nvgink' : 'border-line'
                    }`}
                  >
                    {scelta && <Icona nome="approva" size={13} />}
                  </span>
                )}
              </button>
            </li>
          );
        }}
      />
    </div>
  );
}

const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’])/g;

/** Il testo di un messaggio: com'è scritto, con gli indirizzi che si toccano. */
export function TestoChat({ testo }: { testo: string }) {
  return (
    <>
      {testo.split(LINK).map((t, i) =>
        i % 2 ? (
          <a
            key={i}
            href={t}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-nvg underline underline-offset-2"
          >
            {t}
          </a>
        ) : (
          t
        ),
      )}
    </>
  );
}

/** Le schede in cima a una finestra, e le scelte fra poche voci. */
export const scheda = (attiva: boolean) =>
  `flex-1 rounded-md border px-3 py-2 text-sm ${
    attiva ? 'border-nvgdim bg-nvg/10 text-nvg' : 'border-line text-muted hover:text-ink'
  }`;
