'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { TemaApp } from '@/lib/aspetto-chat';
import type { RigaChat } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { BottoneModale } from '../Modale';
import { Conversazione } from './Conversazione';
import { ImpostazioniChat, NuovaChat } from './NuovaChat';
import { FacciaChat, quando } from './pezzi';
import { chiedi, useVivo } from './vivo';

/**
 * Le chat: l'elenco e quella aperta. Sul computer stanno fianco a fianco; sul
 * telefono quella aperta prende tutto lo schermo, e la freccia torna indietro.
 *
 * L'indirizzo cambia (`/chat/<id>`) senza ricaricare la pagina, così si
 * ricarica e si arriva dalle notifiche nel posto giusto.
 */
export function Chat({
  iniziale,
  privata,
  gruppi,
  impostazioni,
  app,
}: {
  iniziale: RigaChat[];
  privata: boolean;
  gruppi: boolean;
  impostazioni: boolean;
  /** Il tema con cui si vede il gestionale. */
  app: TemaApp;
}) {
  const aperta = usePathname().split('/')[2] || null;
  const [lista, setLista] = useState(iniziale);
  const [cerca, setCerca] = useState('');
  const [archivio, setArchivio] = useState(false);
  useEffect(() => setLista(iniziale), [iniziale]);

  const attesa = useRef<ReturnType<typeof setTimeout>>(undefined);
  const aggiorna = useCallback(() => {
    clearTimeout(attesa.current);
    attesa.current = setTimeout(() => {
      chiedi<{ chat: RigaChat[] }>('/api/chat')
        .then((d) => setLista(d.chat))
        .catch(() => null);
    }, 250);
  }, []);
  useEffect(() => () => clearTimeout(attesa.current), []);
  useVivo((e) => {
    if (e.tipo !== 'scrive' && e.tipo !== 'presenza') aggiorna();
  });

  // se si è arrivati dall'elenco, «indietro» è indietro davvero
  const daElenco = useRef(false);
  const apri = (id: string) => {
    if (id === aperta) return;
    if (aperta) window.history.replaceState(null, '', `/chat/${id}`);
    else {
      daElenco.current = true;
      window.history.pushState(null, '', `/chat/${id}`);
    }
  };
  const indietro = () => {
    if (daElenco.current) {
      daElenco.current = false;
      window.history.back();
    } else window.history.replaceState(null, '', '/chat');
    aggiorna();
  };

  // Sul telefono la chat aperta è alta quanto la parte di schermo che si vede:
  // con la tastiera fuori, la casella per scrivere le sta appoggiata sopra.
  const [schermo, setSchermo] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const stretto = window.matchMedia('(max-width: 767px)');
    if (!aperta || !vv) return;
    const misura = () =>
      setSchermo(stretto.matches ? { height: vv.height, top: vv.offsetTop } : null);
    const ferma = () => {
      document.documentElement.style.overflow = stretto.matches ? 'hidden' : '';
      misura();
    };
    ferma();
    vv.addEventListener('resize', misura);
    vv.addEventListener('scroll', misura);
    stretto.addEventListener('change', ferma);
    return () => {
      document.documentElement.style.overflow = '';
      vv.removeEventListener('resize', misura);
      vv.removeEventListener('scroll', misura);
      stretto.removeEventListener('change', ferma);
    };
  }, [aperta]);

  const piatto = cerca.trim().toLowerCase();
  const trovate = lista.filter((c) => !piatto || c.nome.toLowerCase().includes(piatto));
  const vive = trovate.filter((c) => !c.archiviata);
  const vecchie = trovate.filter((c) => c.archiviata);

  const riga = (c: RigaChat) => (
    <li key={c.id}>
      <button
        type="button"
        onClick={() => apri(c.id)}
        aria-current={c.id === aperta ? 'true' : undefined}
        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${
          c.id === aperta ? 'bg-nvg/10' : 'hover:bg-surface2'
        }`}
      >
        <FacciaChat tipo={c.tipo} persona={c.persona} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 truncate font-semibold">{c.nome}</span>
            {c.silenziata && (
              <span className="self-center text-muted">
                <Icona nome="silenzio" size={13} />
              </span>
            )}
            <span className="num ml-auto shrink-0 text-xs text-muted">
              {c.ultimo && quando(c.ultimo.quando)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm text-muted">
              {c.ultimo ? (
                <>
                  {(c.ultimo.mio || (c.tipo !== 'PRIVATA' && c.ultimo.chi)) && (
                    <span className="text-ink">{c.ultimo.mio ? 'Tu' : c.ultimo.chi}: </span>
                  )}
                  {c.ultimo.testo}
                </>
              ) : (
                (c.sotto ?? 'Ancora nessun messaggio')
              )}
            </span>
            {c.nonLetti > 0 && (
              <span
                className={`num min-w-5 shrink-0 rounded-full px-1.5 text-center text-xs font-semibold leading-5 ${
                  c.silenziata ? 'bg-line text-ink' : 'bg-nvg text-bg'
                }`}
              >
                {c.nonLetti > 99 ? '99+' : c.nonLetti}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );

  // nella barra sul computer; sul telefono è il tondo sopra l'elenco, a portata di pollice
  const nuova = (className: string, faccia?: React.ReactNode) =>
    (privata || gruppi) && (
      <BottoneModale
        etichetta="Nuova chat"
        icona="aggiungi"
        soloIcona
        faccia={faccia}
        className={className}
      >
        <NuovaChat
          privata={privata}
          gruppi={gruppi}
          onAperta={(id) => {
            aggiorna();
            apri(id);
          }}
        />
      </BottoneModale>
    );

  return (
    <div className="card -mx-4 overflow-hidden rounded-none !p-0 max-md:-mt-4 max-md:border-0 max-md:bg-transparent md:mx-0 md:grid md:h-[calc(100dvh-11.5rem)] md:min-h-[26rem] md:grid-cols-[20rem_1fr] md:rounded-lg">
      <div className="flex min-h-0 flex-col md:border-r md:border-line">
        {/* alta come la testata della chat accanto (Conversazione): le due barre si leggono come una */}
        <div className="flex shrink-0 items-center gap-2 px-4 py-2 md:h-16 md:px-3 md:py-0">
          <input
            className="input min-w-0 flex-1"
            type="search"
            placeholder="Cerca una chat"
            aria-label="Cerca una chat"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
          />
          <BottoneModale
            etichetta="Impostazioni delle chat"
            icona="puntini"
            soloIcona
            className="btn-ghost !px-2.5 max-md:-mr-2 max-md:border-transparent max-md:bg-transparent"
          >
            <ImpostazioniChat app={app} gestisce={impostazioni} onCambiata={aggiorna} />
          </BottoneModale>
          {nuova('btn-primary !px-2.5 max-md:hidden')}
        </div>
        <div className="min-h-0 flex-1 md:overflow-y-auto">
          {trovate.length === 0 && (
            <p className="p-6 text-center text-sm text-muted">
              {piatto ? 'Nessuna chat con questo nome.' : 'Ancora nessuna chat.'}
            </p>
          )}
          <ul>{vive.map(riga)}</ul>
          {vecchie.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setArchivio((x) => !x)}
                aria-expanded={archivio || !!piatto}
                className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-sm text-muted hover:bg-surface2"
              >
                Archiviate
                <span className="num">{vecchie.length}</span>
              </button>
              {(archivio || !!piatto) && <ul>{vecchie.map(riga)}</ul>}
            </>
          )}
        </div>
      </div>

      {!aperta &&
        nuova(
          'fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-20 grid h-14 w-14 place-items-center rounded-full bg-nvg text-bg shadow-lg md:hidden',
          <Icona nome="aggiungi" size={24} />,
        )}

      {aperta ? (
        <div
          className="fixed inset-x-0 top-0 z-40 h-[100dvh] bg-bg md:static md:z-auto md:h-auto md:min-h-0"
          style={schermo ? { height: schermo.height, top: schermo.top } : undefined}
        >
          <Conversazione key={aperta} id={aperta} app={app} onIndietro={indietro} onCambiata={aggiorna} />
        </div>
      ) : (
        <div className="hidden items-center justify-center p-6 text-center text-sm text-muted md:flex">
          Scegli una chat, o aprine una nuova.
        </div>
      )}
    </div>
  );
}
