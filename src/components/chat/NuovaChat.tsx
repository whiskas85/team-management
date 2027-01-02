'use client';

import { useEffect, useState } from 'react';
import { apriPrivata, creaGruppo, salvaChiaveGif, togliChiaveGif, type EsitoChat } from '@/actions/chat';
import type { TemaApp } from '@/lib/aspetto-chat';
import type { MembroVisto } from '@/lib/chat-tipi';
import { AzioneBottone } from '../AzioneBottone';
import { Invia } from '../Bottone';
import { FormAzione } from '../Form';
import { useModale } from '../Modale';
import { PiedeFinestra } from '../PiedeFinestra';
import { ScegliAspetto } from './Aspetto';
import { ElencoPersone, scheda } from './pezzi';
import { Membri } from './InfoChat';
import { chiedi, messaggioErrore } from './vivo';

const RETE = (): EsitoChat => ({ errore: 'Niente rete: riprova fra poco.' });

/** Una persona, o un gruppo: si sceglie chi, e si è dentro. */
export function NuovaChat({
  privata,
  gruppi,
  onAperta,
}: {
  privata: boolean;
  gruppi: boolean;
  onAperta: (id: string) => void;
}) {
  const modale = useModale();
  const [gruppo, setGruppo] = useState(!privata);
  const [scelte, setScelte] = useState<string[]>([]);
  const [nome, setNome] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);

  const fai = async (p: () => Promise<EsitoChat>) => {
    if (attende) return;
    setAttende(true);
    const e = await p().catch(RETE);
    setAttende(false);
    if (e.errore || !e.id) return setErrore(e.errore ?? 'Qualcosa è andato storto: riprova.');
    modale?.chiudi();
    onAperta(e.id);
  };

  return (
    <div>
      <div className="min-h-[60dvh]">
        {privata && gruppi && (
          <div className="mb-4 flex gap-2">
            <button type="button" className={scheda(!gruppo)} onClick={() => setGruppo(false)}>
              Una persona
            </button>
            <button type="button" className={scheda(gruppo)} onClick={() => setGruppo(true)}>
              Un gruppo
            </button>
          </div>
        )}
        {gruppo && (
          <label className="mb-4 block">
            <span className="label">Nome del gruppo</span>
            <input className="input" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} />
          </label>
        )}
        {errore && !gruppo && (
          <p role="alert" className="mb-2 text-sm text-danger">
            {errore}
          </p>
        )}
        <ElencoPersone
          scelte={gruppo ? scelte : undefined}
          onTocca={(p) =>
            gruppo
              ? setScelte((s) => (s.includes(p.id) ? s.filter((x) => x !== p.id) : [...s, p.id]))
              : void fai(() => apriPrivata(p.id))
          }
        />
      </div>
      {gruppo && (
        <PiedeFinestra>
          {errore && (
            <p role="alert" className="order-first w-full text-sm text-danger">
              {errore}
            </p>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={attende}
            onClick={() => void fai(() => creaGruppo(nome, scelte))}
          >
            Crea il gruppo{scelte.length > 0 && ` (${scelte.length + 1})`}
          </button>
        </PiedeFinestra>
      )}
    </div>
  );
}

type Impostazioni = {
  squadra: boolean;
  chat: { id: string; nome: string; membri: MembroVisto[] }[];
  gif: { accesa: boolean } | null;
};

/**
 * Sfondo e tema, per tutti; a chi le gestisce, anche le chat della rosa e dei
 * nuovi viste da fuori e la chiave delle GIF.
 */
export function ImpostazioniChat({
  app,
  gestisce,
  onCambiata,
}: {
  app: TemaApp;
  gestisce: boolean;
  onCambiata: () => void;
}) {
  const [d, setD] = useState<Impostazioni | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  /** Meno uno, l'aspetto. */
  const [quale, setQuale] = useState(-1);
  const carica = () =>
    chiedi<Impostazioni>('/api/chat/impostazioni')
      .then(setD)
      .catch((e) => setErrore(messaggioErrore(e)));
  useEffect(() => {
    if (gestisce) void carica();
  }, [gestisce]);

  const schede = ['Sfondo e tema', ...(d?.chat.map((c) => c.nome) ?? []), ...(d?.gif ? ['GIF'] : [])];
  const c = d?.chat[quale];
  return (
    <div className="min-h-[65dvh]">
      {errore && (
        <p role="alert" className="text-sm text-danger">
          {errore}
        </p>
      )}
      {gestisce && !d && !errore && quale >= 0 && <p className="text-sm text-muted">Un momento…</p>}
      {schede.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {schede.map((s, i) => (
            <button key={s} type="button" className={scheda(i - 1 === quale)} onClick={() => setQuale(i - 1)}>
              {s}
            </button>
          ))}
        </div>
      )}
      {c && (
        <>
          <p className="mb-4 text-sm text-muted">
            Da qui decidi chi c’è. I messaggi li legge solo chi è dentro: per leggerli, aggiungiti.
          </p>
          <Membri
            id={c.id}
            membri={c.membri}
            comando
            gruppo={false}
            onCambiata={() => {
              void carica();
              onCambiata();
            }}
          />
        </>
      )}
      {quale < 0 && <ScegliAspetto app={app} />}
      {d?.gif && quale >= 0 && !c && (
        <div className="space-y-4 text-sm">
          <p>
            {d.gif.accesa
              ? 'Le GIF sono accese.'
              : 'Per cercare le GIF serve una chiave di GIPHY. È gratuita: si crea su developers.giphy.com, scegliendo «API».'}
          </p>
          <p className="text-muted">
            A GIPHY arrivano le parole cercate, senza dire chi le cerca. Le immagini però ogni telefono le
            prende direttamente da loro.
          </p>
          <FormAzione azione={async (p, fd) => {
            const e = await salvaChiaveGif(p, fd);
            if (e.ok) void carica();
            return e;
          }} restaAperto>
            <label className="block">
              <span className="label">Chiave di GIPHY</span>
              <input
                name="chiave"
                type="password"
                autoComplete="off"
                className="input"
                placeholder={d.gif.accesa ? 'Incollane una nuova per cambiarla' : ''}
              />
            </label>
            <div className="flex justify-end gap-2">
              <Invia icona="salva">Prova e salva</Invia>
            </div>
          </FormAzione>
          {d.gif.accesa && (
            <div className="flex justify-end">
              <AzioneBottone
                azione={async (p, fd) => {
                  const e = await togliChiaveGif(p, fd);
                  void carica();
                  return e;
                }}
                valori={{}}
                className="btn-danger btn-sm"
                conferma="Spengo le GIF? Nessuno potrà più cercarne."
              >
                Spegni le GIF
              </AzioneBottone>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
