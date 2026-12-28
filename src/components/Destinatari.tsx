'use client';

import { useId, useState } from 'react';
import { Icona } from './Icona';

type Voce = { nome: string; email: string };

/**
 * A chi si scrive. Qui l'indirizzo si scrive davvero — un'email va a chiunque,
 * non solo a chi è in rubrica — ma scrivendo si propone la rubrica della
 * squadra. Virgola, spazio, Invio o uscire dalla casella lo confermano.
 */
export function Destinatari({
  name,
  etichetta,
  iniziali = [],
  rubrica,
}: {
  name: string;
  etichetta: string;
  iniziali?: string[];
  rubrica: Voce[];
}) {
  const [scelti, setScelti] = useState(iniziali);
  const [testo, setTesto] = useState('');
  const [aperto, setAperto] = useState(false);
  const id = useId();

  const aggiungi = (grezzo: string) => {
    const nuovi = grezzo
      .split(/[\s,;]+/)
      .map((e) => e.replace(/^<|>$/g, '').trim().toLowerCase())
      .filter(Boolean);
    if (nuovi.length) setScelti((s) => [...new Set([...s, ...nuovi])]);
    setTesto('');
  };
  const t = testo.trim().toLowerCase();
  const proposte = t
    ? rubrica
        .filter((v) => !scelti.includes(v.email) && `${v.nome} ${v.email}`.toLowerCase().includes(t))
        .slice(0, 6)
    : [];

  return (
    <div className="relative">
      <label htmlFor={id} className="label">
        {etichetta}
      </label>
      {/* anche quello che si sta ancora scrivendo parte col modulo */}
      <input type="hidden" name={name} value={[...scelti, testo].join(' ').trim()} />
      <div className="input flex flex-wrap items-center gap-1.5">
        {scelti.map((e) => {
          const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
          return (
            <span
              key={e}
              className={`inline-flex min-w-0 max-w-full items-center rounded-md border pl-2 text-xs ${
                ok ? 'border-line bg-surface2' : 'border-danger/50 bg-danger/10 text-danger'
              }`}
            >
              <span className="min-w-0 truncate">{e}</span>
              <button
                type="button"
                aria-label={`Togli ${e}`}
                onClick={() => setScelti((s) => s.filter((x) => x !== e))}
                className="shrink-0 p-1.5 text-muted hover:text-danger"
              >
                <Icona nome="chiudi" size={12} />
              </button>
            </span>
          );
        })}
        <input
          id={id}
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          value={testo}
          onChange={(e) => {
            const v = e.target.value;
            if (/[\s,;]/.test(v) && v.includes('@')) aggiungi(v);
            else setTesto(v);
            setAperto(true);
          }}
          onFocus={() => setAperto(true)}
          onBlur={() => {
            setAperto(false);
            if (testo.includes('@')) aggiungi(testo);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (testo.includes('@')) aggiungi(testo);
              else if (proposte[0]) aggiungi(proposte[0].email);
            } else if (e.key === 'Backspace' && !testo) setScelti((s) => s.slice(0, -1));
          }}
          className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
        />
      </div>
      {aperto && proposte.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border border-line bg-surface p-1.5 shadow-2xl">
          {proposte.map((v) => (
            <li key={v.email}>
              <button
                type="button"
                // prima che la casella perda il fuoco
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => aggiungi(v.email)}
                className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-surface2"
              >
                {v.nome || v.email}
                {v.nome && <span className="block text-[11px] text-muted">{v.email}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
