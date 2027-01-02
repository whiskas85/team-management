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
import { SILENZI, type DocumentoChat, type Intesta, type MembroVisto } from '@/lib/chat-tipi';
import { mega } from '@/lib/allegati';
import { fmtDateTime } from '@/lib/format';
import { Icona } from '../Icona';
import { BottoneModale, useModale } from '../Modale';
import { PiedeFinestra } from '../PiedeFinestra';
import { mostraToast } from '../Toast';
import { ElencoPersone, Faccia, quando } from './pezzi';
import { chiedi, messaggioErrore } from './vivo';

const RIGA = 'flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-surface2';

/** Chi c'è, i documenti, le notifiche: quello che si apre toccando il nome della chat. */
export function InfoChat({
  chat,
  onCambiata,
  onVia,
}: {
  chat: Intesta;
  onCambiata: () => void;
  /** La chat non c'è più, per me o per tutti. */
  onVia: () => void;
}) {
  const [documenti, setDocumenti] = useState<DocumentoChat[] | null>(null);

  useEffect(() => {
    chiedi<{ documenti: DocumentoChat[] }>(`/api/chat/${chat.id}/documenti`)
      .then((d) => setDocumenti(d.documenti))
      .catch((e) => mostraToast(messaggioErrore(e), 'errore'));
  }, [chat.id]);

  const fai = async (p: Promise<EsitoChat>, poi = onCambiata) => {
    const e = await p.catch((): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' }));
    if (e.errore) mostraToast(e.errore, 'errore');
    else poi();
  };

  return (
    <div className="min-h-[65dvh] space-y-6">
      <div className="-mx-5">
        {chat.silenziata ? (
          <button
            type="button"
            role="switch"
            aria-checked={false}
            className={RIGA}
            onClick={async () => {
              try {
                await chiedi(`/api/chat/${chat.id}/stato`, { silenziata: false });
                onCambiata();
              } catch (e) {
                mostraToast(messaggioErrore(e), 'errore');
              }
            }}
          >
            <RigaNotifiche
              accese={false}
              sotto={
                chat.silenziataFino
                  ? `Silenziate fino a ${fmtDateTime(chat.silenziataFino)}`
                  : 'Silenziate per sempre'
              }
            />
          </button>
        ) : (
          <BottoneModale
            etichetta="Silenzia le notifiche"
            className={RIGA}
            faccia={<RigaNotifiche accese sotto="Accese" />}
          >
            <Silenzia id={chat.id} onFatto={onCambiata} />
          </BottoneModale>
        )}
        {chat.eventoId && (
          <Link
            href={`/calendario/${chat.eventoId}`}
            className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-surface2"
          >
            <Icona nome="calendario" size={18} /> Apri l’attività
          </Link>
        )}
      </div>

      {chat.tipo === 'GRUPPO' && chat.amministro && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="titolo-sezione">Nome del gruppo</p>
            <p className="truncate text-sm">{chat.nome}</p>
          </div>
          <BottoneModale etichetta="Modifica il nome" className="btn-ghost btn-sm">
            <Nome chat={chat} onFatto={onCambiata} />
          </BottoneModale>
        </div>
      )}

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

      {chat.tipo !== 'PRIVATA' && (
        <Membri
          id={chat.id}
          membri={chat.membri}
          comando={chat.amministro}
          gruppo={chat.tipo === 'GRUPPO'}
          nota={
            chat.tipo === 'EVENTO'
              ? 'Chi risponde «ci sono» o «forse» entra da solo, chi non viene esce.'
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
          </p>
        </div>
        {comando && (
          <BottoneModale etichetta="Aggiungi" icona="aggiungi" titolo="Aggiungi persone" className="btn-ghost btn-sm">
            <Aggiungi id={id} dentro={membri.map((m) => m.id)} onFatto={onCambiata} />
          </BottoneModale>
        )}
      </div>
      {nota && <p className="mt-1 text-xs text-muted">{nota}</p>}
      <ul className="-mx-5 mt-2">
        {membri.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-5 py-2 hover:bg-surface2">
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
        ))}
      </ul>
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

function RigaNotifiche({ accese, sotto }: { accese: boolean; sotto: string }) {
  return (
    <>
      <Icona nome={accese ? 'avvisi' : 'silenzio'} size={18} />
      <span className="min-w-0 flex-1">
        <span className="block">Notifiche di questa chat</span>
        <span className="block text-xs text-muted">{sotto}</span>
      </span>
      <span className={`relative h-6 w-10 shrink-0 rounded-full ${accese ? 'bg-nvg' : 'bg-line'}`}>
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${accese ? 'left-5' : 'left-1'}`}
        />
      </span>
    </>
  );
}

/** Per quanto: si riaccendono da sole, o restano spente finché non le si riaccende. */
function Silenzia({ id, onFatto }: { id: string; onFatto: () => void }) {
  const modale = useModale();
  const [quanto, setQuanto] = useState<string>('sempre');
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (attende) return;
        setAttende(true);
        try {
          await chiedi(`/api/chat/${id}/stato`, { silenziata: quanto });
          modale?.chiudi();
          onFatto();
        } catch (e) {
          setErrore(messaggioErrore(e));
          setAttende(false);
        }
      }}
    >
      <p className="text-sm text-muted">
        Gli altri non vedono che l’hai silenziata. I messaggi arrivano lo stesso: li trovi aprendo la chat.
      </p>
      <div role="radiogroup" aria-label="Per quanto" className="-mx-5 mt-3">
        {SILENZI.map((s) => (
          <label
            key={s.chiave}
            className="flex cursor-pointer items-center gap-3 px-5 py-3 text-sm hover:bg-surface2"
          >
            <input
              type="radio"
              name="quanto"
              className="h-5 w-5 accent-nvg"
              checked={quanto === s.chiave}
              onChange={() => setQuanto(s.chiave)}
            />
            {s.etichetta}
          </label>
        ))}
      </div>
      {errore && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errore}
        </p>
      )}
      <PiedeFinestra>
        <button className="btn-primary" disabled={attende}>
          Silenzia
        </button>
      </PiedeFinestra>
    </form>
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
