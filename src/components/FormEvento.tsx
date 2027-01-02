import { COLORI_TIPOLOGIA } from '@/lib/domain';
import type { ReactNode } from 'react';
import { Campo } from './ui';
import { inputDateTime } from '@/lib/format';
import { QuoteEvento } from './QuoteEvento';
import { CercaLuogo } from './CercaLuogo';
import { SceltaReferenti } from './SceltaReferenti';
import { InizioFine } from './InizioFine';
import { GiornoOra } from './GiornoOra';
import { OraRitrovo } from './OraRitrovo';
import { SchedeModulo } from './SchedeModulo';
import { RilascioNelModulo } from './RilascioNelModulo';
import type { VoceListino } from './CampiRichiesta';
import { TendinaCerca } from './TendinaCerca';

type CampoGioco = { id: string; nome: string; citta: string | null; attivo?: boolean };
type Tipologia = {
  id: string;
  nome: string;
  attivo?: boolean;
  descrizione?: string | null;
  colore?: string | null;
};

type Evento = {
  id: string;
  /** In bozza (CREATA) il modulo ha la scheda per rilasciarla. */
  status?: string;
  titolo: string;
  descrizione: string | null;
  tipoId: string | null;
  durataOre: number | null;
  inizio: Date;
  fine: Date | null;
  ritrovo: string | null;
  ritrovoNome?: string | null;
  ritrovoLat: number | null;
  ritrovoLng: number | null;
  oraRitrovo: Date | null;
  fieldId: string | null;
  luogo: string | null;
  luogoLat: number | null;
  luogoLng: number | null;
  costo: unknown;
  costoEsterni: unknown;
  /** Le voci del tariffario spuntate nelle due card. */
  vociSquadra?: string[];
  vociEsterni?: string[];
  /** Le quote aggiunte con il +, solo per questa attività. */
  vociAttivita?: {
    id: string;
    perEsterni: boolean;
    nome: string;
    importo: unknown;
    cassaId: string | null;
    scelta: boolean;
    perPolizza: boolean;
    cassa: { nome: string } | null;
  }[];
  /** Le quote delle altre casse: servono solo a sapere se ce n'è. */
  quoteCasse?: unknown[];
  stagioneId: string | null;
  maxPartecipanti: number | null;
  chiusuraIscrizioni: Date | null;
  /** Le polizze automatiche su questa attività: null segue l'impostazione generale. */
  assicuraAuto: boolean | null;
  /** La chat, aperta o riservata: null segue la tipologia. */
  chatAperta?: boolean | null;
  /** Quanti kit a noleggio per i nuovi: null, il noleggio non c'è. */
  kitNoleggio?: number | null;
  /** L'attività di cui questa fa parte, se qualcuno l'ha detto. */
  collegatoAId: string | null;
  note: string | null;
  linkRiunione: string | null;
  /** Riservata alla squadra o aperta a tutti: decide se serve la quota esterni. */
  visibilita?: string | null;
  /** Quanto chiediamo alle squadre ospiti collegate. */
  costoOspiti?: unknown;
  costoOspitiPer?: string | null;
  cassaOspitiId?: string | null;
  tipo?: { riunione: boolean } | null;
};

const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/**
 * Un gruppo di campi, con il suo titolo.
 *
 * Il modulo di un'attività ha quindici caselle: tutte in fila diventano un
 * muro in cui non si trova più niente. Divise per argomento — cosa si fa, chi
 * ci sta, dove, quanto costa — si compila quello che serve e si salta il resto.
 */
function Sezione({
  titolo,
  sottotitolo,
  evidenzia,
  children,
}: {
  titolo: string;
  sottotitolo?: string;
  /** Barra colorata sul bordo: si usa dove ci sono di mezzo dei soldi. */
  evidenzia?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-lg border border-line bg-surface/40 p-3 ${
        evidenzia ? 'border-l-2 border-l-warn' : ''
      }`}
    >
      <p className="titolo-sezione">{titolo}</p>
      {sottotitolo && <p className="mb-2 mt-0.5 text-[11px] text-muted">{sottotitolo}</p>}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${sottotitolo ? '' : 'mt-2'}`}>
        {children}
      </div>
    </div>
  );
}

/**
 * Campi condivisi tra creazione e modifica.
 *
 * In versione `compatto` (dentro il calendario) restano i campi essenziali, il
 * resto si compila poi. Con `soloLogistica` il modulo si riduce a quello che
 * può toccare un team leader: il titolo, dove si gioca e dove ci si trova —
 * quote, posti e destinatari restano di chi gestisce il calendario.
 */
export function FormEvento({
  campi,
  tipologie,
  listino,
  stagioneId,
  stagioni = [],
  evento,
  inizioPredefinito,
  compatto = false,
  soloLogistica = false,
  giorni = 1,
  conNuovi = false,
  casse = [],
  squadra = [],
  referenti = [],
  organizzatore,
  presenti = [],
  collegabili = [],
  condivisaDa,
  gestitaCon,
  soloInterno = false,
  schedeEsterne,
}: {
  /** Schede col contenuto fuori dal modulo, come gli allegati (SchedeModulo). */
  schedeEsterne?: { chiave: string; titolo: string }[];
  /** Tipologia riservata alla squadra: fra i rilasci manca «a tutti». */
  soloInterno?: boolean;
  campi: CampoGioco[];
  tipologie: Tipologia[];
  /**
   * Le attivita' vicine di data, a cui questa si puo' dichiarare legata.
   *
   * Solo quando si corregge un'attivita' che esiste gia': quando ne nasce una
   * non c'e' ancora niente a cui legarla, e chiederlo sarebbe una domanda
   * senza risposta.
   */
  collegabili?: { id: string; titolo: string; quando: string }[];
  /** Voci di tariffario con cui si compongono le due quote. */
  listino: VoceListino[];
  /** Stagione in cui l'attività vive: filtra il listino. */
  stagioneId: string | null;
  /** Le stagioni in cui si può metterla: la corrente e quelle che verranno. */
  stagioni?: { id: string; nome: string; corrente: boolean }[];
  evento?: Evento;
  inizioPredefinito?: string;
  compatto?: boolean;
  soloLogistica?: boolean;
  /** Giorni che l'attività occupa: le voci «al giorno» della quota contano per ognuno. */
  giorni?: number;
  /** Fra i partecipanti c'è un nuovo: la quota esterni serve anche sull'attività di squadra. */
  conNuovi?: boolean;
  /** Le casse a cui l'attività può chiedere una quota, oltre al club. */
  casse?: { id: string; nome: string }[];
  /** Gli atleti in rosa: fra loro si scelgono i referenti dell'attività. */
  squadra?: { id: string; nome: string; cognome: string; callsign: string | null }[];
  /** I referenti già scelti, per ritrovarli spuntati riaprendo il modulo. */
  referenti?: string[];
  /** Chi ha detto «ci sono»: fra i referenti si propongono per primi. */
  presenti?: string[];
  /**
   * La scelta dell'organizzatore (solo per chi gestisce il calendario): chi è
   * scelto e fra chi scegliere. L'organizzatore modifica e annulla l'attività.
   */
  organizzatore?: {
    scelto: string | null;
    candidati: { id: string; nome: string; cognome: string; callsign: string | null }[];
  };
  /**
   * Organizzata da un'altra squadra collegata: titolo, date, descrizione e
   * luoghi li decide lei e arrivano da soli. Qui restano le cose nostre.
   */
  condivisaDa?: string;
  /**
   * Organizzata da un'altra squadra che ci ha dato la gestione: i suoi campi
   * si modificano anche da qui, e la modifica va a lei. I costi per le squadre
   * ospiti restano suoi.
   */
  gestitaCon?: string;
}) {
  const bloccati = !!condivisaDa;
  const avvisoBloccati = bloccati && (
    <p className="text-xs text-muted sm:col-span-2">
      Titolo, date, descrizione e luoghi li decide <strong className="text-ink">{condivisaDa}</strong>:
      qui arrivano da soli quando li cambia.
    </p>
  );
  const conQuota =
    numero(evento?.costo) !== null ||
    numero(evento?.costoEsterni) !== null ||
    (evento?.quoteCasse?.length ?? 0) > 0;
  // le quote aggiunte con il +, divise per card
  const aggiunte = (perEsterni: boolean) =>
    (evento?.vociAttivita ?? [])
      .filter((v) => v.perEsterni === perEsterni)
      .map((v) => ({
        id: v.id,
        chiave: v.id,
        nome: v.nome,
        importo: Number(v.importo),
        cassaId: v.cassaId,
        cassa: v.cassa?.nome ?? null,
        scelta: v.scelta,
        perPolizza: v.perPolizza,
      }));

  // Su una riunione metà del modulo non c'entra: non c'è un punto di ritrovo da
  // raggiungere in macchina, non ci sono posti contati, non si paga. Nasconderli
  // non è togliere possibilità: è non far leggere quindici caselle per
  // compilarne quattro.
  const eRiunione = evento?.tipo?.riunione ?? false;

  const dove = (conReferenti = true) => (
    <Sezione
      titolo="Dove"
      sottotitolo="Il campo dall'elenco, oppure un indirizzo qualsiasi. E dove ci si trova prima."
    >
      {bloccati ? (
        <p className="text-xs text-muted sm:col-span-2">
          Campo, indirizzo e ritrovo li decide <strong className="text-ink">{condivisaDa}</strong>.
        </p>
      ) : (
        <>
      <Campo label="Campo">
        <TendinaCerca
          name="fieldId"
          defaultValue={evento?.fieldId ?? ''}
          vuota="— nessuno —"
          cerca="Cerca un campo o un paese…"
          opzioni={campi.map((c) => ({
            valore: c.id,
            etichetta: c.nome + (c.attivo === false ? ' (archiviato)' : ''),
            sotto: c.citta,
          }))}
        />
      </Campo>

      <CercaLuogo
        nome="luogo"
        etichetta="Oppure un indirizzo"
        valore={evento?.luogo}
        lat={evento?.luogoLat}
        lng={evento?.luogoLng}
        segnaposto="es. Fiera di Chieri, oppure un link di Maps"
        aiuto="Per quando non è un campo dell'elenco: una fiera, un parcheggio, la sede di un'altra squadra."
      />

      {eRiunione ? (
        <Campo label="Collegamento da remoto" span>
          <input
            name="linkRiunione"
            defaultValue={evento?.linkRiunione ?? ''}
            className="input"
            placeholder="https://meet.google.com/… — vuoto se ci si vede di persona"
          />
        </Campo>
      ) : (
        <>
          <CercaLuogo
            nome="ritrovo"
            etichetta="Indirizzo del ritrovo"
            valore={evento?.ritrovo}
            lat={evento?.ritrovoLat}
            lng={evento?.ritrovoLng}
            segnaposto="es. Autogrill A4 uscita Bergamo"
            aiuto="Scrivi l’indirizzo e premi Cerca, oppure incolla un link di Google Maps: il nome del posto si scrive da solo."
            nomePosto={{
              nome: 'ritrovoNome',
              valore: evento?.ritrovoNome,
              etichetta: 'Punto di ritrovo',
              segnaposto: 'es. Bar Puccini',
            }}
          />

          <OraRitrovo
            valore={inputDateTime(evento?.oraRitrovo)}
            giorno={inputDateTime(evento?.inizio).slice(0, 10)}
          />
        </>
      )}
        </>
      )}

      {/* I referenti stanno qui, con la logistica, e non fra le cose che
          decide solo l'admin: sono il nome a cui chiedere, cambiano da
          un'uscita all'altra, e spesso li si sistema il giorno prima —
          esattamente come il punto di ritrovo. */}
      {conReferenti && squadra.length > 0 && (
        <SceltaReferenti squadra={squadra} scelti={referenti} presenti={presenti} />
      )}
    </Sezione>
  );

  if (soloLogistica) {
    return (
      <>
        {evento && <input type="hidden" name="id" value={evento.id} />}
        <div className="space-y-4">
          <Sezione titolo="Cos'è">
            <Campo label="Titolo *" span>
              <input
                name="titolo"
                required
                defaultValue={evento?.titolo}
                className="input"
                placeholder="es. Op. Silent Ridge"
              />
            </Campo>
          </Sezione>
          {dove()}
        </div>
      </>
    );
  }

  // Le sezioni, una per scheda: aperto per modificare, il modulo si divide in
  // schede; nella creazione veloce dal calendario resta la sola prima.
  const cosa = (
        <Sezione titolo="Cos'è">
          {gestitaCon && (
            <p className="rounded-md border border-nvg/40 bg-nvg/5 px-3 py-2 text-xs sm:col-span-2">
              L’organizza <strong>{gestitaCon}</strong>, che ci ha dato la gestione: titolo, date,
              descrizione e luoghi che cambi qui vanno a loro, che li applicano e li rimandano a
              tutte le squadre invitate.
            </p>
          )}
          {bloccati ? (
            avvisoBloccati
          ) : (
            <Campo label="Titolo *" span>
              <input
                name="titolo"
                required
                defaultValue={evento?.titolo}
                className="input"
                placeholder="es. Op. Silent Ridge"
              />
            </Campo>
          )}

          <Campo label="Tipologia">
            <TendinaCerca
              name="tipoId"
              defaultValue={evento?.tipoId ?? ''}
              vuota="— nessuna —"
              cerca="Cerca una tipologia…"
              // anche con poche tipologie: il select del telefono non mostra colori e descrizioni
              sempre
              opzioni={tipologie.map((t) => ({
                valore: t.id,
                etichetta: t.nome + (t.attivo === false ? ' (disattivata)' : ''),
                // il colore del calendario e cosa vuol dire, per scegliere sapendo
                sotto: t.descrizione,
                colore: t.colore ? (COLORI_TIPOLOGIA[t.colore]?.tinta ?? null) : null,
              }))}
            />
          </Campo>

          {/* Quanto dura la gara sul volantino. Su una riunione non vuol
              dire niente, quindi lì non compare: il modulo è già lungo. */}
          {!eRiunione && !bloccati && (
            <Campo label="Durata dichiarata (ore)">
              <input
                type="number"
                name="durataOre"
                min="1"
                max="240"
                defaultValue={evento?.durataOre ?? ''}
                className="input"
                placeholder="24"
              />
              {/* Il punto di questo campo è che **non** deve tornare con le
                  date, e chi compila deve saperlo prima di cominciare a
                  dubitarne: una 24 ore si tiene occupata dal venerdì alla
                  domenica, perché quello spazio serve tutto. */}
              <span className="mt-1 block text-[11px] text-muted">
                Quella del volantino. Non deve tornare con inizio e fine: una 24h si blocca
                dal venerdì alla domenica, e va bene così.
              </span>
            </Campo>
          )}

          {!bloccati && (
            <InizioFine
              inizio={inputDateTime(evento?.inizio) || (inizioPredefinito ?? '')}
              fine={inputDateTime(evento?.fine)}
            />
          )}

          {/* La stagione: di solito quella in corso, ma la gara di settembre
              si organizza a giugno e appartiene all'anno dopo. Da qui dipendono
              anche le voci di listino con cui si compongono le quote. */}
          {stagioni.length > 0 && (
            <Campo label="Stagione">
              <select
                name="stagioneId"
                defaultValue={
                  evento?.stagioneId ??
                  stagioneId ??
                  stagioni.find((s) => s.corrente)?.id ??
                  stagioni[0].id
                }
                className="input"
              >
                {stagioni.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                    {s.corrente ? ' (in corso)' : ''}
                  </option>
                ))}
              </select>
            </Campo>
          )}

          {!bloccati && (
          <Campo label="Descrizione" span>
            <textarea
              name="descrizione"
              rows={compatto ? 2 : 3}
              defaultValue={evento?.descrizione ?? ''}
              className="input"
              placeholder="Cosa si fa, equipaggiamento richiesto, note logistiche…"
            />
          </Campo>
          )}
        </Sezione>
  );

  const chiCiSta = (
            <Sezione
              titolo="Chi ci sta"
              sottotitolo="I posti non chiudono le adesioni: chi avanza va in riserva."
            >
              <Campo label="Posti massimi">
                <input
                  name="maxPartecipanti"
                  type="number"
                  min="1"
                  defaultValue={evento?.maxPartecipanti ?? ''}
                  className="input"
                />
              </Campo>

              <Campo label="Chiusura adesioni">
                <GiornoOra
                  name="chiusuraIscrizioni"
                  valore={inputDateTime(evento?.chiusuraIscrizioni)}
                  giornoDa="inizio"
                  oraPredefinita="20:00"
                />
              </Campo>

              {/* Quando due attivita' sono la stessa giornata.
                  Il gestionale riconosce da solo quelle che si sovrappongono
                  nel tempo -- la PLR e la giocata della stessa domenica -- e
                  per quelle non serve dire niente. Questo campo e' per quello
                  che l'orologio non vede: la gara e il suo allenamento del
                  venerdi', due giornate della stessa trasferta. */}
              {collegabili.length > 0 && (
                <Campo label="Fa parte di" span>
                  <TendinaCerca
                    name="collegatoAId"
                    defaultValue={evento?.collegatoAId ?? ''}
                    vuota="Niente: è una giornata a sé"
                    cerca="Cerca un’attività…"
                    opzioni={collegabili.map((c) => ({ valore: c.id, etichetta: c.titolo, sotto: c.quando }))}
                  />
                  <p className="mt-1 text-xs text-muted">
                    Per le statistiche le due contano come un impegno solo: chi c&rsquo;era non ci
                    poteva stare due volte. Quelle che si sovrappongono nell&rsquo;orario lo fanno
                    gia&rsquo; da se&rsquo;.
                  </p>
                </Campo>
              )}

              <Campo label="Kit a noleggio per i nuovi">
                <input
                  name="kitNoleggio"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  className="input"
                  defaultValue={evento?.kitNoleggio ?? ''}
                  placeholder="Vuoto: niente noleggio"
                />
                <p className="mt-1 text-xs text-muted">
                  Quanti kit hai da noleggiare. I nuovi lo chiedono segnandosi, tu lo confermi o lo
                  rifiuti; il prezzo è la voce «Noleggio attrezzatura» del Tariffario.
                </p>
              </Campo>

              <Campo label="Chat dell’attività" span>
                <select
                  name="chatAperta"
                  className="input"
                  defaultValue={evento?.chatAperta == null ? '' : evento.chatAperta ? 'si' : 'no'}
                >
                  <option value="">Come dice la tipologia</option>
                  <option value="si">Aperta a chi vede l&rsquo;attivit&agrave;</option>
                  <option value="no">Riservata a chi partecipa</option>
                </select>
                <p className="mt-1 text-xs text-muted">
                  Aperta, le notifiche arrivano solo a chi partecipa. Riservata, gli altri non la
                  vedono. Aprendola si leggono anche i messaggi di prima: nella chat compare un avviso.
                </p>
              </Campo>

              {/* Le polizze automatiche, per questa sola giocata. Sta qui, fra
                  le cose che dicono come si comporta l'attivita', e non fra i
                  pulsanti: e' una decisione che si prende scrivendola, non
                  passando. */}
              <Campo label="Polizze dei nuovi" span>
                <select
                  name="assicuraAuto"
                  className="input"
                  defaultValue={
                    evento?.assicuraAuto === null || evento?.assicuraAuto === undefined
                      ? ''
                      : evento.assicuraAuto
                        ? 'si'
                        : 'no'
                  }
                >
                  <option value="">Come dice l&rsquo;impostazione generale</option>
                  <option value="si">Assicura da sola, poco prima</option>
                  <option value="no">Solo a mano, su questa attivit&agrave;</option>
                </select>
                <p className="mt-1 text-xs text-muted">
                  L&rsquo;interruttore generale sta nelle polizze giornaliere e vale per tutte.
                  Qui si decide per questa: vince su quello, in tutti e due i versi.
                </p>
              </Campo>
            </Sezione>
  );

  const pagamenti = (
            <Sezione
              titolo="Pagamenti"
              sottotitolo={
                conQuota
                  ? 'Questa attività ha una quota: chi si segna se la vedrà addebitata.'
                  : 'Lasciando vuoto, l’attività è gratuita.'
              }
              evidenzia={conQuota}
            >
              <div className="sm:col-span-2">
                <QuoteEvento
                  listino={listino}
                  stagioneId={evento?.stagioneId ?? stagioneId}
                  // riaprendo il modulo lo si ritrova com'era: le voci
                  // spuntate e le quote aggiunte con il +
                  vociSquadra={evento?.vociSquadra}
                  vociEsterni={evento?.vociEsterni}
                  vociAttivitaSquadra={aggiunte(false)}
                  vociAttivitaEsterni={aggiunte(true)}
                  casse={casse}
                  // su un'attività nuova la giocata degli esterni parte
                  // spuntata: è il caso normale, e chi vuole regalarla scrive
                  // zero
                  preselezionaEsterni={!evento}
                  // rilasciata alla sola squadra la quota esterni non serve, e
                  // tenerla lì si presta solo a sbagliare casella — a meno che
                  // non ci sia un nuovo forzato: allora è il suo prezzo
                  mostraEsterni={evento?.visibilita !== 'TEAM' || conNuovi}
                  giorni={giorni}
                />
              </div>
            </Sezione>
  );

  const ospiti = (
              <Sezione
                titolo="Squadre ospiti"
                sottotitolo="Il costo per le squadre collegate che invitiamo: lo pagano come squadra, con i nostri metodi di pagamento."
              >
                <Campo label="Costo (€)">
                  <input
                    name="costoOspiti"
                    type="number"
                    min="0"
                    step="0.5"
                    defaultValue={numero(evento?.costoOspiti) ?? ''}
                    className="input"
                    placeholder="vuoto = niente"
                  />
                </Campo>
                <Campo label="Come si conta">
                  <select
                    name="costoOspitiPer"
                    defaultValue={evento?.costoOspitiPer ?? 'OPERATORE'}
                    className="input"
                  >
                    <option value="OPERATORE">a operatore presente</option>
                    <option value="SQUADRA">per tutta la squadra</option>
                  </select>
                </Campo>
                <Campo label="In che cassa vanno" span>
                  <TendinaCerca
                    name="cassaOspitiId"
                    defaultValue={evento?.cassaOspitiId ?? ''}
                    vuota="Cassa del club"
                    cerca="Cerca una cassa…"
                    opzioni={casse.map((c) => ({ valore: c.id, etichetta: c.nome }))}
                  />
                  <span className="mt-1 block text-[11px] text-muted">
                    Gli ospiti vedono i metodi di pagamento di questa cassa, e l’incasso lo conferma
                    chi la tiene.
                  </span>
                </Campo>
              </Sezione>
  );

  const note = (
            <Sezione titolo="Note interne" sottotitolo="Le legge chi gestisce il calendario.">
              <Campo label="Note" span>
                <textarea
                  name="note"
                  rows={2}
                  defaultValue={evento?.note ?? ''}
                  className="input"
                />
              </Campo>
            </Sezione>
  );

  return (
    <>
      {evento && <input type="hidden" name="id" value={evento.id} />}

      <div className="space-y-4">
        {compatto ? (
          cosa
        ) : (
          <SchedeModulo
            esterne={schedeEsterne}
            schede={[
              { chiave: 'cosa', titolo: 'Cosa e quando', contenuto: cosa },
              { chiave: 'dove', titolo: 'Dove', contenuto: dove(false) },
              ...(squadra.length > 0 || organizzatore
                ? [
                    {
                      chiave: 'responsabili',
                      titolo: 'Responsabili',
                      contenuto: (
                        <Sezione
                          titolo="Responsabili"
                          sottotitolo="Chi tiene in mano l'attività: il nome a cui si chiede com'è la giornata."
                        >
                          {organizzatore && (
                            <div className="mb-5">
                              <input type="hidden" name="organizzatoreScelta" value="1" />
                              <Campo label="Organizzatore">
                                <TendinaCerca
                                  name="organizzatoreId"
                                  defaultValue={organizzatore.scelto ?? ''}
                                  vuota="— nessuno —"
                                  cerca="Cerca una persona…"
                                  sempre
                                  opzioni={[
                                    ...organizzatore.candidati.filter((c) => presenti.includes(c.id)),
                                    ...organizzatore.candidati.filter((c) => !presenti.includes(c.id)),
                                  ].map((c) => ({
                                    valore: c.id,
                                    etichetta: `${c.cognome} ${c.nome}` + (c.callsign ? ` · ${c.callsign}` : ''),
                                    gruppo: presenti.includes(c.id) ? 'Presenti' : 'Tutti',
                                  }))}
                                />
                              </Campo>
                              <p className="mt-1 text-[11px] text-muted">
                                Può modificare l’attività e annullarla, anche senza un ruolo che lo
                                permetta. Eliminarla no.
                              </p>
                            </div>
                          )}
                          {squadra.length > 0 && (
                            <SceltaReferenti squadra={squadra} scelti={referenti} presenti={presenti} />
                          )}
                        </Sezione>
                      ),
                    },
                  ]
                : []),
              ...(!eRiunione
                ? [
                    { chiave: 'partecipanti', titolo: 'Partecipanti', contenuto: chiCiSta },
                    {
                      chiave: 'pagamenti',
                      titolo: 'Pagamenti',
                      contenuto: (
                        <>
                          {pagamenti}
                          {!bloccati && !gestitaCon && ospiti}
                        </>
                      ),
                    },
                  ]
                : []),
              { chiave: 'note', titolo: 'Note', contenuto: note },
              // una bozza si rilascia anche da qui, salvando quello che si è
              // appena cambiato
              ...(evento?.status === 'CREATA'
                ? [
                    {
                      chiave: 'rilascio',
                      titolo: 'Rilascio',
                      contenuto: <RilascioNelModulo soloInterno={soloInterno} />,
                    },
                  ]
                : []),
            ]}
          />
        )}
      </div>
    </>
  );
}
