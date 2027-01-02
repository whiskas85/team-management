import { COLORI_TIPOLOGIA } from '@/lib/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { linkGiro, linkNaviga, linkPercorso, metaNaviga } from './Naviga';
import { NavigaMenu, type MetaNaviga } from './NavigaMenu';
import { Badge } from './ui';
import { Icona } from './Icona';
import { AdesioneEvento } from './AdesioneEvento';
import { AzioneBottone } from './AzioneBottone';
import { cambiaStatoEvento } from '@/actions/eventi';
import { fmtDateTime, fmtEuro, fmtTime, umanizza } from '@/lib/format';
import { etichettaEvento, tonoEvento, tonoRsvp } from '@/lib/domain';
import { BadgeOrganizzatore, type Organizzatore } from './BadgeOrganizzatore';
import { BadgeCambioOra } from './CambioOra';
import { BottoneModale } from './Modale';
import type { FaseAttivita } from '@/lib/giorni';

/** La mia macchinata, detta nella card: guido, salgo con qualcuno, mi offrono un posto. */
export type ViaggioInCard = {
  ruolo: 'autista' | 'passeggero' | 'invitato' | 'richiesto';
  /** Chi guida, se non sono io. */
  con: string | null;
  aBordo: number;
  /** Il mio punto di salita (passeggero) o l'arrivo (autista). */
  dove: string | null;
  ora: Date | null;
  /** Il link di Maps: l'itinerario intero per chi guida, il mio punto per chi sale. */
  naviga: string | null;
  /** Chi guida: i punti del giro in ordine (casa, tappe, arrivo), per allungarlo fino al campo. */
  punti?: string[];
  pagina: string;
  /** Passa a prendermi: senza punto vuol dire che non gli ho ancora detto dove. */
  prendo?: boolean;
};

export type EventoLista = {
  id: string;
  titolo: string;
  tipo: string;
  colore: string;
  /** Tipologia riservata alla squadra: non si rilascia a tutti. */
  soloInterno?: boolean;
  status: string;
  /** In corso, o finita e ancora da chiudere. Nulla prima e dopo. */
  fase: FaseAttivita | null;
  /** Quando è stato salvato l'ultimo appello (null: non ancora fatto). */
  appelloIl?: Date | null;
  /** Quanti l'appello ha segnato presenti. */
  presentiAppello?: number;
  visibilita: string | null;
  inizio: Date;
  /** Quando finisce, se lo si sa: per contare i giorni che occupa. */
  fine?: Date | string | null;
  costo: number | null;
  maxPartecipanti: number | null;
  titolari: number;
  /** Rilasciata, ancora da fare, e mai aperta da chi guarda. */
  nuovo: boolean;
  campo: string | null;
  lat: number | null;
  lng: number | null;
  indirizzo: string | null;
  presenti: number;
  forse: number;
  assenti: number;
  mioStato: string | null;
  miaNota: string | null;
  adesioniAperte: boolean;
  /** Rilasciata, ma non ci si segna più: il badge prende il posto dei pulsanti. */
  iscrizioniChiuse?: boolean;
  /** L'anno da completare per potersi segnare (l'iscrizione di prima è chiusa). */
  iscrizioneMancante?: string | null;
  /** Chi c'era davvero, dopo l'appello. Serve allo storico. */
  presenze: number;
  mancati: number;
  appelloFatto: boolean;
  mioPresente: boolean | null;
  /** Chi ha risposto cosa, col nick: l'elenco che si apre dai conteggi. */
  risposte?: { nome: string; status: string; presente: boolean | null }[];
  /** Perché è saltata: nello storico «annullata» da sola non dice niente. */
  motivoAnnullamento: string | null;
  /** Organizzata da un'altra squadra collegata: chi, col suo logo. */
  organizzatore?: Organizzatore | null;
  /** Quanto chiede chi organizza, se chiede qualcosa: «5,00 € a operatore». */
  /** Di un'altra squadra e a pagamento: lo vede solo l'admin, senza la cifra. */
  pagaOrganizzatore?: boolean;
  /** Su un invito ancora da decidere, quanto chiedono (solo per l'admin). */
  costoInvito?: string | null;
  costoChiesto?: { importo: number; per: 'OPERATORE' | 'SQUADRA' } | null;
  /** Il sondaggio da cui è nata, o aperto su di lei. */
  sondaggioId?: string | null;
  /** Ci hanno invitati su proposta di un'altra squadra ospite. */
  propostaDa?: string | null;
  /** La mia quota per l'attività (tutte le casse), se c'è. */
  quotaDovuta?: number | null;
  /** Saldata tutta: club e altre casse. */
  quotaSaldata?: boolean;
  /** Il ritrovo dell'attività, con la sua ora e il punto per Maps. */
  ritrovo?: string | null;
  ritrovoMeta?: string | null;
  oraRitrovo?: Date | null;
  /** La mia macchinata, se ne ho una. */
  viaggio?: ViaggioInCard | null;
  /** La sua chat, se chi guarda c'è dentro (lib/chat, conChat). */
  chat?: { id: string; nonLetti: number } | null;
};

/**
 * Dove porta il Naviga della card, e cosa c'è nel suo menu.
 *
 * La prima meta è quella del tocco, e cambia con chi guarda: chi guida ha
 * l'itinerario intero fino al campo, chi sale va al suo punto di salita, gli
 * altri passano dal ritrovo e arrivano al campo in un percorso solo. Le altre
 * sono per chi vuole andare dritto al campo, o solo al ritrovo.
 */
function meteNaviga(e: EventoLista): { etichetta: string; mete: MetaNaviga[] } | null {
  const campo = metaNaviga(e.lat, e.lng, e.indirizzo);
  const nomeCampo = e.campo ?? e.indirizzo;
  const ritrovo = e.ritrovoMeta ?? null;
  const v = e.viaggio;
  const mete: MetaNaviga[] = [];
  const alCampo = campo && {
    etichetta: 'Dritto al campo',
    sotto: nomeCampo,
    href: linkNaviga(campo),
  };
  const alRitrovo = ritrovo && {
    etichetta: 'Solo il ritrovo',
    sotto: e.ritrovo,
    href: linkNaviga(ritrovo),
  };

  if (v?.ruolo === 'autista' && v.punti?.length) {
    // il giro di chi guida finisce al campo, se l'arrivo non è già lì
    const punti = campo && v.punti[v.punti.length - 1] !== campo ? [...v.punti, campo] : v.punti;
    const tappe = Math.max(0, punti.length - 2);
    const giro = linkPercorso(punti);
    if (giro) {
      mete.push({
        etichetta: 'Itinerario',
        sotto: `${tappe === 1 ? '1 tappa' : `${tappe} tappe`}${nomeCampo ? `, poi ${nomeCampo}` : ''}`,
        href: giro,
      });
    }
    if (alRitrovo) mete.push(alRitrovo);
    if (alCampo) mete.push(alCampo);
    return mete.length ? { etichetta: 'Itinerario', mete } : null;
  }

  if (v?.ruolo === 'passeggero' && v.naviga) {
    mete.push({
      etichetta: v.prendo ? 'Dove ti prende' : 'Al punto di salita',
      sotto: v.dove,
      href: v.naviga,
    });
    if (alCampo) mete.push(alCampo);
    return { etichetta: 'Naviga', mete };
  }

  if (ritrovo && campo) {
    mete.push({
      etichetta: 'Ritrovo → campo',
      sotto: `${e.ritrovo ?? 'Ritrovo'}, poi ${nomeCampo ?? 'il campo'}`,
      href: linkGiro([ritrovo], campo),
    });
  }
  if (alRitrovo) mete.push(alRitrovo);
  if (alCampo) mete.push(alCampo);
  if (mete.length === 0) return null;
  // una meta sola: il pulsante dice qual è
  return { etichetta: !campo && ritrovo ? 'Ritrovo' : 'Naviga', mete };
}

/**
 * Un'attività rilasciata che non hai ancora aperto. Sparisce la prima volta
 * che la apri: lo segna la pagina dell'attività (SegnaEventoLetto).
 */
export function BadgeNuova() {
  return (
    <span title="Non l'hai ancora aperta">
      <Badge tono="ok">Nuova</Badge>
    </span>
  );
}

/**
 * Le tre risposte in un colpo d'occhio. Il numero dei presenti porta anche il
 * limite di posti, che è l'unico dato con un tetto.
 */
export function ContoAdesioni({
  e,
  size = 14,
}: {
  e: Pick<EventoLista, 'presenti' | 'forse' | 'assenti' | 'maxPartecipanti' | 'titolari'>;
  size?: number;
}) {
  return (
    <span className="flex items-center gap-2.5 text-[11px]">
      {/* Quanti si sono proposti, e — se i posti sono contati — quanti ne sono
          già stati schierati sul totale. "4 (1/2)" dice le due cose che
          servono: c'è gente, e la formazione è ancora da fare. Mettere solo
          "4/2" faceva sembrare che quattro fossero entrati in due posti. */}
      <span
        className="flex items-center gap-1 text-nvg"
        title={e.maxPartecipanti ? 'Disponibili (schierati / posti)' : 'Disponibili'}
      >
        <Icona nome="presente" size={size} />
        <span className="num">
          {e.presenti}
          {e.maxPartecipanti ? (
            <span className="text-muted">
              {' '}
              ({e.titolari}/{e.maxPartecipanti})
            </span>
          ) : (
            ''
          )}
        </span>
      </span>
      <span className="flex items-center gap-1 text-warn" title="Forse">
        <Icona nome="forse" size={size} />
        <span className="num">{e.forse}</span>
      </span>
      <span className="flex items-center gap-1 text-danger" title="Assenti">
        <Icona nome="assente" size={size} />
        <span className="num">{e.assenti}</span>
      </span>
    </span>
  );
}

/**
 * Dopo l'appello: a che ora è stato fatto, e quanti c'erano davvero a fronte
 * di quanti avevano detto «ci sono». Chi aveva detto no non interessa: quel
 * numero lo dicevano già le risposte. Prende il posto delle tre risposte, che
 * a quel punto sono solo una previsione superata.
 */
export function ContoAppello({
  e,
  size = 14,
}: {
  e: Pick<EventoLista, 'presenze' | 'presenti' | 'appelloIl'>;
  size?: number;
}) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
      <span
        className="flex items-center gap-1 text-nvg"
        title={`Presenti all'appello ${e.presenze} su ${e.presenti} che avevano detto «ci sono»`}
      >
        <Icona nome="presente" size={size} />
        <span className="num">
          <span className="font-semibold">{e.presenze}</span>
          <span className="text-muted">/{e.presenti}</span>
        </span>
      </span>
      <span className="text-muted">
        appello
        {e.appelloIl && (
          <>
            {' '}
            <span className="num">{fmtTime(e.appelloIl)}</span>
          </>
        )}
      </span>
    </span>
  );
}

/**
 * I conteggi delle risposte, o dell'appello, sono un pulsante: toccandoli si
 * apre l'elenco dei nick, semplice. Prima dell'appello sì, forse e no; dopo,
 * chi c'era e chi aveva detto sì ma non è risultato presente.
 */
function ChiHaRisposto({ e, appello }: { e: EventoLista; appello: boolean }) {
  const conti = appello ? <ContoAppello e={e} /> : <ContoAdesioni e={e} />;
  if (!e.risposte) return conti;
  const r = e.risposte;
  const gruppi = appello
    ? [
        {
          titolo: 'C’erano',
          tono: 'text-nvg',
          icona: 'presente' as const,
          nomi: r.filter((x) => x.presente === true),
        },
        {
          titolo: 'Avevano detto sì, ma non c’erano',
          tono: 'text-danger',
          icona: 'assente' as const,
          nomi: r.filter((x) => x.status === 'PRESENTE' && x.presente !== true),
        },
      ]
    : [
        {
          titolo: 'Sì',
          tono: 'text-nvg',
          icona: 'presente' as const,
          nomi: r.filter((x) => x.status === 'PRESENTE'),
        },
        {
          titolo: 'Forse',
          tono: 'text-warn',
          icona: 'forse' as const,
          nomi: r.filter((x) => x.status === 'FORSE'),
        },
        {
          titolo: 'No',
          tono: 'text-danger',
          icona: 'assente' as const,
          nomi: r.filter((x) => x.status === 'ASSENTE'),
        },
      ];
  return (
    <BottoneModale
      etichetta={appello ? 'Chi c’era' : 'Chi ha risposto'}
      titolo={`${appello ? 'Chi c’era' : 'Chi ha risposto'} · ${e.titolo}`}
      // si vede che si tocca: una pillola col bordo e la freccina, come i
      // pulsanti, e non solo dei numeri
      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface2 py-1 pl-2.5 pr-1.5 transition-colors hover:border-nvg/60 hover:bg-nvg/10"
      faccia={
        <>
          {conti}
          <span className="flex items-center gap-0.5 text-[11px] text-muted">
            chi
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="m9 6 6 6-6 6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </>
      }
    >
      <div className="space-y-5">
        {gruppi.map((g) => (
          <section key={g.titolo}>
            <p className={`mb-2 flex items-center gap-1.5 text-sm font-semibold ${g.tono}`}>
              <Icona nome={g.icona} size={16} />
              {g.titolo}
              <span className="num font-normal text-muted">· {g.nomi.length}</span>
            </p>
            {g.nomi.length === 0 ? (
              <p className="text-sm text-muted">Nessuno.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {g.nomi.map((x) => (
                  <li
                    key={x.nome}
                    className="rounded-full border border-line bg-surface2 px-2.5 py-1 text-sm"
                  >
                    {x.nome}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </BottoneModale>
  );
}

export function CardEvento({
  e,
  azioni,
  elimina,
  paga,
  puoChiudere = false,
}: {
  e: EventoLista;
  /**
   * Chi può cambiare lo stato (calendario.stato): su un'attività terminata, al
   * posto di Naviga, gli si propone di chiuderla.
   */
  puoChiudere?: boolean;
  azioni?: ReactNode;
  /** Il «Paga» della mia quota (PagaEvento): accanto ai pulsanti di presenza. */
  paga?: ReactNode;
  /**
   * Il cestino, in alto a destra all'altezza del titolo. Sta fuori dal link
   * della card — un pulsante dentro un link si preme aprendo la scheda — e ci
   * si appoggia sopra, con lo spazio lasciato libero apposta.
   */
  elimina?: ReactNode;
}) {
  // Una quota va vista **mentre si risponde**, non due righe più su in grigio:
  // uno preme "ci sono" e in quel momento deve sapere che sta prendendo un
  // impegno da dieci euro. Se le adesioni sono chiuse resta nel corpo, dove
  // c'è il resto dei dati.
  // la mia quota se c'è già (mi sono segnato), altrimenti quanto costa
  const importo = e.quotaDovuta ?? (e.costo !== null && e.costo > 0 ? e.costo : null);
  const quota = importo !== null && importo > 0 ? fmtEuro(importo) : null;
  const pagata = !!e.quotaSaldata && e.quotaDovuta !== null && e.quotaDovuta !== undefined;

  /*
   * Il piede sta in fondo, anche quando la card è più corta delle sue vicine.
   *
   * Le card stanno in una griglia, e in una griglia le celle di una riga sono
   * alte tutte quanto la più alta: una card senza campo e senza quota si
   * allunga per pareggiare quella accanto. Lo spazio in più cadeva **sotto** al
   * piede — una fascia di fondo card, più scura, larga quanto la riga dei
   * pulsanti: sembrava un secondo piede, vuoto.
   *
   * Si risolve dicendo che a crescere è il **corpo**: la card è una colonna, e
   * il corpo si prende lo spazio che avanza. Il piede torna appoggiato al
   * fondo, e l'aria in più finisce sotto al testo — dove per giunta è ancora
   * area cliccabile, perché il corpo è tutto un link all'attività.
   */
  const v = e.viaggio;
  // Finita, al campo non ci va più nessuno: niente Naviga, né ritrovo o
  // macchina. A chi può, la striscia propone di chiuderla (diventa
  // «Conclusa»), che è l'unica cosa che resta da fare
  const terminata = e.fase === 'terminata';
  const nav = terminata ? null : meteNaviga(e);
  const striscia = !terminata && (!!nav || !!v || !!e.ritrovo);
  // finita: niente bottoniera delle presenze. Nel piede, per chi può, l'appello
  // e la chiusura
  const chiusura = terminata && puoChiudere;
  // «Paga» va in fila ai pulsanti di presenza, quando ci sono
  const pagaQui = pagata ? null : paga;
  // Fatto l'appello, conta quello: chi l'ha fatto ha già detto se ci sono o
  // no, e i pulsanti per rispondere (o la mia vecchia risposta) direbbero
  // un'altra cosa. Vale anche mentre si gioca, non solo a giornata finita.
  const appello = e.appelloFatto;
  const segnato = appello && e.mioPresente !== null;
  const rispondi = !terminata && !segnato;
  const conPresenza =
    rispondi && (e.adesioniAperte || (e.iscrizioniChiuse && e.mioStato !== 'ASSENTE'));
  const piede = conPresenza || (e.iscrizioniChiuse && rispondi) || azioni || quota || chiusura;

  return (
    <div
      className="relative flex h-full flex-col rounded-lg border border-l-4 border-line bg-surface"
      // il colore della tipologia, come nel calendario: si riconosce a colpo d'occhio
      style={{ borderLeftColor: tinta(e.colore) }}
    >
      {elimina && <div className="absolute right-3 top-3 z-10">{elimina}</div>}
      <Link
        href={`/calendario/${e.id}`}
        className="block flex-1 rounded-t-lg p-4 pb-3 transition-colors hover:bg-surface2"
      >
        <div className={`flex items-start justify-between gap-3 ${elimina ? 'pr-11' : ''}`}>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em]">
              <TipoColorato tipo={e.tipo} colore={e.colore} />
              {e.visibilita === 'TUTTI' && <span className="text-warn"> · tutti</span>}
              {e.visibilita === 'TEAM' && <span className="text-muted"> · squadra</span>}
              {e.visibilita === 'INVITO' && <span className="text-muted"> · su invito</span>}
            </p>
            <h3 className="mt-1 break-words font-medium">{e.titolo}</h3>
            {e.organizzatore && (
              <p className="mt-1">
                <BadgeOrganizzatore organizzatore={e.organizzatore} />
              </p>
            )}
            {e.propostaDa && (
              <p className="mt-1 text-xs text-muted">
                Proposta da <strong className="text-ink">{e.propostaDa}</strong>
              </p>
            )}
            {e.pagaOrganizzatore && (
              <p className="mt-1">
                <Badge tono="warn">A pagamento{e.costoInvito ? ` · ${e.costoInvito}` : ''}</Badge>
              </p>
            )}
            <p className="mt-1 text-xs text-muted num">{fmtDateTime(e.inizio)}</p>
            {e.status !== 'ANNULLATA' && <BadgeCambioOra inizio={e.inizio} fine={e.fine} />}
            {e.campo && <p className="text-xs text-muted">{e.campo}</p>}
          </div>
          {/* una rilasciata già cominciata dice a che punto è: in corso, o
              finita e ancora da chiudere */}
          {/* «Rilasciata» non si scrive: è lo stato normale di tutto quello
              che si vede, e un badge uguale su ogni scheda non dice niente. Si
              scrive invece «Nuova» finché non l'hai aperta — è quella la cosa
              che fa venire voglia di entrare — e sparisce appena lo fai. */}
          {e.fase ? (
            <Badge tono={e.fase === 'in corso' ? 'ok' : 'warn'}>
              {e.fase === 'in corso' ? 'In corso' : 'Terminata'}
            </Badge>
          ) : e.status === 'RILASCIATA' ? (
            e.nuovo && <BadgeNuova />
          ) : (
            <Badge tono={tonoEvento[e.status] ?? 'neutro'}>
              {etichettaEvento[e.status] ?? umanizza(e.status)}
            </Badge>
          )}
        </div>
      </Link>

      {/* un invito di un'altra squadra non ha ancora presenze: al loro
          posto, nel piede, la risposta da dare */}
      {e.status !== 'INVITATA' && (
        <div className="mx-4 mb-4 flex flex-wrap items-center gap-3 border-t border-line pt-3">
          {/* dopo l'appello, chi c'è davvero al posto delle risposte */}
          <ChiHaRisposto e={e} appello={appello} />
          <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {terminata || segnato ? (
              // finita, o fatto l'appello: niente più pulsanti, la mia presenza
              // la dice un badge. Dopo l'appello vale quello che ha segnato,
              // prima la risposta
              e.mioPresente === true ? (
                <Badge tono="ok">{terminata ? 'C’eri' : 'Ci sei'}</Badge>
              ) : e.mioPresente === false ? (
                <Badge tono="danger">{terminata ? 'Non c’eri' : 'Non ci sei'}</Badge>
              ) : e.mioStato ? (
                <Badge tono={tonoRsvp[e.mioStato] ?? 'neutro'}>{umanizza(e.mioStato)}</Badge>
              ) : (
                <Badge tono="neutro">Non hai risposto</Badge>
              )
            ) : (
              !e.adesioniAperte &&
              (e.iscrizioneMancante ? (
                <Badge tono="warn">Iscrizione {e.iscrizioneMancante} da completare</Badge>
              ) : e.mioStato ? (
                <Badge tono={tonoRsvp[e.mioStato] ?? 'neutro'}>{umanizza(e.mioStato)}</Badge>
              ) : (
                <Badge tono="neutro">Da rispondere</Badge>
              ))
            )}
            {/* la chat sempre per ultima a destra: lo stesso posto su ogni card */}
            {e.chat && (
              <Link href={`/chat/${e.chat.id}`} className="btn-ghost btn-sm">
                <Icona nome="commento" size={15} /> Chat
                {e.chat.nonLetti > 0 && (
                  <span
                    className="num min-w-5 rounded-full bg-nvg px-1.5 text-center text-xs font-semibold leading-5 text-bg"
                    aria-label={`${e.chat.nonLetti} da leggere`}
                  >
                    {e.chat.nonLetti > 99 ? '99+' : e.chat.nonLetti}
                  </span>
                )}
              </Link>
            )}
          </span>
        </div>
      )}

      {/* Dove si va e quanto costa: sono cose da leggere, e stanno in una
          fascia loro. Il «Ci sei?» non c'è più — i tre pulsanti qui sotto la
          domanda la fanno da soli, e quello scelto resta acceso: scriverlo
          anche a parole era dire due volte la stessa cosa. */}
      {striscia && !terminata && (
        <div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
          {/* In macchina il punto che conta è dove si sale, non il ritrovo
              dell'attività: chi guida ha l'itinerario intero. */}
          <div className="min-w-0 flex-1 text-xs">
            {v ? (
              <div className="flex items-start gap-2">
                <span className="mt-px shrink-0 text-nvg">
                  <Icona nome="macchina" size={15} />
                </span>
                <span className="min-w-0">
                  {v.ruolo === 'autista' ? (
                    <>
                      <strong className="text-ink">Guidi tu</strong>
                      <span className="text-muted"> · {v.aBordo} a bordo</span>
                    </>
                  ) : v.ruolo === 'passeggero' ? (
                    <>
                      In macchina con <strong className="text-ink">{v.con}</strong>
                      <span className="block text-muted">
                        {v.dove
                          ? `${v.prendo ? 'Ti prende a: ' : 'Ritrovo: '}${v.dove}${v.ora ? ` · ore ${fmtTime(v.ora)}` : ''}`
                          : v.prendo
                            ? 'Digli dove passare a prenderti'
                            : 'Ritrovo da decidere'}
                      </span>
                    </>
                  ) : v.ruolo === 'richiesto' ? (
                    <span className="text-muted">
                      Hai chiesto un passaggio a <strong className="text-ink">{v.con}</strong>
                    </span>
                  ) : (
                    <>
                      <strong className="text-ink">{v.con}</strong>
                      <span className="text-muted"> ti offre un passaggio</span>
                    </>
                  )}
                  <Link href={v.pagina} className="mt-0.5 block text-nvg hover:underline">
                    {v.ruolo === 'invitato' ? 'Rispondi ›' : 'Il viaggio ›'}
                  </Link>
                </span>
              </div>
            ) : (
              e.ritrovo && (
                <p className="text-muted">
                  Ritrovo: <span className="text-ink">{e.ritrovo}</span>
                  {e.oraRitrovo && ` · ore ${fmtTime(e.oraRitrovo)}`}
                  {e.campo && <span className="block">poi {e.campo}</span>}
                </p>
              )
            )}
          </div>
          {nav && <NavigaMenu etichetta={nav.etichetta} mete={nav.mete} />}
        </div>
      )}

      {/* Il piede: qui si fa. La risposta e — per chi gestisce — il rilascio
          di una bozza, tutto allineato a destra come in tutte le card. */}
      {piede && (
        <div className="flex flex-wrap items-center justify-end gap-2 rounded-b-[calc(0.5rem-1px)] border-t border-line bg-ink/[0.045] px-4 py-3 [&>div]:justify-end">
          {chiusura && (
            <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2 border-b border-line pb-3 [justify-content:flex-start!important]">
              {/* chiusa, l'appello non si fa più: prima va detto se c'è */}
              <p className="min-w-0 flex-1 text-xs text-muted">
                {e.appelloIl ? (
                  <>
                    <span className="text-nvg">
                      Appello <span className="num">{fmtTime(e.appelloIl)}</span> ·{' '}
                      <span className="num">
                        {e.presentiAppello ?? 0}/{e.presenti}
                      </span>
                    </span>
                    <span className="block">È finita: chiudila, così passa fra le concluse.</span>
                  </>
                ) : (
                  <>
                    <span className="text-warn">Appello non ancora fatto</span>
                    <span className="block">Fallo prima di chiuderla: dopo non si può più.</span>
                  </>
                )}
              </p>
              {!e.appelloIl && (
                <Link href={`/calendario/${e.id}`} className="btn-primary btn-sm shrink-0">
                  Fai l’appello
                </Link>
              )}
              <AzioneBottone
                azione={cambiaStatoEvento}
                valori={{ id: e.id, status: 'CONCLUSA' }}
                icona="chiudi"
                conferma={
                  e.appelloIl
                    ? undefined
                    : 'L’appello non è stato fatto: chiudendola non si potrà più fare. Chiuderla lo stesso?'
                }
                className={`${e.appelloIl ? 'btn-primary' : 'btn-ghost'} btn-sm shrink-0`}
              >
                Chiudila
              </AzioneBottone>
            </div>
          )}
          {/* Quanto costa, a sinistra: la cifra colorata (da pagare o
              pagata), e accanto «Pagato» quando è saldata. */}
          {quota && (
            <span className="mr-auto flex items-center gap-2">
              <span className={`num text-sm font-semibold ${pagata ? 'text-nvg' : 'text-warn'}`}>
                {quota}
              </span>
              {pagata && <Badge tono="ok">Pagato</Badge>}
            </span>
          )}
          {e.adesioniAperte && rispondi && (
            <AdesioneEvento
              eventId={e.id}
              scelta={e.mioStato}
              nota={e.miaNota}
              pieno={!!e.maxPartecipanti && e.presenti >= e.maxPartecipanti}
              compatta
              accanto={pagaQui}
            />
          )}
          {e.iscrizioniChiuse && rispondi && <BadgeIscrizioniChiuse />}
          {/* chiuse: resta solo «non ci sono», per chi non lo ha già detto */}
          {e.iscrizioniChiuse && rispondi && e.mioStato !== 'ASSENTE' && (
            <AdesioneEvento
              eventId={e.id}
              scelta={e.mioStato}
              nota={e.miaNota}
              pieno={false}
              compatta
              soloNo
              accanto={pagaQui}
            />
          )}
          {/* il «Paga» da solo, quando non ci sono pulsanti di presenza */}
          {!conPresenza && pagaQui}
          {azioni}
        </div>
      )}
    </div>
  );
}

/**
 * Un'attività finita, in riga.
 *
 * Nello storico non si risponde e non si schiera più nessuno: quello che
 * serve è **chi c'era davvero**, quanto è costata e com'è andata a finire.
 * I pulsanti di partecipazione e le azioni di gestione qui non hanno niente
 * da fare, e messi in fondo a una riga vecchia si premono per sbaglio.
 */
export function RigaStorico({ e }: { e: EventoLista }) {
  return (
    <tr>
      <td>
        <Link href={`/calendario/${e.id}`} className="font-medium hover:text-nvg">
          {e.titolo}
        </Link>
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em]">
          <TipoColorato tipo={e.tipo} colore={e.colore} />
        </p>
        {e.organizzatore && <BadgeOrganizzatore organizzatore={e.organizzatore} />}
        {e.motivoAnnullamento && (
          <p className="mt-0.5 text-[11px] text-danger">Annullata: {e.motivoAnnullamento}</p>
        )}
      </td>
      <td className="whitespace-nowrap text-muted num">{fmtDateTime(e.inizio)}</td>
      <td className="text-muted">{e.campo ?? '—'}</td>
      <td>
        {e.appelloFatto ? (
          <span className="num">
            <span className="font-semibold text-nvg">{e.presenze}</span>
            <span className="text-muted">/{e.presenti} presenti</span>
          </span>
        ) : (
          <span className="num text-muted">{e.presenti} adesioni · appello non fatto</span>
        )}
      </td>
      <td className="num text-muted">{e.costo !== null ? fmtEuro(e.costo) : '—'}</td>
      <td>
        {e.status !== 'CONCLUSA' && e.status !== 'RILASCIATA' ? (
          <Badge tono={tonoEvento[e.status] ?? 'neutro'}>
            {etichettaEvento[e.status] ?? umanizza(e.status)}
          </Badge>
        ) : e.mioPresente === true ? (
          <Badge tono="ok">c'eri</Badge>
        ) : e.mioPresente === false ? (
          <Badge tono="danger">non c'eri</Badge>
        ) : (
          <span className="text-[11px] text-muted">—</span>
        )}
      </td>
    </tr>
  );
}

/** La stessa attività finita, per il telefono. */
export function CardStorico({ e }: { e: EventoLista }) {
  return (
    <Link
      href={`/calendario/${e.id}`}
      className="block rounded-lg border border-l-4 border-line bg-surface p-4 transition-colors hover:border-nvgdim"
      style={{ borderLeftColor: tinta(e.colore) }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em]">
            <TipoColorato tipo={e.tipo} colore={e.colore} />
          </p>
          <h3 className="mt-1 break-words font-medium">{e.titolo}</h3>
          <p className="mt-1 text-xs text-muted num">{fmtDateTime(e.inizio)}</p>
          {e.campo && <p className="text-xs text-muted">{e.campo}</p>}
          {e.motivoAnnullamento && (
            <p className="mt-1 text-xs text-danger">Annullata: {e.motivoAnnullamento}</p>
          )}
        </div>
        {e.mioPresente === true ? (
          <Badge tono="ok">c'eri</Badge>
        ) : e.mioPresente === false ? (
          <Badge tono="danger">non c'eri</Badge>
        ) : e.status === 'RILASCIATA' ? null : (
          <Badge tono={tonoEvento[e.status] ?? 'neutro'}>
            {etichettaEvento[e.status] ?? umanizza(e.status)}
          </Badge>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3 text-[11px]">
        {e.appelloFatto ? (
          <span className="num">
            <span className="font-semibold text-nvg">{e.presenze}</span>
            <span className="text-muted">/{e.presenti} presenti</span>
          </span>
        ) : (
          <span className="num text-muted">{e.presenti} adesioni · appello non fatto</span>
        )}
        {e.costo !== null && <span className="num text-muted">{fmtEuro(e.costo)}</span>}
      </div>
    </Link>
  );
}

/** Le iscrizioni sono chiuse: al posto dei pulsanti con cui si risponde. */
export function BadgeIscrizioniChiuse() {
  return (
    <Badge tono="danger">
      <Icona nome="chiave" size={12} /> Iscrizioni chiuse
    </Badge>
  );
}

/** La tinta di una tipologia (il nome salvato: «verde», «ambra»…). */
const tinta = (colore?: string | null) =>
  (colore && COLORI_TIPOLOGIA[colore]?.tinta) || 'rgb(var(--t-grigio))';

/**
 * Il nome della tipologia come badge, nel suo colore: un badge e non un
 * pallino, che si confondeva con quello delle attività nuove.
 */
export function TipoColorato({ tipo, colore }: { tipo: string; colore?: string | null }) {
  const c = (colore && COLORI_TIPOLOGIA[colore]) || COLORI_TIPOLOGIA.grigio;
  return <span className={`badge uppercase tracking-[0.06em] ${c?.bordo ?? ''}`}>{tipo}</span>;
}
