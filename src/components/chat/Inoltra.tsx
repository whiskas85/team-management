'use client';

import { useEffect, useState } from 'react';
import { MAX_INOLTRI, type MessaggioVisto, type RigaChat } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { PiedeFinestra } from '../PiedeFinestra';
import { mostraToast } from '../Toast';
import { breve } from './Scrivi';
import { FacciaChat } from './pezzi';
import { chiedi, messaggioErrore } from './vivo';

/** In che chat mandare questi messaggi. */
export function Inoltra({ messaggi, onFatto }: { messaggi: MessaggioVisto[]; onFatto: () => void }) {
  const [lista, setLista] = useState<RigaChat[] | null>(null);
  const [scelte, setScelte] = useState<string[]>([]);
  const [cerca, setCerca] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  useEffect(() => {
    chiedi<{ chat: RigaChat[] }>('/api/chat')
      .then((d) => setLista(d.chat.filter((c) => !c.archiviata)))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, []);
  const trovate = lista?.filter((c) => c.nome.toLowerCase().includes(cerca.trim().toLowerCase()));
  const piene = scelte.length >= MAX_INOLTRI;
  const negliAllegati =
    messaggi.some((m) => m.tipo === 'DOCUMENTO') && lista?.some((c) => c.tipo === 'EVENTO' && scelte.includes(c.id));
  return (
    <div className="min-h-[60dvh]">
      <p className="mb-3 line-clamp-2 rounded-lg bg-surface2 px-3 py-2 text-sm text-muted">{messaggi.length === 1 ? breve(messaggi[0]) : `${messaggi.length} messaggi`}
      </p>
      <div className="sticky top-0 z-10 bg-surface pb-2">
        <input
          className="input"
          type="search"
          placeholder="Cerca una chat"
          aria-label="Cerca dove inoltrare"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
        />
      </div>
      {!lista && !errore && <p className="py-3 text-sm text-muted">Un momento…</p>}
      <ul className="-mx-5">
        {trovate?.map((c) => {
          const scelta = scelte.includes(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={scelta}
                disabled={piene && !scelta}
                onClick={() => setScelte((s) => (scelta ? s.filter((x) => x !== c.id) : [...s, c.id]))}
                className="flex w-full items-center gap-3 px-5 py-2 text-left hover:bg-surface2 disabled:opacity-40"
              >
                <FacciaChat tipo={c.tipo} persona={c.persona} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.nome}</span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    scelta ? 'border-nvg bg-nvg text-nvgink' : 'border-line'
                  }`}
                >
                  {scelta && <Icona nome="approva" size={13} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <PiedeFinestra>
        {(errore || negliAllegati) && (
          <p role={errore ? 'alert' : undefined} className={`order-first w-full text-sm ${errore ? 'text-danger' : 'text-muted'}`}>
            {errore ?? 'Nella chat di un’attività il documento va anche fra i suoi allegati.'}
          </p>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={attende || scelte.length === 0}
          onClick={async () => {
            setAttende(true);
            setErrore(null);
            try {
              const d = await chiedi<{ ok: string }>(`/api/chat/messaggi/${messaggi[0].id}`, {
                azione: 'inoltra',
                anche: messaggi.slice(1).map((m) => m.id),
                chat: scelte,
              });
              mostraToast(d.ok, 'ok');
              onFatto();
            } catch (e) {
              setErrore(messaggioErrore(e));
              setAttende(false);
            }
          }}
        >
          Inoltra{scelte.length > 1 && ` (${scelte.length})`}
        </button>
      </PiedeFinestra>
    </div>
  );
}
