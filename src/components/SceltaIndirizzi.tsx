'use client';

import { useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Foglio } from './Foglio';
import { Icona } from './Icona';
import { aggiungiIndirizzo } from '@/actions/rubrica';
import type { VoceRubrica } from '@/lib/rubrica';

/**
 * Un'email in un modulo: non si scrive, **si sceglie dalla rubrica** della
 * squadra. Così un indirizzo che cambia si corregge una volta sola.
 *
 * Nel modulo occupa una riga: gli indirizzi scelti e un pulsante. Il pulsante
 * apre una finestra con la ricerca, dove si sceglie e, se manca, si aggiunge.
 * Nel modulo vanno gli id delle voci, uno per campo nascosto (`name`).
 */
export function SceltaIndirizzi({
  name,
  rubrica,
  scelti: iniziali,
  uno = false,
  vuota,
  etichetta,
}: {
  name: string;
  rubrica: VoceRubrica[];
  /** Gli id già scelti. */
  scelti: string[];
  /** Un indirizzo solo, invece di un elenco. */
  uno?: boolean;
  /** Cosa vale quando non se ne sceglie nessuno (es. «La casella stessa»). */
  vuota?: string;
  /** Per cosa si sceglie: il titolo della finestra. */
  etichetta: string;
}) {
  const [aggiunte, setAggiunte] = useState<VoceRubrica[]>([]);
  const [scelti, setScelti] = useState(iniziali);
  const [aperta, setAperta] = useState(false);

  const tutte = [...rubrica, ...aggiunte.filter((a) => !rubrica.some((v) => v.id === a.id))];
  const voci = scelti.flatMap((id) => tutte.find((v) => v.id === id) ?? []);
  const togli = (id: string) => setScelti((s) => s.filter((x) => x !== id));
  const tocca = (id: string) =>
    setScelti((s) => (s.includes(id) ? s.filter((x) => x !== id) : uno ? [id] : [...s, id]));

  const cosa = voci.length === 0 ? 'Seleziona email' : uno ? 'Cambia email' : 'Aggiungi email';
  return (
    <div className="flex min-h-[2.125rem] flex-wrap items-center gap-1.5">
      {voci.map((v) => (
        <span
          key={v.id}
          title={v.email}
          className="inline-flex min-w-0 max-w-full items-center rounded-md border border-line bg-surface2 pl-2 text-xs"
        >
          <input type="hidden" name={name} value={v.id} />
          <span className="min-w-0 truncate">{v.nome || v.email}</span>
          <button
            type="button"
            aria-label={`Togli ${v.nome || v.email}`}
            onClick={() => togli(v.id)}
            className="shrink-0 p-2 text-muted hover:text-danger"
          >
            <Icona nome="chiudi" size={12} />
          </button>
        </span>
      ))}
      {voci.length === 0 && vuota && <span className="text-xs text-muted">{vuota}</span>}
      <button
        type="button"
        onClick={() => setAperta(true)}
        aria-label={`${etichetta}: ${cosa.toLowerCase()}`}
        title={cosa}
        className="btn-ghost btn-sm shrink-0"
      >
        <Icona nome={voci.length === 0 ? 'email' : uno ? 'modifica' : 'aggiungi'} size={14} />
        {voci.length === 0 && cosa}
      </button>
      {aperta && (
        <Finestra
          titolo={etichetta}
          tutte={tutte}
          scelti={scelti}
          uno={uno}
          tocca={tocca}
          aggiungi={(v) => {
            setAggiunte((a) => [...a, v]);
            setScelti((s) => (uno ? [v.id] : s.includes(v.id) ? s : [...s, v.id]));
          }}
          onChiuso={() => setAperta(false)}
        />
      )}
    </div>
  );
}

const pulisci = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** La rubrica con la ricerca in cima. Sta sopra alla finestra che l'ha aperta. */
function Finestra({
  titolo,
  tutte,
  scelti,
  uno,
  tocca,
  aggiungi,
  onChiuso,
}: {
  titolo: string;
  tutte: VoceRubrica[];
  scelti: string[];
  uno: boolean;
  tocca: (id: string) => void;
  aggiungi: (v: VoceRubrica) => void;
  onChiuso: () => void;
}) {
  const [testo, setTesto] = useState('');
  const [nuovo, setNuovo] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, avvia] = useTransition();

  const parole = pulisci(testo).split(/\s+/).filter(Boolean);
  const trovate = tutte.filter((v) => {
    const dove = pulisci(`${v.nome} ${v.email}`);
    return parole.every((p) => dove.includes(p));
  });

  const apriNuovo = () => {
    // quello che si stava cercando è già metà del lavoro
    const t = testo.trim();
    setEmail(t.includes('@') ? t : '');
    setNome(t.includes('@') ? '' : t);
    setErrore('');
    setNuovo(true);
  };
  const crea = (chiudi: () => void) =>
    avvia(async () => {
      const esito = await aggiungiIndirizzo(nome, email).catch(() => ({
        errore: 'Non sono riuscito ad aggiungerlo: riprova.',
      }));
      if ('errore' in esito) return setErrore(esito.errore);
      aggiungi(esito.voce);
      if (uno) return chiudi();
      setNuovo(false);
      setTesto('');
    });

  return createPortal(
    <Foglio
      onChiuso={onChiuso}
      etichetta={titolo}
      foglio="h-[min(32rem,85dvh)] sm:max-w-md"
      contenuto="flex flex-col px-5 pt-5"
      z="z-[60]"
      testata={(chiudi) => (
        <div className="space-y-2 px-5 pb-2 pt-3 sm:pt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="min-w-0 truncate text-base font-semibold">
              {nuovo ? 'Nuovo indirizzo' : titolo}
            </h2>
            <button
              type="button"
              onClick={chiudi}
              className="-mr-1.5 shrink-0 rounded-md p-1.5 text-muted hover:text-ink"
              aria-label="Chiudi"
            >
              <Icona nome="chiudi" size={16} />
            </button>
          </div>
          {!nuovo && (
            <input
              autoFocus
              type="search"
              value={testo}
              onChange={(e) => setTesto(e.target.value)}
              onKeyDown={(e) => {
                // Invio sceglie l'unica trovata, non manda il modulo sotto
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (trovate.length !== 1) return;
                if (!scelti.includes(trovate[0].id)) tocca(trovate[0].id);
                if (uno) chiudi();
                else setTesto('');
              }}
              placeholder="Cerca nome o indirizzo…"
              aria-label="Cerca nella rubrica"
              className="input"
            />
          )}
        </div>
      )}
    >
      {(chiudi) => (
        <>
          <div className="flex-1">
            {nuovo ? (
              <div
                className="space-y-3"
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || (e.target as Element).tagName !== 'INPUT') return;
                  e.preventDefault();
                  if (!attesa) crea(chiudi);
                }}
              >
                <label className="block">
                  <span className="label">Di chi è</span>
                  <input
                    autoFocus
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    maxLength={100}
                    placeholder="es. Segreteria"
                    className="input"
                  />
                </label>
                <label className="block">
                  <span className="label">Email *</span>
                  <input
                    type="text"
                    inputMode="email"
                    autoCapitalize="none"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={200}
                    placeholder="nome@esempio.it"
                    className="input"
                  />
                </label>
                {errore && (
                  <p role="alert" className="text-xs text-danger">
                    {errore}
                  </p>
                )}
              </div>
            ) : trovate.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                {tutte.length === 0 ? 'La rubrica è vuota.' : `Nessun indirizzo con «${testo.trim()}».`}
              </p>
            ) : (
              <ul className="-mx-2">
                {trovate.map((v) => {
                  const suo = scelti.includes(v.id);
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        aria-pressed={suo}
                        onClick={() => {
                          // con uno solo, toccare quello già scelto lo conferma
                          if (!uno || !suo) tocca(v.id);
                          if (uno) chiudi();
                        }}
                        className={`flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-surface2 ${suo ? 'text-nvg' : ''}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block break-all">{v.nome || v.email}</span>
                          {v.nome && (
                            <span className="block break-all text-[11px] text-muted">{v.email}</span>
                          )}
                        </span>
                        {suo && <Icona nome="approva" size={16} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className="sticky bottom-0 -mx-5 mt-3 flex justify-end gap-2 border-t border-line bg-surface px-5 py-3">
            {nuovo ? (
              <>
                <button type="button" onClick={() => setNuovo(false)} className="btn-ghost">
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={() => crea(chiudi)}
                  disabled={attesa}
                  className="btn-primary"
                >
                  Aggiungi
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={apriNuovo} className="btn-ghost">
                  <Icona nome="aggiungi" size={15} /> Nuovo indirizzo
                </button>
                {!uno && (
                  <button type="button" onClick={chiudi} className="btn-primary">
                    Fatto
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </Foglio>,
    document.body,
  );
}
