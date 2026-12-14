import { Persona } from '@/components/Persona';
import { puo } from '@/lib/permessi';
import { RUOLI_PER_PERMESSI, SELEZIONE_RUOLI } from '@/lib/ruoli';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import {
  certificatoInScadenza,
  inRegola,
  statoEffettivo,
  devePortareCertificato,
  eAtleta,
  soloAtleti,
} from '@/lib/domain';
import { fmtDate, fmtDateTime, iniziali, nomeCompleto, perAvatar } from '@/lib/format';
import { stagioneAttiva } from '@/lib/stagioni';
import { VERSIONE } from '@/lib/versione';
import { versioneSwServita } from '@/lib/versione-sw';
import { etaCompiuta } from '@/lib/messaggi';
import { Intestazione, Statistica } from '@/components/ui';
import { ElencoOperatori, type RigaOperatore } from '@/components/ElencoOperatori';
import { ElencoRegolarita, type RigaRegolarita } from '@/components/ElencoRegolarita';
import { BottoneCreaOperatore } from '@/components/FormOperatore';
import { ElencoNotifiche, type RigaNotifiche } from '@/components/ElencoNotifiche';
import { SceltaStagione } from '@/components/SceltaStagione';
import { ScegliVista } from '@/components/ScegliVista';

export const dynamic = 'force-dynamic';

/**
 * Gli operatori, in due pagine dietro allo stesso indirizzo.
 *
 * Chi apre «Operatori» cerca le persone della squadra, ma non tutti per lo
 * stesso motivo: l'admin le **gestisce** — le crea, dà i ruoli, azzera una
 * password — mentre amministrazione e segreteria le **controllano**, e di un
 * compagno hanno bisogno di sapere se è a posto con l'iscrizione e con il
 * certificato. Il team leader no: la tabella degli operatori non è sua.
 *
 * Prima la voce c'era per tutti e la pagina la apriva solo l'admin: agli altri
 * rispondeva rimbalzandoli sulla home, che è il modo peggiore di dire di no —
 * sembra un guasto. Un indirizzo solo, due pagine: il menu non mente e nessuno
 * si trova davanti pulsanti che non gli competono.
 */
export default async function OperatoriPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; stagione?: string }>;
}) {
  const me = await requirePermesso('persone.vedi');
  const { vista, stagione } = await searchParams;
  if (!puo(me, 'persone.tabella')) return <Regolarita />;
  if (vista === 'notifiche') return <Notifiche />;
  if (vista === 'compleanni') return <Compleanni />;
  return (
    <Gestione
      tutti={vista === 'tutti'}
      stagioneScelta={stagione}
      puoEliminare={puo(me, 'persone.elimina')}
      puoAssegnareRuoli={puo(me, 'persone.ruoli')}
    />
  );
}

/**
 * Le viste dell'admin sulle persone.
 *
 * Stesso indirizzo, domande diverse: l'anagrafica — chi c'è, che ruoli ha,
 * com'è messo — e gli avvisi, cioè su chi si può contare quando si manda
 * una notifica. Tenerle in una pagina sola vorrebbe dire una tabella con
 * dodici colonne in cui non si legge più niente.
 */
const VISTE_OPERATORI = [
  { chiave: 'elenco', href: '/admin/operatori', testo: 'Libro atleti' },
  { chiave: 'tutti', href: '/admin/operatori?vista=tutti', testo: 'Tutti' },
  { chiave: 'notifiche', href: '/admin/operatori?vista=notifiche', testo: 'Avvisi' },
  {
    chiave: 'compleanni',
    href: '/admin/operatori?vista=compleanni',
    testo: 'Compleanni',
  },
];

/*
 * Il giorno di calendario di una data, a Roma, come mezzanotte UTC: i conti fra
 * due date «pure» non sbagliano di un giorno a cavallo dell'ora legale o a
 * mezzanotte, qualunque sia il fuso del server.
 */
function giornoARoma(quando: Date) {
  const [a, m, g] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' })
    .format(quando)
    .split('-')
    .map(Number);
  return Date.UTC(a, m - 1, g);
}
const oggiARoma = () => giornoARoma(new Date());

const GIORNO = 86_400_000;

/**
 * Il prossimo compleanno di chi è nato in quella data: la data, i giorni che
 * mancano (0 = oggi) e gli anni che compie. Chi è nato il 29 febbraio, negli
 * anni che non sono bisestili, lo festeggia il 1° marzo.
 */
function prossimoCompleanno(nascita: Date, oggi = oggiARoma()) {
  // la data di nascita è salvata a mezzanotte italiana, che in UTC è ancora
  // il giorno prima: letta in UTC, chi è nato il 1° ottobre festeggerebbe il 30
  const nato = new Date(giornoARoma(nascita));
  const anno = new Date(oggi).getUTCFullYear();
  const m = nato.getUTCMonth();
  const g = nato.getUTCDate();
  let quando = Date.UTC(anno, m, g);
  if (quando < oggi) quando = Date.UTC(anno + 1, m, g);
  const annoFesta = new Date(quando).getUTCFullYear();
  return {
    data: new Date(quando),
    giorni: Math.round((quando - oggi) / GIORNO),
    compie: annoFesta - nato.getUTCFullYear(),
  };
}

/**
 * I compleanni: chi è il prossimo a festeggiare. Tutte le persone del club,
 * non solo gli atleti — la torta la mangia anche chi tiene i conti.
 */
async function Compleanni() {
  const persone = await prisma.user.findMany({
    where: { stato: { in: ['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE'] } },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      dataNascita: true,
    },
  });
  const oggi = oggiARoma();
  const conData = persone
    .filter((p) => p.dataNascita)
    .map((p) => {
      const nascita = p.dataNascita!;
      const prossimo = prossimoCompleanno(nascita, oggi);
      return {
        ...p,
        nascita,
        ...prossimo,
        anni: prossimo.giorni === 0 ? prossimo.compie : prossimo.compie - 1,
      };
    })
    .sort((a, b) => a.giorni - b.giorni || a.cognome.localeCompare(b.cognome));
  const senzaData = persone.filter((p) => !p.dataNascita);
  const oggiFesta = conData.filter((p) => p.giorni === 0).length;
  const questoMese = conData.filter((p) => p.giorni <= 30).length;
  const giornoMese = new Intl.DateTimeFormat('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

  return (
    <>
      <Intestazione
        titolo="Operatori"
        sottotitolo="I compleanni, dal prossimo a festeggiare"
        azioni={<ScegliVista viste={VISTE_OPERATORI} attuale="compleanni" />}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica
          etichetta="Oggi"
          valore={oggiFesta}
          dettaglio={oggiFesta === 1 ? 'compleanno' : 'compleanni'}
          tono={oggiFesta > 0 ? 'ok' : 'neutro'}
        />
        <Statistica
          etichetta="Nei prossimi 30 giorni"
          valore={questoMese}
          dettaglio="oggi compreso"
        />
        <Statistica
          etichetta="Senza data di nascita"
          valore={senzaData.length}
          dettaglio="non compaiono nell'elenco"
          tono={senzaData.length > 0 ? 'warn' : 'ok'}
        />
      </div>

      {/* sul telefono la tabella non ci sta: una riga per persona, coi
          giorni che mancano a destra dove l'occhio li cerca */}
      <ul className="card divide-y divide-line p-0 sm:hidden">
        {conData.map((p) => (
          <li
            key={p.id}
            className={`flex items-center gap-3 px-4 py-3 ${p.giorni === 0 ? 'bg-nvg/10' : ''}`}
          >
            <div className="min-w-0 flex-1">
              <Persona
                persona={perAvatar(p)}
                href={`/admin/operatori/${p.id}`}
                className="break-words text-sm"
              >
                {nomeCompleto(p)}
              </Persona>
              <p className="num text-xs text-muted">
                {p.anni} anni · {giornoMese.format(p.data)}, ne compie {p.compie}
              </p>
            </div>
            <span
              className={`num shrink-0 text-sm ${
                p.giorni === 0 ? 'font-semibold text-nvg' : p.giorni <= 7 ? 'text-warn' : ''
              }`}
            >
              {p.giorni === 0 ? 'oggi 🎂' : p.giorni === 1 ? 'domani' : `${p.giorni} gg`}
            </span>
          </li>
        ))}
      </ul>

      <div className="card hidden overflow-x-auto p-0 sm:block">
        <table className="tabella">
          <thead>
            <tr>
              <th>Chi</th>
              <th>Nato il</th>
              <th className="text-right">Anni</th>
              <th>Compleanno</th>
              <th className="text-right">Mancano</th>
            </tr>
          </thead>
          <tbody>
            {conData.map((p) => (
              <tr key={p.id} className={p.giorni === 0 ? 'bg-nvg/10' : undefined}>
                <td>
                  <Persona persona={perAvatar(p)} href={`/admin/operatori/${p.id}`}>
                    {nomeCompleto(p)}
                  </Persona>
                </td>
                <td className="num text-muted">{fmtDate(p.nascita)}</td>
                <td className="num text-right">{p.anni}</td>
                <td>
                  {giornoMese.format(p.data)}
                  <span className="text-muted"> · ne compie {p.compie}</span>
                </td>
                <td
                  className={`num text-right ${
                    p.giorni === 0 ? 'font-semibold text-nvg' : p.giorni <= 7 ? 'text-warn' : ''
                  }`}
                >
                  {p.giorni === 0 ? 'oggi 🎂' : p.giorni === 1 ? 'domani' : `${p.giorni} giorni`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {senzaData.length > 0 && (
        <p className="mt-4 text-xs text-muted">
          Senza data di nascita:{' '}
          {senzaData.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ', '}
              <Persona persona={perAvatar(p)} href={`/admin/operatori/${p.id}`}>
                {nomeCompleto(p)}
              </Persona>
            </span>
          ))}
          .
        </p>
      )}
    </>
  );
}

/**
 * Chi riceve gli avvisi sul telefono.
 *
 * La domanda nasce il giorno che si manda qualcosa di importante: **a quante
 * persone è arrivato davvero?** Il permesso lo dà il telefono, una volta
 * sola, e chi ha detto no quel giorno non lo sa più nessuno — il gestionale
 * manda, il servizio accetta, e il messaggio non arriva. Qui si vede prima.
 */
async function Notifiche() {
  const operatori = await prisma.user.findMany({
    where: { stato: { in: ['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE'] } },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      ultimaAttivita: true,
      versioneApp: true,
      versioneSw: true,
      iscrizioniPush: {
        orderBy: { creatoIl: 'asc' },
        select: { id: true, dispositivo: true, creatoIl: true },
      },
    },
  });

  // la versione del service worker che stiamo servendo adesso: quella sui
  // dispositivi si confronta con lei
  const swServito = versioneSwServita();

  const righe: RigaNotifiche[] = operatori.map((o) => ({
    id: o.id,
    nome: o.nome,
    cognome: o.cognome,
    callsign: o.callsign,
    // il dispositivo lo racconta il browser e a volte non lo dice: allora si
    // scrive almeno da quando e' iscritto, che e' meglio di una riga vuota
    dispositivi: o.iscrizioniPush.map(
      (i) => `${i.dispositivo ?? 'dispositivo sconosciuto'} \u00b7 dal ${fmtDate(i.creatoIl)}`,
    ),
    ultimaAttivita: o.ultimaAttivita ? fmtDateTime(o.ultimaAttivita) : null,
    maiEntrato: o.ultimaAttivita === null,
    versione: o.versioneApp,
    sw: o.versioneSw,
    // un service worker fermo a una versione precedente e' la spiegazione
    // piu' comune di «a me la notifica non e' arrivata»
    swVecchio: o.versioneSw !== null && swServito !== null && o.versioneSw !== swServito,
  }));

  const raggiunti = righe.filter((r) => r.dispositivi.length > 0).length;
  const dispositivi = righe.reduce((t, r) => t + r.dispositivi.length, 0);
  const scoperti = righe.length - raggiunti;

  return (
    <>
      <Intestazione
        titolo="Operatori"
        sottotitolo="Chi riceve gli avvisi sul telefono, e chi va cercato in un altro modo"
        azioni={<ScegliVista viste={VISTE_OPERATORI} attuale="notifiche" />}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica
          etichetta="Li ricevono"
          valore={raggiunti}
          dettaglio={`su ${righe.length} in squadra`}
          tono={raggiunti > 0 ? 'ok' : 'neutro'}
        />
        <Statistica
          etichetta="Non li ricevono"
          valore={scoperti}
          dettaglio="vanno avvisati in altro modo"
          tono={scoperti > 0 ? 'warn' : 'ok'}
        />
        <Statistica etichetta="Dispositivi" valore={dispositivi} dettaglio="telefoni e computer" />
      </div>

      <ElencoNotifiche righe={righe} />

      <p className="mt-4 text-xs text-muted">
        Il permesso lo concede il telefono, e da qui non si può né darlo né togliere: ognuno lo
        accende dal proprio profilo. Chi non compare fra i raggiunti non ha fatto niente di male: ha
        solo detto di no a una finestra, magari mesi fa.
      </p>
    </>
  );
}

/**
 * Quello che l'admin fa con le persone: crearle, dare ruoli, toglierle.
 *
 * Due elenchi dietro allo stesso indirizzo, e quello che si apre per primo è
 * **il libro atleti**: chi in campo ci va. In squadra non ci sono solo
 * giocatori — c'è chi tiene i conti, le tessere, la segreteria — e sono
 * persone del club a tutti gli effetti, ma mischiate agli altri facevano
 * sembrare la rosa più grande di quella che scende in campo la domenica.
 *
 * «Tutti» esiste perché quelle persone vanno comunque gestite: ci si dà un
 * ruolo, ci si azzera una password, ci si guarda una quota aperta. Non sono
 * nascoste, sono in un'altra pagina.
 */
async function Gestione({
  tutti,
  stagioneScelta,
  puoEliminare,
  puoAssegnareRuoli,
}: {
  tutti: boolean;
  /** Un'altra stagione da guardare; vuota: quella in corso. */
  stagioneScelta?: string;
  puoEliminare: boolean;
  puoAssegnareRuoli: boolean;
}) {
  // Chi è da riconfermare va tenuto dentro: aprendo una stagione tutta la rosa
  // passa in quello stato, e finché non compariva qui restava invisibile —
  // impossibile riconfermarlo, modificarlo o cancellarlo dall'applicazione.
  // I contatti da valutare non stanno qui: hanno la loro pagina, «Nuovi».
  const corrente = await stagioneAttiva();
  const stagioni = await prisma.stagione.findMany({
    orderBy: { inizio: 'desc' },
    select: { id: true, nome: true },
  });
  // di serie la stagione in corso; un'altra si sceglie in alto
  const stagione = stagioni.find((s) => s.id === stagioneScelta) ?? corrente;
  const passata = stagione.id !== corrente.id;
  const operatori = await prisma.user.findMany({
    where: passata
      ? // un'altra stagione: chi quell'anno era iscritto (iscrizione attiva),
        // com'è messo oggi non conta
        {
          memberships: { some: { stagioneId: stagione.id, status: 'ATTIVA' } },
          ...(tutti ? {} : soloAtleti),
        }
      : tutti
        ? { stato: { in: ['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE', 'DISABILITATO'] } }
        : // Nel libro i disabilitati non ci sono: senza la colonna dello stato
          // sembrerebbero atleti in forza, e in campo non ci vengono piu'. Li
          // si ritrova in «Tutti».
          { stato: { in: ['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE'] }, ...soloAtleti },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    include: {
      ruoli: SELEZIONE_RUOLI,
      certificates: { select: { status: true, scadeIl: true }, orderBy: { createdAt: 'desc' } },
      // la tessera di questa stagione: quella dell'anno scorso era valida allora
      figtCards: {
        where: { stagioneId: stagione.id },
        select: { status: true, codice: true },
        take: 1,
      },
      _count: { select: { iscrizioniPush: true } },
      // i debiti col club: una quota del corso di Mario non è un debito verso la squadra
      payments: { where: { cassaId: null }, select: { importo: true, pagato: true, status: true } },
      // in un'altra stagione, adesioni e presenze di quell'anno
      rsvps: {
        where: passata ? { event: { stagioneId: stagione.id } } : undefined,
        select: { status: true, presente: true },
      },
    },
  });

  const ruoliDisponibili = await prisma.ruolo.findMany({
    orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
    select: { id: true, nome: true },
  });
  const righe: RigaOperatore[] = operatori.map((o) => {
    const cert = o.certificates[0];
    return {
      id: o.id,
      nome: o.nome,
      cognome: o.cognome,
      callsign: o.callsign,
      email: o.email,
      telefono: o.telefono,
      ruoli: o.ruoli,
      stato: o.stato,
      adesioni: o.rsvps.filter((r) => r.status === 'PRESENTE').length,
      presenze: o.rsvps.filter((r) => r.presente === true).length,
      certStato: cert ? statoEffettivo(cert) : null,
      certScade: cert?.scadeIl ? fmtDate(cert.scadeIl) : null,
      // Con l'ora: sapere se c'è passato stamattina o tre settimane fa cambia.
      // È l'ultima volta che ha **usato** il gestionale, non che ci è entrato:
      // chi ha spuntato «ricordami» non fa un accesso per due mesi pur
      // aprendolo tutti i giorni, e da qui sembrava sparito.
      ultimaAttivita: o.ultimaAttivita ? fmtDateTime(o.ultimaAttivita) : null,
      ultimaAttivitaIl: o.ultimaAttivita ? o.ultimaAttivita.getTime() : null,
      versione: o.versioneApp,
      versioneVecchia: o.versioneApp !== null && o.versioneApp !== VERSIONE,
      daSaldare: o.payments
        .filter((p) => p.status === 'DA_PAGARE' || p.status === 'PARZIALE')
        .reduce((t, p) => t + Number(p.importo) - Number(p.pagato), 0),
      nato: o.dataNascita ? fmtDate(o.dataNascita) : null,
      anni: o.dataNascita ? etaCompiuta(o.dataNascita) : null,
      tessera: o.figtCards[0] ?? null,
      avvisi: o._count.iscrizioniPush > 0,
    };
  });

  // Chi ha detto di no alle foto. Serve a chi pubblica: il consenso si chiede
  // a tutti, e chi si è tirato indietro va saputo prima di caricare l'album
  // della domenica, non dopo.
  const nienteFoto = operatori.filter(
    (o) => o.consensoImmaginiIl !== null && !o.consensoImmagini && o.stato !== 'DISABILITATO',
  );

  const inSquadra = righe.filter((r) => r.stato === 'SQUADRA').length;
  const daRiconfermare = righe.filter((r) => r.stato === 'DA_RICONFERMARE').length;
  // solo chi deve portarlo: a chi non è atleta il certificato non si chiede
  const senzaCertificato = righe.filter(
    (r) => devePortareCertificato(r) && r.certStato !== 'VALIDO',
  ).length;
  const conDebito = righe.filter((r) => r.daSaldare > 0).length;
  const teamLeader = righe.filter((r) => r.ruoli.some((x) => x.chiave === 'TL')).length;

  /*
   * Quanti scendono in campo, adesso.
   *
   * È il numero che si va a cercare quando si prepara una giocata — «in quanti
   * siamo?» — e non è «quanti sono in squadra»: fra quelli c'è chi tiene i
   * conti e la domenica non c'è. Si contano quelli in forza: un sospeso o un
   * disabilitato è nel libro ma quella domenica non si schiera.
   */
  const atletiInForza = passata
    ? righe.filter((r) => eAtleta(r)).length
    : righe.filter((r) => eAtleta(r) && r.stato === 'SQUADRA').length;

  return (
    <>
      <Intestazione
        titolo={tutti ? 'Operatori' : 'Libro atleti'}
        sottotitolo={
          passata
            ? `Stagione ${stagione.nome}: ${tutti ? 'chi era iscritto' : 'gli atleti iscritti'} quell’anno`
            : tutti
              ? 'Tutti quelli del club, atleti e non · anagrafica completa'
              : 'Chi scende in campo · anagrafica completa'
        }
        azioni={
          <>
            <SceltaStagione stagioni={stagioni} attuale={stagione.id} corrente={corrente.id} />
            <ScegliVista viste={VISTE_OPERATORI} attuale={tutti ? 'tutti' : 'elenco'} />
            <BottoneCreaOperatore />
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {/* Il numero che si cerca preparando una giocata: in quanti siamo
            davvero. Nell'elenco di tutti la domanda cambia — lì si guarda
            quanti sono del club — e il riquadro la segue. */}
        <Statistica
          etichetta={
            passata
              ? tutti
                ? 'Iscritti'
                : 'Atleti iscritti'
              : tutti
                ? 'In squadra'
                : 'Atleti in forza'
          }
          valore={tutti ? inSquadra : atletiInForza}
          dettaglio={daRiconfermare > 0 ? `${daRiconfermare} da riconfermare` : undefined}
          tono="ok"
        />
        <Statistica etichetta="Team leader" valore={teamLeader} tono="warn" />
        <Statistica
          etichetta="Atleti senza certificato valido"
          valore={senzaCertificato}
          tono={senzaCertificato ? 'danger' : 'ok'}
        />
        <Statistica
          etichetta="Con quote aperte"
          valore={conDebito}
          tono={conDebito ? 'warn' : 'ok'}
        />
      </div>

      {/* Chi non vuole comparire nelle foto. Il consenso si chiede a tutti, e
          chi si è tirato indietro va saputo prima di caricare l'album della
          domenica — dopo è tardi. */}
      {nienteFoto.length > 0 && (
        <div className="mb-6 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          <strong>Niente foto pubblicate</strong>:{' '}
          {nienteFoto.map((o) => nomeCompleto(o)).join(', ')}. Hanno detto di no, ed è una risposta
          buona quanto l'altra: quando pubblichi, tienili fuori.
        </div>
      )}

      {tutti ? (
        <ElencoOperatori
          righe={righe}
          statiFiltrabili={['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE', 'DISABILITATO']}
          puoEliminare={puoEliminare}
          puoAssegnareRuoli={puoAssegnareRuoli}
          ruoliDisponibili={ruoliDisponibili}
        />
      ) : (
        // Il libro si legge, non si amministra: niente spunte, ruoli, stato
        // o cestino. Quelle cose stanno in «Tutti», dove si gestisce.
        <ElencoOperatori righe={righe} libro />
      )}

      {/* Dove sono finiti gli altri. Un elenco che ne nasconde una parte senza
          dirlo fa cercare una persona che c'è, e non trovarla fa pensare a un
          guasto. */}
      <p className="mt-4 text-xs text-muted">
        {tutti ? (
          <>
            Tutti quelli del club: <strong className="text-ink">atleti e non</strong>. Chi non ha il
            ruolo atleta è del club come gli altri — si iscrive, paga, viene alle cene — ma in campo
            non ci va: non gli si chiede il certificato, non fa numero nelle statistiche e non
            compare fra chi si può schierare.
          </>
        ) : (
          <>
            Il libro atleti è <strong className="text-ink">chi scende in campo</strong>, ed è quello
            che fa numero nelle statistiche. Chi tiene i conti, le tessere o la segreteria sta in{' '}
            <strong className="text-ink">Tutti</strong>: si gestisce da lì, e lì gli si può dare il
            ruolo atleta il giorno che comincia a giocare.
          </>
        )}
      </p>
    </>
  );
}

/**
 * Quello che chi segue le persone ha bisogno di sapere: chi è in regola.
 *
 * Guarda solo la rosa — chi è in squadra, sospeso o da riconfermare: i
 * contatti stanno in «Nuovi» e hanno un percorso loro, i disabilitati non
 * giocano più e riempirebbero l'elenco di righe rosse che non riguardano
 * nessuno.
 */
async function Regolarita() {
  const stagione = await stagioneAttiva();

  const operatori = await prisma.user.findMany({
    where: { stato: { in: ['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE'] } },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    include: {
      ruoli: RUOLI_PER_PERMESSI,
      certificates: { select: { status: true, scadeIl: true, tipo: true } },
      // iscrizione e tessera si guardano nella stagione in corso: quella
      // dell'anno scorso era valida allora, e mostrarla direbbe che è a posto
      // uno che deve ancora rinnovare
      memberships: { where: { stagioneId: stagione.id }, select: { status: true } },
      figtCards: { where: { stagioneId: stagione.id }, select: { status: true } },
    },
  });

  const righe: RigaRegolarita[] = operatori.map((o) => {
    // Il certificato che conta è il migliore che vale oggi: fra due validi
    // vince l'agonistico — dove serve quello, l'altro non basta — e a parità
    // quello che scade più tardi. Se non ne vale nessuno si mostra comunque
    // l'ultimo, perché «in attesa» e «scaduto» sono due problemi diversi e
    // chiamarli entrambi «mancante» manderebbe a rifare una visita già fatta.
    const conStato = o.certificates.map((c) => ({ ...c, effettivo: statoEffettivo(c) }));
    const validi = conStato
      .filter((c) => c.effettivo === 'VALIDO')
      .sort(
        (a, b) =>
          Number(b.tipo === 'AGONISTICO') - Number(a.tipo === 'AGONISTICO') ||
          (b.scadeIl?.getTime() ?? 0) - (a.scadeIl?.getTime() ?? 0),
      );
    const ripiego = [...conStato].sort(
      (a, b) => (b.scadeIl?.getTime() ?? 0) - (a.scadeIl?.getTime() ?? 0),
    )[0];
    const cert = validi[0] ?? ripiego ?? null;

    const iscrizione = o.memberships[0]?.status ?? null;
    // a chi non è atleta il certificato non si chiede: senza, è a posto lo stesso
    const serveCertificato = devePortareCertificato(o);

    return {
      id: o.id,
      nome: nomeCompleto(o),
      iniziali: iniziali(o.nome, o.cognome),
      foto: !!o.fotoPath,
      stato: o.stato,
      iscrizione,
      certStato: cert ? cert.effettivo : null,
      certTipo: cert?.tipo ?? null,
      certScade: cert?.scadeIl ? fmtDate(cert.scadeIl) : null,
      certInScadenza: cert?.effettivo === 'VALIDO' && certificatoInScadenza(cert.scadeIl),
      serveCertificato,
      tessera: o.figtCards[0]?.status ?? null,
      // «a posto» sono le due cose che questa pagina esiste per sapere:
      // iscrizione della stagione attiva e un certificato valido oggi
      aPosto: iscrizione === 'ATTIVA' && (!serveCertificato || inRegola(o.certificates)),
    };
  });

  const daSistemare = righe.filter((r) => !r.aPosto).length;
  // Quanti di quelli in rosa scendono in campo: «in rosa 17, atleti 16» dice
  // in due numeri una cosa che altrimenti si scopre contando a mano.
  const atleti = operatori.filter((o) => eAtleta(o)).length;
  const senzaCertificato = righe.filter(
    (r) => r.serveCertificato && r.certStato !== 'VALIDO',
  ).length;
  const senzaIscrizione = righe.filter((r) => r.iscrizione !== 'ATTIVA').length;

  return (
    <>
      <Intestazione
        titolo="Operatori"
        sottotitolo={`Chi è in regola con iscrizione e certificato · stagione ${stagione.nome}`}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica
          etichetta="In rosa"
          valore={righe.length}
          dettaglio={atleti < righe.length ? `${atleti} atleti` : undefined}
        />
        <Statistica
          etichetta="Da sistemare"
          valore={daSistemare}
          tono={daSistemare > 0 ? 'warn' : 'ok'}
        />
        <Statistica
          etichetta="Atleti senza certificato valido"
          valore={senzaCertificato}
          tono={senzaCertificato > 0 ? 'danger' : 'ok'}
          href="/admin/certificati"
        />
        <Statistica
          etichetta="Iscrizione non attiva"
          valore={senzaIscrizione}
          tono={senzaIscrizione > 0 ? 'warn' : 'ok'}
          href="/admin/richieste"
        />
      </div>

      <ElencoRegolarita righe={righe} />

      <p className="mt-4 text-xs text-muted">
        Si vede la rosa della stagione in corso: i contatti da valutare stanno in{' '}
        <strong className="text-ink">Nuovi</strong>. Aprendo una persona c’è la sua scheda con
        certificati, iscrizione e tessera per esteso.
      </p>
    </>
  );
}
