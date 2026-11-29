import { BottoneElimina, CardRiga } from './CardRiga';
import { ContaOperatori } from './ContaOperatori';
import { ContoFraSquadre } from './ContoFraSquadre';
import { CondividiEvento } from './CondividiEvento';
import { BottoneModale } from './Modale';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Badge, Campo } from './ui';
import {
  aggiungiSquadraOspite,
  cambiaPermessiOspite,
  confermaIncassoOspite,
  segnaOperatoriOspite,
  togliSquadraOspite,
} from '@/actions/ospiti';
import { TendinaCerca } from './TendinaCerca';

export type Ospite = {
  id: string;
  nome: string;
  operatori: number | null;
  /** L'indirizzo completo della sua pagina: è quello che si manda fuori. */
  link: string;
  rispostoIl: string | null;
  /** Invitata col collegamento fra gestionali: l'attività è nel loro calendario. */
  collegata?: boolean;
  risposta?: string | null;
  accesso?: string | null;
  /** Se possono proporre altre squadre. */
  invitaAltri?: boolean;
  motivoRifiuto?: string | null;
  /** I «forse» che la squadra collegata ci manda, se li manda. */
  operatoriForse?: number | null;
  /** Quanto ci deve, se chiediamo un costo alle squadre ospiti. */
  dovuto?: string | null;
  /** La squadra ospite che l'ha proposta, se non l'abbiamo invitata noi. */
  propostaDa?: string | null;
  /** Il collegamento con loro è ancora una richiesta: l'invito parte quando accettano. */
  attendeCollegamento?: boolean;
  /** Il loro conto: dovuto, già in cassa, da confermare, scoperto. */
  conto?: { dovuto: number; incassati: number; inAttesa: number; scoperto: number } | null;
  /** I pagamenti che ci hanno segnalato e che aspettano una conferma. */
  daConfermare?: { id: string; testo: string }[];
  /** Chi guarda tiene la cassa degli ospiti: può confermare l'incasso. */
  puoConfermare?: boolean;
};

const RISPOSTA: Record<string, string> = {
  IN_ATTESA: 'Invitato',
  ACCETTATA: 'Accettato',
  RIFIUTATA: 'Rifiutato',
};

/**
 * Le squadre di fuori, dentro la scheda dell'attività.
 *
 * Ognuna ha **il suo link**, e non è un dettaglio tecnico: mandando lo stesso
 * indirizzo a tutti non si saprebbe mai chi ha risposto cosa, e il primo che
 * scrive un numero lo scriverebbe per tutti. Un link per squadra vuol dire una
 * riga per squadra, con accanto quello che ha detto.
 *
 * «Non ancora» è scritto apposta al posto di uno zero: una squadra che non ha
 * risposto e una che ha detto «non veniamo» richiedono due telefonate diverse.
 */
export function SquadreOspiti({
  eventId,
  ospiti,
  conosciute,
  puoGestire,
  puoCondividere = false,
}: {
  eventId: string;
  ospiti: Ospite[];
  /** Le squadre già in anagrafica, da scegliere invece di riscriverle. */
  conosciute: { id: string; nome: string; collegata?: boolean }[];
  puoGestire: boolean;
  /**
   * Può mandare via il link di una squadra già invitata, ma non invitarne o
   * toglierne.
   *
   * È il caso del **referente**: è il nome scritto nella scheda come persona a
   * cui chiedere, e il giorno prima è lui che si sente dire «non ci è arrivato
   * niente». Doverlo far chiedere a un team leader per rimandare un link che
   * esiste già è un giro che serve solo a far tardi. Invitare una squadra o
   * toglierla resta un'altra cosa: quella decide chi si gioca con chi.
   */
  puoCondividere?: boolean;
}) {
  if (!puoGestire && ospiti.length === 0) return null;

  const totale = ospiti.reduce((t, o) => t + (o.operatori ?? 0), 0);

  return (
    <div className="card">
      {/* Card con un elenco e un'aggiunta: il titoletto, sotto il riepilogo,
          e a destra il pulsante per aggiungere (la regola in CLAUDE.md) */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="titolo-sezione">Squadre ospiti</p>
          {ospiti.length > 0 && (
            <p className="num mt-0.5 text-xs text-muted">
              {totale} operatori annunciati da {ospiti.length}{' '}
              {ospiti.length === 1 ? 'squadra' : 'squadre'}
            </p>
          )}
        </div>
        {puoGestire && (
          <BottoneModale
            etichetta="Invita una squadra"
            icona="aggiungi"
            titolo="Invita una squadra"
            className="btn-primary btn-sm shrink-0"
          >
            <FormAzione azione={aggiungiSquadraOspite}>
              <input type="hidden" name="eventId" value={eventId} />

              <p className="text-sm text-muted">
                Scegline una fra quelle che conosciamo, oppure scrivi il nome di chi non è ancora in
                anagrafica. Il link si copia dalla riga, appena creata.
              </p>

              <Campo label="Squadra conosciuta" span>
                <TendinaCerca
                  name="squadraId"
                  vuota="— scrivo il nome a mano —"
                  cerca="Cerca una squadra…"
                  opzioni={conosciute.map((s) => ({
                    valore: s.id,
                    etichetta: s.nome,
                    sotto: s.collegata ? 'gestionale collegato' : null,
                  }))}
                />
              </Campo>

              {conosciute.some((s) => s.collegata) && (
                <div className="space-y-2 rounded-md border border-line p-3 text-sm sm:col-span-2">
                  <p className="text-xs text-muted">
                    Solo per le squadre col <strong>gestionale collegato</strong>: l’attività arriva
                    nel loro calendario, fra gli inviti, e si aggiorna da sola.
                  </p>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="accesso" value="VISUALIZZAZIONE" defaultChecked />
                    La vedono e basta
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="radio" name="accesso" value="GESTIONE" />
                    Possono anche modificarla
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="invitaAltri" />
                    Possono invitare altre squadre
                  </label>
                </div>
              )}

              <Campo label="Oppure il nome" span>
                <input name="nome" className="input" placeholder="Come si chiamano" />
              </Campo>

              <Invia icona="invita">Crea l’invito</Invia>
            </FormAzione>
          </BottoneModale>
        )}
      </div>

      {ospiti.length === 0 ? (
        <p className="text-sm text-muted">
          Nessuna squadra di fuori. Invitandone una si ottiene un link da mandare al loro referente:
          vedrà quando, dove e in quanti siamo, e dirà in quanti vengono.
        </p>
      ) : (
        <div className="space-y-2">
          {ospiti.map((o) => (
            <CardRiga
              key={o.id}
              titolo={
                o.collegata ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {o.nome}
                    <Badge
                      tono={
                        o.risposta === 'ACCETTATA'
                          ? 'ok'
                          : o.risposta === 'RIFIUTATA'
                            ? 'danger'
                            : 'warn'
                      }
                    >
                      {RISPOSTA[o.risposta ?? 'IN_ATTESA']}
                    </Badge>
                  </span>
                ) : (
                  o.nome
                )
              }
              sottotitolo={
                o.collegata
                  ? o.risposta === 'RIFIUTATA'
                    ? `${o.motivoRifiuto ? `«${o.motivoRifiuto}»` : 'Non hanno scritto perché'}${
                        o.rispostoIl ? ` · ${o.rispostoIl}` : ''
                      }`
                    : [
                        o.operatori !== null
                          ? `${o.operatori} presenti${
                              o.operatoriForse ? ` · ${o.operatoriForse} forse` : ''
                            } (dal loro gestionale)`
                          : 'Gestionale collegato',
                        o.accesso === 'GESTIONE' ? 'possono modificarla' : null,
                        o.invitaAltri ? 'possono invitare altre squadre' : null,
                        ...(o.daConfermare ?? []).map(
                          (v) => `segnalato ${v.testo} · da confermare`,
                        ),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                  : o.operatori === null
                    ? 'non ha ancora risposto'
                    : o.operatori === 0
                      ? `ha detto che non vengono · ${o.rispostoIl}`
                      : // chi gestisce ha già il numero grande accanto
                        puoGestire
                        ? `aggiornato ${o.rispostoIl}`
                        : `${o.operatori} operatori · ${o.rispostoIl}`
              }
              elimina={
                (puoGestire || puoCondividere) && (
                  // il numero sta nella card, grande, accanto al cestino: è
                  // la cosa per cui la riga esiste. Il link da mandare sta
                  // qui in alto con loro: da solo, sotto, faceva una fascia
                  // vuota per un pulsante
                  <span className="flex items-start gap-2 sm:gap-3">
                    {puoGestire && (
                      <ContaOperatori
                        nome={o.nome}
                        iniziale={o.operatori}
                        azione={segnaOperatoriOspite}
                        valori={{ id: o.id }}
                      />
                    )}
                    <span className="flex flex-col gap-1.5 sm:flex-row sm:gap-3">
                      {/* le collegate l'attività la ricevono nel loro gestionale */}
                      {(puoGestire ? !o.collegata : puoCondividere) && (
                        <CondividiEvento
                          indirizzo={o.link}
                          etichetta={`Condividi il link di ${o.nome}`}
                        />
                      )}
                      {puoGestire && (
                        <BottoneElimina
                          azione={togliSquadraOspite}
                          valori={{ id: o.id }}
                          conferma={`Togliere "${o.nome}" dagli ospiti? Il loro link smette di funzionare.`}
                          etichetta={`Togli ${o.nome} dagli ospiti`}
                        />
                      )}
                    </span>
                  </span>
                )
              }
              azioni={
                // sotto solo quello che riguarda le collegate: i permessi e
                // gli incassi da confermare
                puoGestire &&
                o.collegata &&
                (o.risposta !== 'RIFIUTATA' ||
                  (o.puoConfermare && (o.daConfermare ?? []).length > 0)) ? (
                  <>
                    {o.risposta !== 'RIFIUTATA' && (
                      <BottoneModale
                        etichetta="Permessi"
                        icona="chiave"
                        titolo={`Cosa può fare ${o.nome}`}
                        className="btn-ghost btn-sm"
                      >
                        <FormAzione azione={cambiaPermessiOspite} className="space-y-3 text-sm">
                          <input type="hidden" name="id" value={o.id} />
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="accesso"
                              value="VISUALIZZAZIONE"
                              defaultChecked={o.accesso !== 'GESTIONE'}
                            />
                            La vedono e basta
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="accesso"
                              value="GESTIONE"
                              defaultChecked={o.accesso === 'GESTIONE'}
                            />
                            Possono anche modificarla (titolo, date, luoghi, collegamenti)
                          </label>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              name="invitaAltri"
                              defaultChecked={!!o.invitaAltri}
                            />
                            Possono invitare altre squadre
                          </label>
                          <Invia icona="salva">Salva</Invia>
                        </FormAzione>
                      </BottoneModale>
                    )}
                    {o.puoConfermare &&
                      (o.daConfermare ?? []).map((v, i, tutti) => (
                        <FormAzione key={v.id} azione={confermaIncassoOspite} className="contents">
                          <input type="hidden" name="id" value={v.id} />
                          <Invia icona="incassa" className="btn-primary btn-sm">
                            {tutti.length > 1
                              ? `Conferma ${v.testo.split(' il ')[0]}`
                              : 'Conferma incasso'}
                          </Invia>
                        </FormAzione>
                      ))}
                  </>
                ) : undefined
              }
            >
              {(o.propostaDa || o.attendeCollegamento) && (
                <span className="flex flex-wrap gap-x-3 text-xs">
                  {o.propostaDa && <span className="text-muted">proposta da {o.propostaDa}</span>}
                  {o.attendeCollegamento && (
                    <span className="text-warn">
                      aspetta che accettino il collegamento: poi l’invito parte da solo
                    </span>
                  )}
                </span>
              )}
              {o.collegata && o.risposta !== 'RIFIUTATA' && o.conto && (
                <ContoFraSquadre conto={o.conto} />
              )}
            </CardRiga>
          ))}
        </div>
      )}
    </div>
  );
}
