import { TARIFFE_VIVE } from '@/lib/archivio';
import { puo } from '@/lib/permessi';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { STATI_CONTATTO } from '@/lib/domain';
import { fmtDate, fmtDateTime, giorniA } from '@/lib/format';
import { stagioneAttiva } from '@/lib/stagioni';
import { Intestazione, Statistica } from '@/components/ui';
import { BottoneCreaOperatore } from '@/components/FormOperatore';
import { ElencoNuovi, type RigaNuovo } from '@/components/ElencoNuovi';
import {
  RegistrazioniInAttesa,
  type RegistrazioneInAttesa,
} from '@/components/RegistrazioniInAttesa';
import { improntaEmail, improntaIdentita } from '@/lib/impronte';
import { VERSIONE } from '@/lib/versione';

/** Da quanti giorni un contatto è considerato "sparito". */
const GIORNI_INATTIVITA = 90;

export default async function NuoviPage() {
  // i contatti li seguono comando, amministrazione e segreteria: sono gli unici
  // a vederne nome e cognome per intero e ad aprirne la scheda
  const me = await requirePermesso('nuovi.vedi');

  // stesse fonti dell'invio massivo: stagioni dall'anagrafica e listino della
  // stagione in corso, con le voci generiche che valgono sempre
  const stagione = await stagioneAttiva();
  const [stagioni, tariffe] = await Promise.all([
    prisma.stagione.findMany({ orderBy: { inizio: 'desc' }, select: { id: true, nome: true } }),
    // tutto il listino: quali voci valgono lo decide il modulo, che sa quale
    // stagione e' stata scelta nella tendina
    // le iscrizioni sono soldi del club: le voci di altre casse non c'entrano
    prisma.tariffa.findMany({
      where: { attiva: true, cassaId: null, ...TARIFFE_VIVE },
      orderBy: { nome: 'asc' },
    }),
  ]);

  const listino = tariffe.map((t) => ({
    id: t.id,
    nome: t.nome,
    importo: Number(t.importo),
    usi: t.usi as string[],
    stagioneId: t.stagioneId,
  }));

  // Chi bussa e aspetta: sta in cima, in card sue, e non in mezzo all'elenco
  // dei contatti — sono due cose diverse, una è una decisione da prendere,
  // l'altro è un elenco da consultare.
  const inAttesa = await prisma.user.findMany({
    where: { stato: 'REGISTRATO' },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      email: true,
      telefono: true,
      dataNascita: true,
      luogoNascita: true,
      createdAt: true,
      consensoImmagini: true,
    },
  });

  // Di chi è stato respinto non abbiamo più niente, solo due impronte: le
  // ricalcoliamo su chi sta bussando adesso e vediamo se combaciano.
  const daApprovare: RegistrazioneInAttesa[] = await Promise.all(
    inAttesa.map(async (n) => {
      const precedente = await prisma.rifiutoRegistrazione.findFirst({
        where: {
          OR: [
            { hashEmail: improntaEmail(n.email) },
            { hashIdentita: improntaIdentita(n.nome, n.cognome, n.dataNascita) },
          ],
        },
        orderBy: { rifiutatoIl: 'desc' },
        select: { rifiutatoIl: true },
      });

      return {
        id: n.id,
        nome: n.nome,
        cognome: n.cognome,
        callsign: n.callsign,
        email: n.email,
        telefono: n.telefono,
        nato: n.dataNascita ? fmtDate(n.dataNascita) : null,
        luogoNascita: n.luogoNascita,
        richiestaDel: fmtDate(n.createdAt),
        consensoImmagini: n.consensoImmagini,
        giaRespintoIl: precedente ? fmtDate(precedente.rifiutatoIl) : null,
      };
    }),
  );

  const nuovi = await prisma.user.findMany({
    // i REGISTRATO stanno nelle card qui sopra: in elenco sarebbero due volte
    where: { stato: { in: STATI_CONTATTO.filter((s) => s !== 'REGISTRATO') } },
    orderBy: { createdAt: 'desc' },
    include: {
      // una riga sola se chi sta guardando ha gia' aperto la scheda
      letturaDaAltri: { where: { lettoreId: me.id }, select: { id: true } },
      memberships: { select: { status: true } },
      // una sola iscrizione basta: chi ha acceso le notifiche le riceve, e
      // l'elenco deve dire come lo si raggiunge
      _count: { select: { iscrizioniPush: true } },
      rsvps: {
        select: { status: true, presente: true, event: { select: { inizio: true } } },
        orderBy: { event: { inizio: 'desc' } },
      },
    },
  });

  /*
   * In cima chi viene, in fondo chi non si vede più.
   *
   * È la domanda per cui questa tabella esiste: chi ha senso portare in
   * squadra galleggia, chi si è perso per strada scende. Prima ordinava per
   * data di registrazione, che dice solo chi ha bussato per primo — e uno che
   * ha bussato a marzo e non è mai venuto stava sopra a uno arrivato a
   * settembre che c'è stato quattro volte.
   *
   * A parità di presenze viene prima chi c'è stato più di recente: fra due che
   * sono venuti tre volte, quello di domenica scorsa interessa più di quello
   * dell'anno passato.
   */
  const righe: RigaNuovo[] = nuovi.map((n) => {
    const venute = n.rsvps.filter((r) => r.presente === true);
    const ultima = venute[0]?.event.inizio ?? null;
    return {
      id: n.id,
      nome: n.nome,
      cognome: n.cognome,
      callsign: n.callsign,
      email: n.email,
      telefono: n.telefono,
      stato: n.stato,
      registrato: fmtDate(n.createdAt),
      // come negli operatori: l'ultima volta che l'ha **usato**, con l'ora — chi
      // ha spuntato «ricordami» non rifà l'accesso, ma ci passa lo stesso
      ultimoAccesso: n.ultimaAttivita
        ? fmtDateTime(n.ultimaAttivita)
        : n.ultimoAccesso
          ? fmtDateTime(n.ultimoAccesso)
          : null,
      avvisi: n._count.iscrizioniPush > 0,
      versione: n.versioneApp,
      versioneVecchia: n.versioneApp !== null && n.versioneApp !== VERSIONE,
      daLeggere: n.stato === 'NUOVO' && n.letturaDaAltri.length === 0,
      adesioni: n.rsvps.filter((r) => r.status === 'PRESENTE').length,
      presenze: venute.length,
      ultimaPresenza: ultima ? fmtDate(ultima) : null,
      // quanti giorni sono passati: il numero si legge, la data va sottratta
      giorniDaUltima: ultima ? Math.max(0, -(giorniA(ultima) ?? 0)) : null,
      haIscrizione: n.memberships.some((m) =>
        ['INVITATA', 'COMPILATA', 'ATTIVA'].includes(m.status),
      ),
    };
  });

  righe.sort(
    (a, b) =>
      b.presenze - a.presenze ||
      // a parità di presenze, chi c'è stato più di recente
      (a.giorniDaUltima ?? Number.MAX_SAFE_INTEGER) -
        (b.giorniDaUltima ?? Number.MAX_SAFE_INTEGER) ||
      b.adesioni - a.adesioni ||
      a.cognome.localeCompare(b.cognome, 'it'),
  );

  const soglia = Date.now() - GIORNI_INATTIVITA * 86400000;
  const maiVenuti = nuovi.filter((n) => !n.rsvps.some((r) => r.presente === true)).length;
  const spariti = nuovi.filter((n) => {
    const ultima = n.rsvps.find((r) => r.presente === true)?.event.inizio;
    return ultima ? new Date(ultima).getTime() < soglia : false;
  }).length;
  const inIter = righe.filter(
    (r) => r.stato === 'ATTESA_COMPILAZIONE' || r.stato === 'ATTESA_ACCETTAZIONE',
  ).length;

  return (
    <>
      {/* chi arriva a un'open lo si registra da qui, dove ci si accorge che manca:
          crearlo resta un gesto da admin, come nella pagina degli operatori */}
      <Intestazione
        titolo="Nuovi"
        sottotitolo="Chi si sta approcciando al team: monitora chi torna e chi no, poi invita o elimina"
        azioni={puo(me, 'persone.crea') ? <BottoneCreaOperatore stato="NUOVO" /> : undefined}
      />

      <RegistrazioniInAttesa righe={daApprovare} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica etichetta="Contatti attivi" valore={righe.length} tono="info" />
        <Statistica
          etichetta="Mai venuti"
          valore={maiVenuti}
          dettaglio="nessuna presenza registrata"
          tono={maiVenuti ? 'warn' : 'ok'}
        />
        <Statistica
          etichetta="Spariti"
          valore={spariti}
          dettaglio={`nessuna presenza da ${GIORNI_INATTIVITA} giorni`}
          tono={spariti ? 'danger' : 'ok'}
        />
        <Statistica etichetta="In iter di iscrizione" valore={inIter} tono="warn" />
      </div>

      <ElencoNuovi
        righe={righe}
        stagioni={stagioni}
        stagioneId={stagione.id}
        listino={listino}
        // le azioni restano a chi le può eseguire: la segreteria guarda e basta
        puoInvitare={puo(me, 'nuovi.iscrizioni')}
        puoEliminare={puo(me, 'persone.elimina')}
      />
    </>
  );
}
