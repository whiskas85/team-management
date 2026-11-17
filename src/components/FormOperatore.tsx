import type { StatoOperatore } from '@prisma/client';
import { Campo } from './ui';
import { FormAzione } from './Form';
import { BottoneModale } from './Modale';
import { Invia } from './Bottone';
import { etichettaStato } from '@/lib/domain';
import { creaOperatore } from '@/actions/operatori';
import { CampoTelefono } from './CampoTelefono';

const STATI: StatoOperatore[] = [
  'SQUADRA',
  'NUOVO',
  'ATTESA_COMPILAZIONE',
  'ATTESA_ACCETTAZIONE',
  'SOSPESO',
  'RIFIUTATO',
  'DISABILITATO',
];

/**
 * Selezione dei ruoli: sono cumulabili, quindi caselle e non tendina. I ruoli
 * sono quelli della squadra (Sistema → Ruoli); Admin lo dà e lo toglie solo un
 * Admin, agli altri la casella resta ferma.
 */
export function SceltaRuoli({
  ruoli,
  attuali = [],
  puoDareAdmin,
}: {
  ruoli: { id: string; chiave: string | null; nome: string; descrizione: string | null }[];
  attuali?: string[];
  puoDareAdmin: boolean;
}) {
  return (
    <div>
      <p className="label">Ruoli (cumulabili)</p>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {ruoli.map((r) => {
          const bloccato = r.chiave === 'ADMIN' && !puoDareAdmin;
          return (
            <label
              key={r.id}
              className="flex items-start gap-2 rounded-md border border-line bg-surface2 px-3 py-2"
            >
              <input
                type="checkbox"
                name="ruoli"
                value={r.id}
                defaultChecked={attuali.includes(r.id)}
                disabled={bloccato}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
              />
              {/* una casella ferma non si invia: il ruolo che c'era resta */}
              {bloccato && attuali.includes(r.id) && (
                <input type="hidden" name="ruoli" value={r.id} />
              )}
              <span className="min-w-0">
                <span className="block text-sm">{r.nome}</span>
                {r.descrizione && (
                  <span className="block text-[11px] text-muted">{r.descrizione}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function SceltaStato({ attuale = 'SQUADRA' }: { attuale?: StatoOperatore }) {
  return (
    <Campo label="Stato">
      <select name="stato" defaultValue={attuale} className="input">
        {STATI.map((s) => (
          <option key={s} value={s}>
            {etichettaStato[s]}
          </option>
        ))}
      </select>
    </Campo>
  );
}

/**
 * Il pulsante che crea una persona, con la sua finestra.
 *
 * Sta in due posti — «Operatori» e «Nuovi» — perché è da lì che si guarda
 * quando ci si accorge che qualcuno manca, e mandare a cercare l'altra pagina
 * è il modo di far rimandare l'inserimento a dopo. Cambia solo lo stato di
 * partenza: chi apre dai contatti sta registrando qualcuno che si è affacciato
 * a un'open, non un atleta, e la tendina lo dice già da sé.
 *
 * È un componente solo e non due copie: i campi obbligatori sono gli stessi, e
 * due moduli gemelli prima o poi divergono su quello che conta.
 */
/**
 * Quello che una tessera federale sa gia' dire di una persona.
 *
 * Il portale restituisce il nominativo, a volte l'email e il comune: sono i
 * campi che il modulo puo' presentarsi gia' compilati. Telefono, data di
 * nascita e password la tessera non li ha, e restano da mettere — ma il nome
 * scritto a mano due volte e' il nome scritto sbagliato una volta.
 */
export type DaTessera = {
  numero: string;
  nome: string;
  cognome: string;
  email: string | null;
  luogoNascita: string | null;
};

/** Quello che un contatto sa già dire: l'abbiamo chiamato, ci ha dato i suoi dati. */
export type DaContatto = {
  id: string;
  nome: string;
  cognome: string | null;
  email: string | null;
  telefono: string;
  /** Già nel formato del campo data, AAAA-MM-GG. */
  dataNascita: string | null;
};

export function BottoneCreaOperatore({
  stato = 'SQUADRA',
  tessera,
  contatto,
  etichetta = 'Crea operatore',
  className,
  ruoli,
  puoDareAdmin = false,
}: {
  stato?: StatoOperatore;
  /** I ruoli che si possono scegliere: senza, chi entra in squadra nasce atleta. */
  ruoli?: { id: string; chiave: string | null; nome: string; descrizione: string | null }[];
  puoDareAdmin?: boolean;
  /**
   * Il contatto da cui nasce questo nuovo: il modulo arriva compilato con
   * quello che si sa, e salvando il contatto esce dall'elenco da chiamare.
   */
  contatto?: DaContatto;
  className?: string;
  /**
   * La tessera da cui nasce questa persona.
   *
   * Cambia due cose: il modulo arriva compilato con quello che il portale sa,
   * e **la tessera si aggancia da sola** appena la persona esiste. Senza, si
   * creava di la', si tornava di qua e si cercava il nome nella colonna: tre
   * passaggi in cui si abbina la tessera a un omonimo.
   */
  tessera?: DaTessera;
  etichetta?: string;
}) {
  return (
    <BottoneModale
      etichetta={etichetta}
      icona="operatori"
      titolo={
        tessera
          ? `Nuovo operatore da ${tessera.numero}`
          : contatto
            ? `${contatto.nome} diventa un nuovo`
            : 'Nuovo operatore'
      }
      larga
      className={className}
    >
      <FormAzione azione={creaOperatore}>
        {contatto && (
          <>
            <input type="hidden" name="contattoId" value={contatto.id} />
            <p className="mb-4 rounded-md border border-nvg/40 bg-nvg/10 px-3 py-2.5 text-sm">
              Da contatto a <strong className="text-ink">nuovo</strong>: gli creo l’accesso con i dati
              che abbiamo e la password la genero io. Quello che manca glielo chiede il gestionale al
              primo accesso. Salvando ti preparo il messaggio di benvenuto da mandargli.
            </p>
          </>
        )}
        {tessera && (
          <>
            <input type="hidden" name="tesseraNumero" value={tessera.numero} />
            <p className="mb-4 rounded-md border border-nvg/40 bg-nvg/10 px-3 py-2.5 text-sm">
              Nasce dalla tessera <strong className="num text-nvg">{tessera.numero}</strong>: entra{' '}
              <strong className="text-ink">in squadra</strong> e la tessera gli resta attaccata.
              Quello che il portale non sa — telefono, data di nascita, password — mettilo tu.
            </p>
          </>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo label="Nome *">
            <input name="nome" required className="input" defaultValue={tessera?.nome ?? contatto?.nome} />
          </Campo>
          <Campo label={contatto ? 'Cognome' : 'Cognome *'}>
            <input
              name="cognome"
              required={!contatto}
              className="input"
              defaultValue={tessera?.cognome ?? contatto?.cognome ?? undefined}
            />
          </Campo>
          <Campo label="Email *">
            <input
              name="email"
              type="email"
              required
              className="input"
              defaultValue={tessera?.email ?? contatto?.email ?? undefined}
            />
          </Campo>
          <Campo label="Callsign">
            <input name="callsign" className="input" />
          </Campo>
          <Campo label={contatto ? 'Telefono' : 'Telefono *'}>
            <CampoTelefono name="telefono" required={!contatto} defaultValue={contatto?.telefono} />
          </Campo>
          {/* dal contatto quello che non si sa resta vuoto: glielo chiede il
              gestionale al primo accesso, invece di bloccare qui */}
          <Campo label={contatto ? 'Data di nascita' : 'Data di nascita *'}>
            <input
              type="date"
              name="dataNascita"
              required={!contatto}
              className="input"
              defaultValue={contatto?.dataNascita ?? undefined}
            />
          </Campo>
          <Campo label={contatto ? 'Luogo di nascita' : 'Luogo di nascita *'}>
            <input
              name="luogoNascita"
              required={!contatto}
              className="input"
              defaultValue={tessera?.luogoNascita ?? undefined}
              placeholder={contatto ? 'se non lo sai, lo mette lui' : undefined}
            />
          </Campo>
          {!contatto && (
            <>
              <SceltaStato attuale={stato} />
              <Campo label="Password provvisoria *" span>
                <input name="password" type="text" minLength={8} required className="input" />
              </Campo>
            </>
          )}
        </div>

        {/* un contatto diventa un nuovo, senza incarichi: quelli arrivano
            quando entra in squadra */}
        {!contatto && ruoli && (
          <SceltaRuoli
            ruoli={ruoli}
            puoDareAdmin={puoDareAdmin}
            attuali={
              stato === 'SQUADRA' ? ruoli.filter((r) => r.chiave === 'ATLETA').map((r) => r.id) : []
            }
          />
        )}

        <Invia icona="aggiungi">{contatto ? 'Crea l’accesso' : 'Crea operatore'}</Invia>
        {!contatto && (
          <p className="text-xs text-muted">
            Comunica tu la password provvisoria: l’operatore potrà cambiarla dal suo profilo.
            Telefono, data e luogo di nascita servono per tesseramento e polizza: chiederli adesso
            costa un minuto, rincorrerli fra sei mesi molto di più.
          </p>
        )}
      </FormAzione>
    </BottoneModale>
  );
}
