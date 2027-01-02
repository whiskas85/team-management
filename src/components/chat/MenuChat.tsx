'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Intesta } from '@/lib/chat-tipi';
import { Icona } from '../Icona';

/** I tre puntini in alto a destra nella chat: quello che si fa a lei, non ai messaggi. */
export function MenuChat({
  chat,
  onInfo,
  onSilenzia,
  onAspetto,
  onEsci,
}: {
  chat: Intesta;
  onInfo: () => void;
  onSilenzia: () => void;
  onAspetto: () => void;
  onEsci: () => void;
}) {
  const [aperto, setAperto] = useState(false);
  const voce = 'flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface2';
  const fai = (f: () => void) => () => {
    setAperto(false);
    f();
  };
  return (
    <div className="relative shrink-0" onKeyDown={(e) => e.key === 'Escape' && setAperto(false)}>
      <button
        type="button"
        onClick={() => setAperto(!aperto)}
        aria-label="Menu della chat"
        aria-expanded={aperto}
        className="flex h-10 w-10 items-center justify-center rounded-full text-muted hover:text-ink"
      >
        <Icona nome="puntini" size={20} />
      </button>
      {aperto && (
        <>
          <button
            type="button"
            aria-label="Chiudi il menu"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setAperto(false)}
          />
          <div className="absolute right-0 top-full z-30 mt-1 w-60 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-2xl">
            <button type="button" className={voce} onClick={fai(onInfo)}>
              <Icona nome={chat.tipo === 'PRIVATA' ? 'profilo' : 'operatori'} size={18} />
              {chat.tipo === 'PRIVATA' ? 'Profilo' : 'Informazioni'}
            </button>
            {chat.eventoId && (
              <Link href={`/calendario/${chat.eventoId}`} className={voce}>
                <Icona nome="calendario" size={18} /> Apri l’attività
              </Link>
            )}
            <button type="button" className={voce} onClick={fai(onSilenzia)}>
              <Icona nome={chat.silenziata ? 'avvisi' : 'silenzio'} size={18} />
              {!chat.silenziata ? 'Silenzia le notifiche' : chat.partecipo ? 'Riattiva le notifiche' : 'Attiva le notifiche'}
            </button>
            <button type="button" className={voce} onClick={fai(onAspetto)}>
              <Icona nome="immagine" size={18} /> Sfondo e tema
            </button>
            {chat.tipo === 'GRUPPO' && (
              <button
                type="button"
                className={`${voce} text-danger`}
                onClick={fai(
                  () =>
                    window.confirm(`Esci da «${chat.nome}»? Per rientrare serve che qualcuno ti aggiunga.`) && onEsci(),
                )}
              >
                <Icona nome="esci" size={18} /> Esci dal gruppo
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
