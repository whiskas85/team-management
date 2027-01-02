'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { SondaggioVisto } from '@/lib/chat-tipi';
import { ContoAllaRovescia } from '../ContoAllaRovescia';
import { FormSondaggio } from '../FormSondaggio';
import { Icona } from '../Icona';
import { useModale } from '../Modale';
import { PiedeFinestra } from '../PiedeFinestra';
import { BadgeSegreto, VotoSondaggio } from '../VotoSondaggio';
import { chiedi, messaggioErrore } from './vivo';

/**
 * Un sondaggio del gestionale dentro un messaggio: le stesse risposte della sua
 * pagina, e da lì ci si arriva.
 */
export function SondaggioInChat({
  s,
  fermo,
  onVota,
}: {
  s: SondaggioVisto;
  /** La chat è chiusa: si guarda soltanto. */
  fermo: boolean;
  onVota: (scelte: string[]) => Promise<unknown>;
}) {
  return (
    <div className="w-72 max-w-full py-0.5">
      {s.copertina && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={s.copertina} alt="" loading="lazy" className="mb-2 h-32 w-full rounded-lg object-cover" />
      )}
      <p className="break-words font-semibold">{s.domanda}</p>
      {s.dettaglio && <p className="mt-0.5 whitespace-pre-wrap break-words text-sm text-ink/85">{s.dettaglio}</p>}
      <p className="mb-2 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        {!s.aperto ? 'Chiuso' : s.soloOsservo ? 'Non è rivolto a te' : s.multipla ? 'Più risposte' : 'Una risposta'}
        {s.segreto && <BadgeSegreto />}
        {s.aperto && s.scadeIl && (
          <ContoAllaRovescia scadenza={s.scadeIl} etichetta="si vota per" scaduto="voto chiuso" />
        )}
      </p>
      <VotoSondaggio
        inChat
        sondaggioId={s.id}
        opzioni={s.opzioni}
        miei={s.miei}
        aperto={s.aperto}
        sceltaMultipla={s.multipla}
        totale={s.votanti}
        puoProporre={s.proposte}
        soloOsservo={s.soloOsservo || fermo}
        manda={async (_, scelte) => {
          try {
            await onVota(scelte);
            return { ok: 'Salvato.' };
          } catch (e) {
            return { errore: messaggioErrore(e) };
          }
        }}
      />
      <p className="mt-2 text-xs text-muted">
        {s.votanti === 0 ? 'Nessuna risposta' : s.votanti === 1 ? '1 risposta' : `${s.votanti} risposte`}
        {' · '}
        <Link href={`/sondaggi/${s.id}`} className="text-nvg hover:underline">
          Apri il sondaggio
        </Link>
      </p>
    </div>
  );
}

type Aperto = { id: string; domanda: string; risposte: number };

/** Un sondaggio in chat: uno nuovo, con il modulo del gestionale, o uno che c'è già. */
export function MandaSondaggio({
  chat,
  rispostaA,
  onScelto,
  onFatto,
}: {
  chat: { id: string; sondaggiSquadra: boolean };
  rispostaA: string | null;
  onScelto: (id: string) => Promise<void>;
  onFatto: () => void;
}) {
  const [gia, setGia] = useState(false);
  const scheda = (attiva: boolean) =>
    `flex-1 rounded-md border px-3 py-2 text-sm ${
      attiva ? 'border-nvgdim bg-nvg/10 text-nvg' : 'border-line text-muted hover:text-ink'
    }`;
  return (
    <div className="flex min-h-[70dvh] flex-col">
      <div className="mb-4 flex gap-2">
        <button type="button" className={scheda(!gia)} aria-pressed={!gia} onClick={() => setGia(false)}>
          Nuovo
        </button>
        <button type="button" className={scheda(gia)} aria-pressed={gia} onClick={() => setGia(true)}>
          Già creato
        </button>
      </div>
      {gia ? (
        <ScegliSondaggio onScelto={onScelto} />
      ) : (
        <FormSondaggio chat={{ id: chat.id, rispostaA, ancheSquadra: chat.sondaggiSquadra, onFatto }} />
      )}
    </div>
  );
}

function ScegliSondaggio({ onScelto }: { onScelto: (id: string) => Promise<void> }) {
  const modale = useModale();
  const [suoi, setSuoi] = useState<Aperto[] | null>(null);
  const [scelto, setScelto] = useState<string | null>(null);
  const [cerca, setCerca] = useState('');
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  useEffect(() => {
    chiedi<{ sondaggi: Aperto[] }>('/api/chat/sondaggi')
      .then((d) => setSuoi(d.sondaggi))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, []);
  const trovati = suoi?.filter((s) => s.domanda.toLowerCase().includes(cerca.trim().toLowerCase()));
  return (
    <>
      <div className="flex-1">
        <input
          className="input mb-2"
          type="search"
          placeholder="Cerca un sondaggio"
          aria-label="Cerca un sondaggio"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
        />
        {!suoi && !errore && <p className="py-3 text-sm text-muted">Un momento…</p>}
        {trovati?.length === 0 && <p className="py-3 text-sm text-muted">Nessun sondaggio aperto.</p>}
        <ul className="-mx-5">
          {trovati?.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setScelto(s.id)}
                aria-pressed={scelto === s.id}
                className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-surface2"
              >
                <span className={scelto === s.id ? 'text-nvg' : 'text-muted'}>
                  <Icona nome={scelto === s.id ? 'concludi' : 'sondaggio'} size={20} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium">{s.domanda}</span>
                  <span className="num block text-xs text-muted">
                    {s.risposte === 1 ? '1 risposta' : `${s.risposte} risposte`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {errore && (
          <p role="alert" className="text-sm text-danger">
            {errore}
          </p>
        )}
      </div>
      <PiedeFinestra>
        <button
          type="button"
          className="btn-primary"
          disabled={attende || !scelto}
          onClick={async () => {
            setAttende(true);
            setErrore(null);
            try {
              await onScelto(scelto!);
              modale?.chiudi();
            } catch (e) {
              setErrore(messaggioErrore(e));
              setAttende(false);
            }
          }}
        >
          Manda
        </button>
      </PiedeFinestra>
    </>
  );
}
