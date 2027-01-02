'use client';

import { useEffect, useRef, useState } from 'react';
import { GiornoOra } from './GiornoOra';
import { Campo } from './ui';
import { CampoFile } from './CampoFile';
import { Icona, type NomeIcona } from './Icona';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { PiedeFinestra } from './PiedeFinestra';
import { creaSondaggio, modificaSondaggio } from '@/actions/sondaggi';

/**
 * Il modulo di un sondaggio, che comincia chiedendo **a cosa serve**.
 *
 * Una domanda vuota — «scrivi le opzioni» — costringe chi la fa a inventarsi
 * la forma ogni volta, e ogni volta viene diversa: chi chiede «quando
 * giochiamo» scrive tre date a mano nel testo, e poi dal risultato non nasce
 * niente perché quelle date sono parole. Chiedendo prima cosa si vuole
 * ottenere, il sondaggio nasce già della forma giusta, e alla fine sa
 * diventare un'attività.
 *
 * Tre strade, che sono le tre domande che si fanno davvero: quando ci si
 * trova, chi viene, e la scelta fra cose.
 */

type Forma = 'DATA' | 'PRESENZE' | 'DECISIONE' | 'TESTO';

const STRADE: { forma: Forma; titolo: string; sotto: string; icona: NomeIcona }[] = [
  {
    forma: 'DATA',
    titolo: 'Trovare una data',
    sotto: 'Si propone qualche giorno e si vede quando ci sono tutti. Dal risultato nasce l’attività, con dentro la data che ha vinto.',
    icona: 'calendario',
  },
  {
    forma: 'PRESENZE',
    titolo: 'Sapere chi viene',
    sotto: 'Ci sono, forse, non ci sono. Dal risultato nasce l’attività con già segnato chi ha detto di esserci.',
    icona: 'presente',
  },
  {
    forma: 'DECISIONE',
    titolo: 'Prendere una decisione',
    sotto: 'Sì o no, a maggioranza. Come «chi viene», ma senza il forse: si risponde anche dai pulsanti della notifica.',
    icona: 'approva',
  },
  {
    forma: 'TESTO',
    titolo: 'Scegliere fra cose',
    sotto: 'Le risposte le scrivi tu: la maglia, il posto dove si mangia, quello che serve.',
    icona: 'bozza',
  },
];

/** Quello che il gestionale propone da sé, perché non si parta dal foglio bianco. */
const PRECABLATO: Record<Forma, { domanda: string; opzioni: string[]; multipla: boolean }> = {
  DATA: { domanda: 'Quando giochiamo?', opzioni: [], multipla: true },
  PRESENZE: {
    domanda: 'Chi viene?',
    opzioni: ['Ci sono', 'Forse', 'Non ci sono'],
    multipla: false,
  },
  DECISIONE: { domanda: '', opzioni: ['Sì', 'No'], multipla: false },
  TESTO: { domanda: '', opzioni: ['', ''], multipla: false },
};

/** Un sondaggio già aperto, da modificare. Le date arrivano come aaaa-mm-ggThh:mm. */
export type SondaggioDaModificare = {
  id: string;
  tipo: Forma;
  domanda: string;
  dettaglio: string | null;
  destinatari: string;
  sceltaMultipla: boolean;
  segreto: boolean;
  proposteAperte: boolean;
  /** Se qualcuno ha già votato: il segreto allora non si può più spegnere. */
  conVoti: boolean;
  /** Ha già una copertina: si può tenere, cambiare o togliere. */
  copertina: boolean;
  copertinaTitolo: string | null;
  scadeIl: string;
  opzioni: { id: string; testo: string; quando: string }[];
};

/**
 * Il sondaggio nasce da una segnalazione: la domanda e il testo partono da
 * quelli, e fra le sue foto se ne può scegliere una come copertina.
 */
export type DaSegnalazione = {
  id: string;
  domanda: string;
  dettaglio: string;
  foto: { id: string; nome: string; indirizzo: string }[];
};

/** Una risposta del modulo: con l'id se c'era già, senza se è nuova. */
type Riga = { id: string; valore: string };

export function FormSondaggio({
  sondaggio,
  daSegnalazione,
  chat,
}: {
  sondaggio?: SondaggioDaModificare;
  daSegnalazione?: DaSegnalazione;
  /** Aperto da una chat: il sondaggio ci arriva come messaggio. */
  chat?: { id: string; rispostaA?: string | null; ancheSquadra: boolean; onFatto: () => void };
} = {}) {
  const modifica = !!sondaggio;
  const [forma, setForma] = useState<Forma | null>(sondaggio?.tipo ?? null);
  const [righe, setRighe] = useState<Riga[]>(
    sondaggio && sondaggio.tipo !== 'DATA'
      ? sondaggio.opzioni.map((o) => ({ id: o.id, valore: o.testo }))
      : [],
  );
  const [date, setDate] = useState<Riga[]>(
    sondaggio && sondaggio.tipo === 'DATA'
      ? sondaggio.opzioni.map((o) => ({ id: o.id, valore: o.quando }))
      : [
          { id: '', valore: '' },
          { id: '', valore: '' },
        ],
  );

  // dopo «Aggiungi» il cursore va nella casella nuova: la si aggiunge per
  // scriverci, e andarla a cercare col dito è un passaggio in più
  const elenco = useRef<HTMLDivElement>(null);
  const [daRiempire, setDaRiempire] = useState(0);
  useEffect(() => {
    if (!daRiempire) return;
    const caselle = elenco.current?.querySelectorAll<HTMLInputElement>(
      forma === 'DATA' ? 'input[type=date]' : 'input:not([type=hidden])',
    );
    caselle?.[caselle.length - 1]?.focus();
  }, [daRiempire]);

  const scegli = (f: Forma) => {
    setForma(f);
    setRighe(PRECABLATO[f].opzioni.map((valore) => ({ id: '', valore })));
    setDate([
      { id: '', valore: '' },
      { id: '', valore: '' },
    ]);
  };

  if (!forma) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted">Cosa vuoi ottenere?</p>
        {STRADE.map((s) => (
          <button
            key={s.forma}
            type="button"
            onClick={() => scegli(s.forma)}
            className="flex w-full items-start gap-3 rounded-lg border border-line bg-surface2 px-3 py-3 text-left transition-colors hover:border-nvg/50"
          >
            <span className="mt-0.5 shrink-0 text-nvg">
              <Icona nome={s.icona} size={18} />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium">{s.titolo}</span>
              <span className="mt-0.5 block text-xs text-muted">{s.sotto}</span>
            </span>
          </button>
        ))}
      </div>
    );
  }

  const base = PRECABLATO[forma];

  return (
    <FormAzione
      azione={
        modifica
          ? modificaSondaggio
          : async (prima, fd) => {
              const esito = await creaSondaggio(prima, fd);
              if (esito?.ok) chat?.onFatto();
              return esito;
            }
      }
    >
      {chat && <input type="hidden" name="chatId" value={chat.id} />}
      {chat?.rispostaA && <input type="hidden" name="rispostaA" value={chat.rispostaA} />}
      <input type="hidden" name="tipo" value={forma} />
      {sondaggio && <input type="hidden" name="id" value={sondaggio.id} />}
      {daSegnalazione && (
        <input type="hidden" name="segnalazioneId" value={daSegnalazione.id} />
      )}

      {/* il tipo non si cambia a sondaggio aperto: le risposte date a «chi
          viene?» non vogliono dire niente sotto «quando giochiamo?» */}
      {!modifica && (
        <button
          type="button"
          onClick={() => setForma(null)}
          className="text-xs text-muted hover:text-nvg"
        >
          ← cambia tipo di sondaggio
        </button>
      )}

      <Campo label="La domanda *" span>
        <input
          name="domanda"
          className="input"
          required
          maxLength={200}
          defaultValue={sondaggio?.domanda ?? daSegnalazione?.domanda ?? base.domanda}
          placeholder="es. Quando giochiamo a ottobre?"
        />
        <p className="mt-1 text-xs text-muted">
          È quello che si legge nella notifica: scrivila come la diresti a voce.
        </p>
      </Campo>

      <Campo label="Qualche parola in più" span>
        <textarea
          name="dettaglio"
          rows={2}
          defaultValue={sondaggio?.dettaglio ?? daSegnalazione?.dettaglio ?? ''}
          className="input"
          placeholder="Perché lo chiedi, cosa comporta rispondere"
        />
      </Campo>

      {/* --------------------------------------------------------- le risposte */}
      {forma === 'DATA' ? (
        <Campo label="Le date fra cui scegliere *" span>
          <div ref={elenco} className="space-y-2">
            {date.map((r, i) => (
              <div key={r.id || `nuova-${i}`} className="flex gap-2">
                <input type="hidden" name="opzioneId" value={r.id} />
                <GiornoOra
                  name="opzioneQuando"
                  className="min-w-0 flex-1"
                  valore={r.valore}
                  oraPredefinita="09:00"
                  onChange={(v) => {
                    const copia = [...date];
                    copia[i] = { ...r, valore: v };
                    setDate(copia);
                  }}
                />
                {/* il testo lo scrive il gestionale dalla data: chiederlo due
                    volte sarebbe una pignoleria */}
                <input type="hidden" name="opzioneTesto" value="" />
                {date.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setDate(date.filter((_, k) => k !== i))}
                    className="btn-ghost btn-sm shrink-0"
                    aria-label="Togli questa data"
                  >
                    <Icona nome="elimina" size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setDate([...date, { id: '', valore: '' }]);
              setDaRiempire((n) => n + 1);
            }}
            className="btn-ghost btn-sm mt-2"
          >
            <Icona nome="aggiungi" size={15} /> Aggiungi una data
          </button>
        </Campo>
      ) : forma === 'DECISIONE' ? (
        // sì o no, sempre: non c'è niente da scrivere
        <Campo label="Le risposte" span>
          <div className="flex gap-2">
            {(righe.length ? righe : base.opzioni.map((valore) => ({ id: '', valore }))).map(
              (r) => (
                <span
                  key={r.valore}
                  className="rounded-md border border-line bg-surface2 px-3 py-1.5 text-sm"
                >
                  {r.valore}
                </span>
              ),
            )}
          </div>
        </Campo>
      ) : (
        <Campo label="Le risposte possibili *" span>
          <div ref={elenco} className="space-y-2">
            {righe.map((r, i) => (
              <div key={r.id || `nuova-${i}`} className="flex gap-2">
                <input type="hidden" name="opzioneId" value={r.id} />
                <input
                  name="opzioneTesto"
                  className="input"
                  maxLength={120}
                  value={r.valore}
                  onChange={(e) => {
                    const copia = [...righe];
                    copia[i] = { ...r, valore: e.target.value };
                    setRighe(copia);
                  }}
                  placeholder={`Risposta ${i + 1}`}
                />
                <input type="hidden" name="opzioneQuando" value="" />
                {righe.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setRighe(righe.filter((_, k) => k !== i))}
                    className="btn-ghost btn-sm shrink-0"
                    aria-label="Togli questa risposta"
                  >
                    <Icona nome="elimina" size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setRighe([...righe, { id: '', valore: '' }]);
              setDaRiempire((n) => n + 1);
            }}
            className="btn-ghost btn-sm mt-2"
          >
            <Icona nome="aggiungi" size={15} /> Aggiungi una risposta
          </button>
        </Campo>
      )}

      {/* ----------------------------------------------------- la copertina */}
      <div className="space-y-3 rounded-lg border border-line p-3">
        <p className="text-sm font-medium">
          Copertina <span className="font-normal text-muted">— facoltativa</span>
        </p>
        {/* le foto della segnalazione: se ne sceglie una, e il sondaggio ne ha
            una copia sua. Una foto caricata qui sotto vince su questa scelta */}
        {daSegnalazione && daSegnalazione.foto.length > 0 && (
          <div>
            <p className="label">Dalla segnalazione</p>
            <div className="flex flex-wrap gap-2">
              <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-md border border-line text-center text-[11px] text-muted has-[:checked]:border-nvg has-[:checked]:text-nvg">
                <input type="radio" name="fotoSegnalazione" value="" className="sr-only" />
                Nessuna
              </label>
              {daSegnalazione.foto.map((f, i) => (
                <label
                  key={f.id}
                  title={f.nome}
                  className="relative h-20 w-20 cursor-pointer overflow-hidden rounded-md border-2 border-line has-[:checked]:border-nvg"
                >
                  <input
                    type="radio"
                    name="fotoSegnalazione"
                    value={f.id}
                    defaultChecked={i === 0}
                    className="sr-only"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.indirizzo} alt={f.nome} className="h-full w-full object-cover" />
                </label>
              ))}
            </div>
          </div>
        )}
        <CampoFile
          label={sondaggio?.copertina ? 'Cambia la foto' : 'Foto'}
          name="copertina"
          accept="image/jpeg,image/png,image/webp"
          estensioni={['.jpg', '.jpeg', '.png', '.webp']}
          maxBytes={10 * 1024 * 1024}
          aiuto="Si vede accanto al sondaggio, come una locandina; sul telefono in fondo. JPG, PNG o WEBP."
        />
        <Campo label="Titolo della copertina">
          <input
            name="copertinaTitolo"
            maxLength={120}
            defaultValue={sondaggio?.copertinaTitolo ?? ''}
            className="input"
            placeholder="es. Operazione Fallout — 18 ottobre"
          />
        </Campo>
        {sondaggio?.copertina && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="togliCopertina" className="h-4 w-4" />
            Togli la copertina
          </label>
        )}
      </div>

      {sondaggio?.destinatari === 'CHAT' || (chat && !chat.ancheSquadra) ? (
        <p className="text-sm text-muted">Risponde chi è nella chat.</p>
      ) : (
      <Campo label="Chi risponde" span>
        <select
          name="destinatari"
          className="input"
          defaultValue={sondaggio?.destinatari ?? (chat ? 'CHAT' : 'SQUADRA')}
        >
          {chat && <option value="CHAT">Chi è in questa chat</option>}
          <option value="SQUADRA">La squadra</option>
          <option value="NUOVI">I nuovi</option>
          <option value="TUTTI">Tutti, squadra e nuovi</option>
        </select>
        <p className="mt-1 text-xs text-muted">
          Chi non è fra i destinatari non lo vede nemmeno in elenco.
        </p>
      </Campo>
      )}

      <Campo label="Entro quando" span>
        <GiornoOra name="scadeIl" valore={sondaggio?.scadeIl ?? ''} oraPredefinita="20:00" />
        <p className="mt-1 text-xs text-muted">
          Passata la scadenza il sondaggio si chiude da solo e scende nello storico. La notifica
          dice quanto manca.
        </p>
      </Campo>

      {forma !== 'DECISIONE' && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="sceltaMultipla"
            defaultChecked={sondaggio?.sceltaMultipla ?? base.multipla}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            Si possono spuntare più risposte
            <span className="block text-xs text-muted">
              Su una domanda di date serve quasi sempre: uno può esserci sia sabato sia domenica.
            </span>
          </span>
        </label>
      )}

      {forma === 'TESTO' && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="proposteAperte"
            defaultChecked={sondaggio?.proposteAperte ?? false}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            Chi risponde può aggiungere una proposta
            <span className="block text-xs text-muted">
              Le tue risposte restano; in più ognuno può scriverne una sua, che vale anche come suo
              voto.
            </span>
          </span>
        </label>
      )}

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="segreto"
          defaultChecked={sondaggio?.segreto ?? false}
          // acceso con dei voti dentro, spegnerlo svelerebbe chi ha votato cosa
          disabled={!!sondaggio?.segreto && sondaggio.conVoti}
          className="mt-0.5 h-4 w-4 shrink-0"
        />
        {/* una casella disabilitata non viaggia col modulo: il valore lo porta questa */}
        {sondaggio?.segreto && sondaggio.conVoti && (
          <input type="hidden" name="segreto" value="on" />
        )}
        <span>
          Voto segreto
          <span className="block text-xs text-muted">
            {sondaggio?.segreto && sondaggio.conVoti
              ? 'Qualcuno ha già votato in segreto: non si può più togliere.'
              : 'Si vedono i conti, non chi ha votato cosa — nemmeno tu.'}
          </span>
        </span>
      </label>

      {modifica ? (
        <>
          <p className="text-xs text-muted">
            Correggere una risposta tiene i voti che ha; toglierla li cancella. Salvare non
            manda un nuovo avviso.
          </p>
          <PiedeFinestra>
            <Invia icona="salva">Salva le modifiche</Invia>
          </PiedeFinestra>
        </>
      ) : (
        <PiedeFinestra>
          <Invia icona="aggiungi">{chat ? 'Apri e manda' : 'Apri il sondaggio e avvisa'}</Invia>
        </PiedeFinestra>
      )}
    </FormAzione>
  );
}
