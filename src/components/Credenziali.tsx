'use client';

import { useState } from 'react';
import { Icona } from './Icona';
import { mostraToast } from './Toast';
import { componiMessaggioAccesso, componiMessaggioBenvenuto } from '@/lib/messaggio-accesso';
import { mandaAccessoWhatsapp } from '@/actions/messaggi';

/**
 * Le credenziali appena generate, pronte da consegnare.
 *
 * Ricopiare a mano una password di dodici caratteri, con i trattini, davanti a
 * qualcuno che aspetta, è il modo più sicuro per sbagliarla e far tornare la
 * persona a chiedere. Qui si copia: il singolo campo se serve solo quello,
 * oppure il messaggio già scritto da incollare in chat.
 *
 * La scrittura negli appunti richiede una pagina sicura (https o localhost).
 * Dove non è possibile il testo resta comunque selezionabile a mano, e lo si
 * dice invece di lasciare un pulsante che non fa niente.
 */
export function Credenziali({
  utente,
  password,
  link,
  telefono,
  userId,
  indirizzo,
  benvenuto,
}: {
  utente: string;
  password: string;
  /** Il link che fa entrare una volta sola: quando c'è, nel messaggio va lui. */
  link?: string;
  /** Il suo numero, solo cifre col prefisso: apre la chat già scritta. */
  telefono?: string;
  /** Di chi sono: serve al ponte per sapere a chi scrivere. */
  userId?: string;
  /** L'indirizzo a cui collegarsi, per chi entrerà a mano. */
  indirizzo?: string;
  /** Persona appena creata: il messaggio è il benvenuto intero, password compresa. */
  benvenuto?: { nome: string };
}) {
  const [copiato, setCopiato] = useState<string | null>(null);
  const [fallito, setFallito] = useState(false);
  const [invio, setInvio] = useState<'fermo' | 'in corso' | 'fatto'>('fermo');

  /*
   * Nel messaggio la password non c'è.
   *
   * Scritta in chat resta lì per sempre, la legge chiunque si trovi quel
   * telefono in mano e va bene finché non viene cambiata. Il link invece vale
   * sette giorni, si spegne al primo uso e porta dritto alla scelta della
   * password: è la stessa comodità senza la coda.
   *
   * Resta scritto **come si chiama** questa persona per il gestionale — il suo
   * callsign, o l'email, o il telefono — perché al secondo accesso il link non
   * c'è più e bisogna sapere cosa scrivere nel primo campo.
   */
  const messaggio = benvenuto
    ? componiMessaggioBenvenuto({ nome: benvenuto.nome, utente, password, link, indirizzo })
    : componiMessaggioAccesso({ utente, password, link, indirizzo });

  /** Lo manda il numero della squadra, senza passare dal telefono di nessuno. */
  const mandaDalPonte = async () => {
    if (!userId || !link) return;
    setInvio('in corso');
    const esito = await mandaAccessoWhatsapp(
      userId,
      link,
      benvenuto ? { nome: benvenuto.nome, password } : undefined,
    );
    if (esito.errore) {
      mostraToast(esito.errore, 'errore');
      setInvio('fermo');
    } else {
      mostraToast(esito.ok ?? 'Messaggio mandato.', 'ok');
      setInvio('fatto');
    }
  };

  const copia = async (testo: string, cosa: string) => {
    try {
      await navigator.clipboard.writeText(testo);
      setCopiato(cosa);
      setFallito(false);
      setTimeout(() => setCopiato((c) => (c === cosa ? null : c)), 2000);
    } catch {
      setFallito(true);
    }
  };

  const Riga = ({
    etichetta,
    valore,
    tronca = false,
  }: {
    etichetta: string;
    valore: string;
    /** Solo il link si accorcia coi puntini: utente e password si leggono interi. */
    tronca?: boolean;
  }) => (
    <div className="flex items-center gap-2">
      <span className="w-16 shrink-0 text-[11px] uppercase tracking-[0.06em] text-muted">
        {etichetta}
      </span>
      {/* w-0 e flex-1: prende lo spazio che c'è e non uno di più. Con il solo
          min-w-0 il link lungo allargava lo stesso la colonna che lo contiene,
          e sul telefono la pagina usciva di lato */}
      <code
        className={`num w-0 min-w-0 flex-1 select-all ${tronca ? 'truncate' : 'break-all'} rounded bg-surface2 px-2 py-1 text-sm text-ink`}
      >
        {valore}
      </code>
      <button
        type="button"
        onClick={() => copia(valore, etichetta)}
        className="btn-ghost btn-sm shrink-0"
        title={`Copia ${etichetta.toLowerCase()}`}
      >
        {copiato === etichetta ? 'copiato' : 'copia'}
      </button>
    </div>
  );

  return (
    <div className="min-w-0 space-y-2 rounded-md border border-nvg/40 bg-nvg/5 p-3">
      {/* il benvenuto si legge prima di mandarlo: è quello che riceverà */}
      {benvenuto && (
        <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded bg-surface2 p-3 font-sans text-xs leading-relaxed text-ink">
          {messaggio}
        </pre>
      )}
      <Riga etichetta="Utente" valore={utente} />
      {link && <Riga etichetta="Link" valore={link} tronca />}
      {/* La password resta qui sotto, ma fuori dal messaggio: serve a dettarla
          a voce se il link non arriva o se la persona è davanti a te. */}
      <Riga etichetta="Password" valore={password} />

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
        {/* Lo manda il ponte, cioè il numero della squadra: chi riceve vede
            arrivare il messaggio da lì e non dal telefono personale di chi ha
            premuto. Se il ponte non è collegato l'azione lo dice, e resta la
            via di sotto. */}
        {telefono && userId && link && (
          <button
            type="button"
            onClick={mandaDalPonte}
            disabled={invio !== 'fermo'}
            className="btn-primary btn-sm"
          >
            <Icona nome="whatsapp" size={15} />
            {invio === 'in corso' ? 'Mando…' : invio === 'fatto' ? 'Mandato' : 'Invia su WhatsApp'}
          </button>
        )}
        <button
          type="button"
          onClick={() => copia(messaggio, 'Messaggio')}
          className={`btn-sm ${telefono && !benvenuto ? 'btn-ghost' : 'btn-primary'}`}
        >
          <Icona nome="carica" size={15} />
          {copiato === 'Messaggio' ? 'Messaggio copiato' : 'Copia il messaggio pronto'}
        </button>
        {/* La strada di sempre, che funziona anche col ponte spento: apre
            WhatsApp sul proprio telefono, con il messaggio già scritto. */}
        {telefono && benvenuto && (
          <a
            href={`https://wa.me/${telefono}?text=${encodeURIComponent(messaggio)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-ghost btn-sm"
          >
            <Icona nome="whatsapp" size={15} /> Apri WhatsApp col messaggio
          </a>
        )}
        {telefono && !benvenuto && (
          <a
            href={`https://wa.me/${telefono}?text=${encodeURIComponent(messaggio)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-muted underline hover:text-ink"
          >
            oppure apri la chat dal tuo telefono
          </a>
        )}
        {!telefono && <span className="text-[11px] text-muted">da incollare in chat</span>}
      </div>

      {fallito && (
        <p className="text-[11px] text-warn">
          Il browser non lascia scrivere negli appunti da questa pagina: seleziona il testo e copia
          a mano.
        </p>
      )}
    </div>
  );
}
