'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  aggiungiPersone,
  cambiaAdmin,
  eliminaGruppo,
  esciDalGruppo,
  rinominaGruppo,
  togliPersona,
  type EsitoChat,
} from '@/actions/chat';
import type { DocumentoChat, FotoChat, Intesta, MembroVisto } from '@/lib/chat-tipi';
import { mega } from '@/lib/allegati';
import { Icona } from '../Icona';
import { BottoneModale, useModale } from '../Modale';
import { PiedeFinestra } from '../PiedeFinestra';
import { mostraToast } from '../Toast';
import { ElencoPersone, Faccia, FacciaChat, InGruppi, quando } from './pezzi';
import { Cima, SchedaPersona } from './SchedaPersona';
import { chiedi, messaggioErrore } from './vivo';

/** Quante foto si vedono subito. */
const POCHE = 8;
const COSA = {
  PRIVATA: 'Chat',
  GRUPPO: 'Gruppo',
  EVENTO: 'Attività',
  ROSA: 'Chat della rosa',
  NUOVI: 'Chat dei nuovi',
} as const;

/** Chi c'è, i documenti, le notifiche: quello che si apre toccando il nome della chat. */
export function InfoChat({
  chat,
  onCambiata,
  onSilenzia,
  onSalta,
  onVia,
}: {
  chat: Intesta;
  onCambiata: () => void;
  onSilenzia: () => void;
  /** Va a quel messaggio. */
  onSalta: (id: string) => void;
  /** La chat non c'è più, per me o per tutti. */
  onVia: () => void;
}) {
  const [documenti, setDocumenti] = useState<DocumentoChat[] | null>(null);
  const [foto, setFoto] = useState<FotoChat[] | null>(null);
  const [tutte, setTutte] = useState(false);

  useEffect(() => {
    chiedi<{ documenti: DocumentoChat[]; foto: FotoChat[] }>(`/api/chat/${chat.id}/documenti`)
      .then((d) => {
        setDocumenti(d.documenti);
        setFoto(d.foto);
      })
      .catch((e) => mostraToast(messaggioErrore(e), 'errore'));
  }, [chat.id]);

  const fai = async (p: Promise<EsitoChat>, poi = onCambiata) => {
    const e = await p.catch((): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' }));
    if (e.errore) mostraToast(e.errore, 'errore');
    else poi();
  };

  const impostazioni = (
    <>
      <div className="-mx-5">
        <button
          type="button"
          role="switch"
          aria-checked={!chat.silenziata}
          className="flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-surface2"
          onClick={onSilenzia}
        >
          <Icona nome={chat.silenziata ? 'silenzio' : 'avvisi'} size={18} />
          <span className="flex-1">Notifiche di questa chat</span>
          <span className={`relative h-6 w-10 shrink-0 rounded-full ${chat.silenziata ? 'bg-line' : 'bg-nvg'}`}>
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
                chat.silenziata ? 'left-1' : 'left-5'
              }`}
            />
          </span>
        </button>
        {chat.eventoId && (
          <Link
            href={`/calendario/${chat.eventoId}`}
            className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-surface2"
          >
            <Icona nome="calendario" size={18} /> Apri l’attività
          </Link>
        )}
      </div>

      <section>
        <p className="titolo-sezione">Foto</p>
        <p className="mb-2 text-sm text-muted">
          {foto === null ? 'Un momento…' : foto.length === 0 ? 'Ancora nessuna' : 'Toccandone una si va al messaggio'}
        </p>
        <div className="grid grid-cols-4 gap-1">
          {foto?.slice(0, tutte ? undefined : POCHE).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onSalta(f.id)}
              aria-label="Vai alla foto"
              className="aspect-square overflow-hidden rounded-md bg-surface2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        {!tutte && foto && foto.length > POCHE && (
          <div className="mt-2 flex justify-end">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setTutte(true)}>
              Altre {foto.length - POCHE}
            </button>
          </div>
        )}
      </section>

      <section>
        <p className="titolo-sezione">Documenti</p>
        <p className="mb-1 text-sm text-muted">
          {documenti === null
            ? 'Un momento…'
            : documenti.length === 0
              ? 'Ancora nessuno'
              : chat.eventoId
                ? 'Gli stessi dell’attività'
                : `${documenti.length === 1 ? '1 documento' : `${documenti.length} documenti`}`}
        </p>
        <ul className="-mx-5">
          {documenti?.map((d) => {
            const dentro = (
              <>
                <Icona nome="certificato" size={18} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{d.titolo}</span>
                  <span className="num block truncate text-xs text-muted">
                    {mega(d.peso)} · {d.chi ? `${d.chi}, ` : ''}
                    {quando(d.quando)}
                  </span>
                </span>
              </>
            );
            const classi = 'flex items-center gap-3 px-5 py-2 text-sm hover:bg-surface2';
            return (
              <li key={d.id}>
                {d.href.startsWith('/vedi') ? (
                  <Link href={d.href} className={classi}>
                    {dentro}
                  </Link>
                ) : (
                  <a href={d.href} download className={classi}>
                    {dentro}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </section>

    </>
  );

  // in una privata la scheda è quella della persona
  if (chat.tipo === 'PRIVATA' && chat.persona)
    return (
      <SchedaPersona id={chat.persona.id} inPrivata>
        {impostazioni}
      </SchedaPersona>
    );

  return (
    <div className="min-h-[70dvh] space-y-6">
      <Cima
        faccia={<FacciaChat tipo={chat.tipo} persona={chat.persona} size="xl" />}
        nome={
          <>
            <span className="min-w-0 break-words">{chat.nome}</span>
            {chat.tipo === 'GRUPPO' && chat.amministro && (
              <BottoneModale etichetta="Modifica il nome" className="shrink-0 p-1.5 text-muted hover:text-ink">
                <Nome chat={chat} onFatto={onCambiata} />
              </BottoneModale>
            )}
          </>
        }
        sotto={`${COSA[chat.tipo]}${chat.sotto ? ` · ${chat.sotto}` : ''}`}
      />
      {impostazioni}

      {chat.tipo !== 'PRIVATA' && (
        <Membri
          id={chat.id}
          membri={chat.membri}
          comando={chat.amministro}
          gruppo={chat.tipo === 'GRUPPO'}
          nota={
            chat.tipo === 'EVENTO'
              ? chat.aperta
                ? 'Le notifiche arrivano a chi risponde «ci sono» o «forse». La chat è aperta: la legge e ci scrive chiunque veda l’attività.'
                : 'Chi risponde «ci sono» o «forse» entra da solo, chi non viene esce. La chat è riservata: gli altri non la vedono.'
              : chat.tipo === 'ROSA'
                ? 'Chi è in rosa c’è da solo.'
                : chat.tipo === 'NUOVI'
                  ? 'I nuovi ci sono da soli, ed escono quando entrano in squadra.'
                  : undefined
          }
          onCambiata={onCambiata}
        />
      )}

      {chat.tipo === 'GRUPPO' && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          {chat.amministro && (
            <button
              type="button"
              className="btn-danger btn-sm"
              onClick={() =>
                window.confirm(`Elimino «${chat.nome}» per tutti, con i suoi messaggi? Non si torna indietro.`) &&
                void fai(eliminaGruppo(chat.id), onVia)
              }
            >
              Elimina il gruppo
            </button>
          )}
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() =>
              window.confirm(`Esci da «${chat.nome}»? Per rientrare serve che qualcuno ti aggiunga.`) &&
              void fai(esciDalGruppo(chat.id), onVia)
            }
          >
            Esci dal gruppo
          </button>
        </div>
      )}
    </div>
  );
}

/** Chi c'è in una chat, con chi si può aggiungere e togliere. */
export function Membri({
  id,
  membri,
  comando,
  gruppo,
  nota,
  onCambiata,
}: {
  id: string;
  membri: MembroVisto[];
  comando: boolean;
  gruppo: boolean;
  nota?: string;
  onCambiata: () => void;
}) {
  const fai = async (p: Promise<EsitoChat>) => {
    const e = await p.catch((): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' }));
    if (e.errore) mostraToast(e.errore, 'errore');
    else onCambiata();
  };
  return (
    <section>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="titolo-sezione">Chi c’è</p>
          <p className="text-sm text-muted">
            {membri.length === 1 ? '1 persona' : `${membri.length} persone`}
            {membri.some((m) => m.collegato) && (
              <span className="text-nvg"> · {membri.filter((m) => m.collegato).length} online</span>
            )}
          </p>
        </div>
        {comando && (
          <BottoneModale etichetta="Aggiungi" icona="aggiungi" titolo="Aggiungi persone" className="btn-ghost btn-sm">
            <Aggiungi id={id} dentro={membri.map((m) => m.id)} onFatto={onCambiata} />
          </BottoneModale>
        )}
      </div>
      {nota && <p className="mt-1 text-xs text-muted">{nota}</p>}
      <div className="mt-2">
        <InGruppi
          persone={membri}
          riga={(m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2 hover:bg-surface2">
              <BottoneModale
                etichetta={`Profilo di ${m.nome}`}
                titolo={`Profilo di ${m.nome}`}
                senzaTitolo
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                faccia={
                  <>
                    <span className="relative">
                      <Faccia p={m} size="md" />
                      {m.collegato && (
                        <span
                          title="Online"
                          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-nvg"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{m.io ? `${m.nome} (tu)` : m.nome}</span>
                      {m.admin && gruppo && <span className="block text-xs text-muted">Amministra</span>}
                      {!gruppo && m.aMano && <span className="block text-xs text-muted">Aggiunto a mano</span>}
                    </span>
                  </>
                }
              >
                <SchedaPersona id={m.id} />
              </BottoneModale>
              {comando && gruppo && !m.io && (
                <button
                  type="button"
                  className={`p-1.5 ${m.admin ? 'text-nvg' : 'text-muted hover:text-ink'}`}
                  aria-pressed={m.admin}
                  aria-label={m.admin ? `${m.nome} non amministra più` : `${m.nome} amministra il gruppo`}
                  title={m.admin ? 'Non amministra più' : 'Fallo amministrare'}
                  onClick={() => void fai(cambiaAdmin(id, m.id, !m.admin))}
                >
                  <Icona nome="scudo" size={17} />
                </button>
              )}
              {comando && m.aMano && !(gruppo && m.io) && (
                <button
                  type="button"
                  className="p-1.5 text-muted hover:text-danger"
                  aria-label={`Togli ${m.nome}`}
                  title="Togli"
                  onClick={() => window.confirm(`Tolgo ${m.nome} dalla chat?`) && void fai(togliPersona(id, m.id))}
                >
                  <Icona nome="elimina" size={17} />
                </button>
              )}
            </li>
          )}
        />
      </div>
    </section>
  );
}

function Aggiungi({ id, dentro, onFatto }: { id: string; dentro: string[]; onFatto: () => void }) {
  const modale = useModale();
  const [scelte, setScelte] = useState<string[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  return (
    <div>
      <div className="min-h-[55dvh]">
        <ElencoPersone
          scelte={scelte}
          tranne={dentro}
          chat={id}
          onTocca={(p) =>
            setScelte((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))
          }
        />
      </div>
      <PiedeFinestra>
        {errore && (
          <p role="alert" className="order-first w-full text-sm text-danger">
            {errore}
          </p>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={attende || scelte.length === 0}
          onClick={async () => {
            setAttende(true);
            const e = await aggiungiPersone(id, scelte).catch(
              (): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' }),
            );
            setAttende(false);
            if (e.errore) return setErrore(e.errore);
            onFatto();
            modale?.chiudi();
          }}
        >
          Aggiungi{scelte.length > 0 && ` (${scelte.length})`}
        </button>
      </PiedeFinestra>
    </div>
  );
}

function Nome({ chat, onFatto }: { chat: Intesta; onFatto: () => void }) {
  const modale = useModale();
  const [nome, setNome] = useState(chat.nome);
  const [errore, setErrore] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        const e = await rinominaGruppo(chat.id, nome).catch(
          (): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' }),
        );
        if (e.errore) return setErrore(e.errore);
        onFatto();
        modale?.chiudi();
      }}
    >
      <label className="block">
        <span className="label">Nome del gruppo</span>
        <input className="input" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} />
      </label>
      {errore && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errore}
        </p>
      )}
      <PiedeFinestra>
        <button className="btn-primary">Salva</button>
      </PiedeFinestra>
    </form>
  );
}
