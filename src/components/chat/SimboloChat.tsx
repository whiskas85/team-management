'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { entraRispondendo } from '@/actions/chat';
import { Icona } from '../Icona';
import { Finestra } from './Finestra';

const TASTO =
  'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface hover:border-nvgdim';

/**
 * Il simbolo della chat su un'attività, uguale sulla card e nella sua scheda.
 * Porta sempre a scrivere: chi è nella chat la apre con il cursore già nella
 * casella, chi non c'è risponde «ci sono» o «forse» e ci arriva.
 */
export function SimboloChat({
  eventoId,
  chat,
}: {
  eventoId: string;
  chat: { id: string | null; nonLetti: number };
}) {
  if (!chat.id)
    return (
      <EntraInChat eventoId={eventoId} className={`${TASTO} text-muted`}>
        <Icona nome="chat" size={19} />
      </EntraInChat>
    );
  const scritta = chat.nonLetti ? `Chat, ${chat.nonLetti} da leggere` : 'Chat';
  return (
    <Link href={`/chat/${chat.id}?scrivi=1`} aria-label={scritta} title={scritta} className={`${TASTO} text-nvg`}>
      <Icona nome="chat" size={19} />
      {chat.nonLetti > 0 && (
        <span className="num absolute -right-2 -top-2 min-w-5 rounded-full bg-nvg px-1 text-center text-[11px] font-semibold leading-5 text-nvgink">
          {chat.nonLetti > 99 ? '99+' : chat.nonLetti}
        </span>
      )}
    </Link>
  );
}

/** Nella chat di un'attività c'è chi viene: si risponde, e si è già lì a scrivere. */
export function EntraInChat({
  eventoId,
  className,
  children,
}: {
  eventoId: string;
  className: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [aperta, setAperta] = useState(false);
  const [attende, setAttende] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const entra = async (stato: 'PRESENTE' | 'FORSE') => {
    setAttende(true);
    setErrore(null);
    const e = await entraRispondendo(eventoId, stato).catch(() => ({
      errore: 'Niente rete: riprova fra poco.',
      id: undefined,
    }));
    if (e.id) return router.push(`/chat/${e.id}?scrivi=1`);
    setErrore(e.errore ?? 'Non si è aperta.');
    setAttende(false);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setAperta(true)}
        aria-label="Scrivi nella chat"
        title="Scrivi nella chat"
        className={className}
      >
        {children}
      </button>
      {aperta && (
        <Finestra titolo="Scrivi nella chat" onChiuso={() => setAperta(false)}>
          {() => (
            <>
              <p className="text-lg font-semibold">Ci sei?</p>
              <p className="mt-1 text-sm text-muted">
                Nella chat c’è chi viene, o forse viene. Rispondi e la apro: la risposta vale anche per
                l’attività, e puoi cambiarla quando vuoi.
              </p>
              {/* il posto dell'errore c'è già: la finestra non cambia misura */}
              <p role="alert" className="mt-3 min-h-10 text-sm text-danger">
                {errore}
              </p>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" className="btn-ghost" disabled={attende} onClick={() => void entra('FORSE')}>
                  <Icona nome="forse" size={18} /> Forse
                </button>
                <button type="button" className="btn-primary" disabled={attende} onClick={() => void entra('PRESENTE')}>
                  <Icona nome="presente" size={18} /> Ci sono
                </button>
              </div>
            </>
          )}
        </Finestra>
      )}
    </>
  );
}
