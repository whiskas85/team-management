'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { apriPrivata } from '@/actions/chat';
import type { SchedaChat } from '@/lib/chat-tipi';
import { urlEmail, urlTelefono } from '@/lib/contatti';
import { Icona, type NomeIcona } from '../Icona';
import { useModale } from '../Modale';
import { mostraToast } from '../Toast';
import { Faccia, FacciaChat } from './pezzi';
import { chiedi, messaggioErrore } from './vivo';

/** In cima a una scheda: la faccia grande, il nome, e sotto chi o che cos'è. */
export function Cima({ faccia, nome, sotto, children }: {
  faccia: ReactNode;
  nome: ReactNode;
  sotto?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      {faccia}
      <div className="mt-3 flex max-w-full items-center gap-2 text-xl font-semibold">{nome}</div>
      {sotto && <div className="mt-0.5 max-w-full text-sm text-muted">{sotto}</div>}
      {children}
    </div>
  );
}

const RAPIDA =
  'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl border border-line px-1 py-3 text-xs hover:bg-surface2';
const dentro = (icona: NomeIcona, scritta: string) => (
  <>
    <span className="text-nvg">
      <Icona nome={icona} size={21} />
    </span>
    <span className="max-w-full truncate">{scritta}</span>
  </>
);

/**
 * La persona con cui si parla: chi è, come trovarla, in che chat siete insieme.
 * `inPrivata` quando si arriva dalla sua chat: lì «Messaggio» non serve.
 */
export function SchedaPersona({
  id,
  inPrivata = false,
  children,
}: {
  id: string;
  inPrivata?: boolean;
  /** Le impostazioni della chat da cui si arriva, fra le azioni e i gruppi. */
  children?: ReactNode;
}) {
  const router = useRouter();
  const modale = useModale();
  const [p, setP] = useState<SchedaChat | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  useEffect(() => {
    chiedi<{ persona: SchedaChat }>(`/api/chat/persone/${id}`)
      .then((d) => setP(d.persona))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, [id]);

  const tel = p && urlTelefono(p.telefono);
  const mail = p && urlEmail(p.email);
  return (
    <div className="min-h-[70dvh] space-y-6">
      {errore && (
        <p role="alert" className="text-sm text-danger">
          {errore}
        </p>
      )}
      {!p && !errore && <p className="h-44 text-center text-sm text-muted">Un momento…</p>}
      {p && (
        <>
          <Cima
            faccia={<Faccia p={p} size="xl" />}
            nome={<span className="min-w-0 break-words">{p.nome}</span>}
            sotto={
              <>
                {p.intero && <span className="block">{p.intero}</span>}
                {p.nuovo && <span className="block">Nuovo</span>}
                {p.collegato && !p.io && <span className="block text-nvg">online</span>}
              </>
            }
          >
            {p.frase && <p className="mt-2 max-w-full break-words text-sm italic">{p.frase}</p>}
          </Cima>
          {!p.io && (
            <div className="flex gap-2">
              {!inPrivata && (
                <button
                  type="button"
                  className={RAPIDA}
                  onClick={async () => {
                    const e = await apriPrivata(p.id).catch(() => ({
                      errore: 'Niente rete: riprova fra poco.',
                      id: undefined,
                    }));
                    if (e.errore || !e.id) return mostraToast(e.errore ?? 'Non si è aperta.', 'errore');
                    modale?.chiudi();
                    router.push(`/chat/${e.id}`);
                  }}
                >
                  {dentro('commento', 'Messaggio')}
                </button>
              )}
              {tel && (
                <a href={tel} className={RAPIDA}>
                  {dentro('telefono', 'Chiama')}
                </a>
              )}
              {mail && (
                <a href={mail} className={RAPIDA}>
                  {dentro('email', 'Email')}
                </a>
              )}
              {p.scheda && (
                <Link href={p.scheda} className={RAPIDA}>
                  {dentro('profilo', 'Scheda')}
                </Link>
              )}
            </div>
          )}
        </>
      )}
      {children}
      {p && !p.io && (
        <section>
          <p className="titolo-sezione">Chat in comune</p>
          <p className="mb-1 text-sm text-muted">
            {p.comuni.length === 0 ? 'Nessuna' : p.comuni.length === 1 ? '1 chat' : `${p.comuni.length} chat`}
          </p>
          <ul className="-mx-5">
            {p.comuni.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/chat/${c.id}`}
                  onClick={() => modale?.chiudi()}
                  className="flex items-center gap-3 px-5 py-2 hover:bg-surface2"
                >
                  <FacciaChat tipo={c.tipo} persona={null} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.nome}</span>
                    {c.sotto && <span className="block truncate text-xs text-muted">{c.sotto}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
