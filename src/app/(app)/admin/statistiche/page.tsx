import { RUOLI_PER_PERMESSI } from '@/lib/ruoli';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { stagioneAttiva } from '@/lib/stagioni';
import { eAtleta, statoEffettivo } from '@/lib/domain';
import { impegni } from '@/lib/impegni';
import { fmtEuro, umanizza } from '@/lib/format';
import { Intestazione, Statistica, Vuoto } from '@/components/ui';
import { Anello, Barre, BarreOrizzontali, mesiRecenti } from '@/components/Grafico';
import { Podio } from '@/components/Podio';

export default async function StatistichePage() {
  await requirePermesso('squadra.statistiche');

  const [utenti, eventi, rsvps, pagamenti, certificati] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        nome: true,
        cognome: true,
        callsign: true,
        ruoli: RUOLI_PER_PERMESSI,
        stato: true,
      },
    }),
    prisma.event.findMany({
      // gli inviti di altre squadre non ancora accettati non sono attività nostre
      where: { status: { notIn: ['ANNULLATA', 'INVITATA'] } },
      select: {
        id: true,
        titolo: true,
        tipo: { select: { nome: true } },
        inizio: true,
        fine: true,
        collegatoAId: true,
        fieldId: true,
      },
    }),
    prisma.eventRsvp.findMany({
      select: {
        userId: true,
        status: true,
        presente: true,
        eventId: true,
        noleggio: true,
        noleggioImporto: true,
      },
    }),
    prisma.payment.findMany({
      where: { cassaId: null },
      select: { importo: true, pagato: true, tipo: true, createdAt: true },
    }),
    prisma.medicalCertificate.findMany({
      select: { userId: true, status: true, scadeIl: true },
    }),
  ]);

  const campi = await prisma.field.findMany({ select: { id: true, nome: true } });

  /*
   * La rosa che conta: **gli atleti in forza**.
   *
   * In squadra non ci sono solo giocatori — c'è chi tiene i conti, le tessere,
   * la segreteria — e contarli qui falsava due numeri in silenzio. L'affluenza
   * media divisa per una rosa più grande di quella vera faceva sembrare che
   * venisse meno gente di quanta ne venisse; la regolarità dei certificati la
   * divideva per persone a cui il certificato non si chiede nemmeno, e non
   * poteva arrivare al cento per cento per costruzione.
   *
   * Il libro atleti è in `lib/domain`, ed è lo stesso che decide chi si può
   * schierare: se qui contassimo in un altro modo, la pagina delle statistiche
   * e quella degli operatori direbbero due numeri diversi sulla stessa rosa.
   */
  const squadra = utenti.filter((u) => u.stato === 'SQUADRA' && eAtleta(u));
  const svolti = eventi.filter((e) => new Date(e.inizio) < new Date());
  // i kit a noleggio dati, sulle attività che contano (non annullate)
  const idEventi = new Set(eventi.map((e) => e.id));
  const kitDati = rsvps.filter((r) => r.noleggio === 'CONFERMATO' && idEventi.has(r.eventId));
  const kitIncasso = kitDati.reduce((t, r) => t + Number(r.noleggioImporto ?? 0), 0);

  /*
   * Le attività che vanno insieme contano per una.
   *
   * La domenica con la PLR e la giocata è una giornata sola: chi c'era non ci
   * poteva stare due volte, e contarla doppia gonfia le presenze di chi c'era
   * e abbassa l'affluenza media di tutte le altre giornate. La regola è quella
   * di `lib/impegni`, la stessa che usano le statistiche personali — se qui
   * contassimo in un altro modo, la scheda di una persona e la classifica
   * direbbero due numeri diversi sulla stessa domenica.
   */
  const gruppi = impegni(eventi);
  const impegnoDi = (eventId: string) => gruppi.get(eventId) ?? eventId;

  // presenze per operatore, contate a impegno
  const classifica = squadra
    .map((u) => {
      const suoi = rsvps.filter((r) => r.userId === u.id && r.presente === true);
      const presenze = new Set(suoi.map((r) => impegnoDi(r.eventId))).size;
      return {
        etichetta: u.callsign || `${u.nome} ${u.cognome}`,
        sotto: u.callsign ? `${u.nome} ${u.cognome}` : null,
        valore: presenze,
      };
    })
    .sort((a, b) => b.valore - a.valore);

  // eventi per tipologia, prese dai dati di base
  const perTipo = [...new Set(eventi.map((e) => e.tipo?.nome ?? 'Senza tipologia'))]
    .map((nome) => ({
      etichetta: nome,
      valore: eventi.filter((e) => (e.tipo?.nome ?? 'Senza tipologia') === nome).length,
    }))
    .filter((d) => d.valore > 0)
    .sort((a, b) => b.valore - a.valore);

  // campi più usati
  const perCampo = campi
    .map((c) => ({ etichetta: c.nome, valore: eventi.filter((e) => e.fieldId === c.id).length }))
    .filter((d) => d.valore > 0)
    .sort((a, b) => b.valore - a.valore)
    .slice(0, 8);

  /*
   * Affluenza media per **giornata**, non per riga di calendario.
   *
   * Chi c'era alla PLR e alla giocata è una persona sola in campo quella
   * domenica: sommarla due volte direbbe che eravamo il doppio. E la giornata
   * si conta una volta: due righe con dieci presenti ciascuna sono una
   * giornata da dieci, non due da dieci.
   */
  const impegniSvolti = [...new Set(svolti.map((e) => impegnoDi(e.id)))];
  const affluenze = impegniSvolti.map(
    (gruppo) =>
      new Set(
        rsvps
          .filter((r) => r.presente === true && impegnoDi(r.eventId) === gruppo)
          .map((r) => r.userId),
      ).size,
  );
  const affluenzaMedia = affluenze.length
    ? affluenze.reduce((a, b) => a + b, 0) / affluenze.length
    : 0;
  const copertura = squadra.length ? (affluenzaMedia / squadra.length) * 100 : 0;

  /*
   * In regola col certificato: **quante persone**, non quanti certificati.
   *
   * Si contavano i certificati validi e si dividevano per le persone: uno che
   * ne ha due — il vecchio ancora valido e quello nuovo — ne portava due, e
   * bastavano un paio come lui per far passare il cerchio oltre il cento per
   * cento. Nel conto entravano anche quelli di chi in squadra non c'è più.
   * Adesso si guarda **chi degli atleti in forza ne ha almeno uno che vale**,
   * che è la domanda a cui il cerchio serve a rispondere.
   */
  const conCertificatoValido = new Set(
    certificati.filter((c) => statoEffettivo(c) === 'VALIDO').map((c) => c.userId),
  );
  const certValidi = squadra.filter((u) => conCertificatoValido.has(u.id)).length;
  const inRegolaPct = squadra.length ? (certValidi / squadra.length) * 100 : 0;

  const incassato = pagamenti.reduce((t, p) => t + Number(p.pagato), 0);
  const daIncassare = pagamenti.reduce((t, p) => t + Number(p.importo) - Number(p.pagato), 0);

  const incassiPerTipo = Object.entries(
    pagamenti.reduce<Record<string, number>>((acc, p) => {
      acc[p.tipo] = (acc[p.tipo] ?? 0) + Number(p.pagato);
      return acc;
    }, {}),
  )
    .map(([t, v]) => ({ etichetta: umanizza(t), valore: Math.round(v) }))
    .filter((d) => d.valore > 0)
    .sort((a, b) => b.valore - a.valore);

  // il nome della stagione lo decide chi l'ha aperta, non il calendario:
  // calcolarlo qui vorrebbe dire scrivere "2026/2027" dove la squadra legge "2026"
  const stagione = await stagioneAttiva();

  return (
    <>
      <Intestazione
        titolo="Statistiche"
        sottotitolo={`Andamento del team · stagione ${stagione.nome}`}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica etichetta="Atleti in forza" valore={squadra.length} tono="ok" />
        <Statistica
          etichetta="Eventi svolti"
          valore={svolti.length}
          dettaglio={`${eventi.length} totali`}
        />
        <Statistica
          etichetta="Affluenza media"
          valore={affluenzaMedia.toFixed(1)}
          dettaglio="presenti per evento"
        />
        <Statistica
          etichetta="Cassa"
          valore={fmtEuro(incassato)}
          dettaglio={`${fmtEuro(daIncassare)} da incassare`}
          tono={daIncassare > 0 ? 'warn' : 'ok'}
        />
        {kitDati.length > 0 && (
          <Statistica
            etichetta="Kit a noleggio"
            valore={kitDati.length}
            dettaglio={`${fmtEuro(kitIncasso)} di noleggi`}
          />
        )}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <p className="titolo-sezione mb-4">Eventi per mese</p>
          <Barre dati={mesiRecenti(eventi.map((e) => e.inizio))} />
        </div>
        <div className="card flex flex-row flex-wrap items-center justify-around gap-6 lg:flex-col lg:justify-center">
          <Anello percentuale={copertura} etichetta="Copertura media squadra" />
          <Anello percentuale={inRegolaPct} etichetta="Certificati in regola" size={100} />
        </div>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <p className="titolo-sezione mb-4">Classifica delle presenze</p>
          {classifica.every((c) => c.valore === 0) ? (
            <Vuoto testo="Nessuna presenza registrata." />
          ) : (
            <Podio dati={classifica} />
          )}
        </div>

        <div className="card">
          <p className="titolo-sezione mb-4">Campi più frequentati</p>
          {perCampo.length === 0 ? (
            <Vuoto testo="Nessun evento collegato a un campo." />
          ) : (
            <BarreOrizzontali dati={perCampo} />
          )}
        </div>

        <div className="card">
          <p className="titolo-sezione mb-4">Eventi per tipologia</p>
          {perTipo.length === 0 ? (
            <Vuoto testo="Nessun evento." />
          ) : (
            <BarreOrizzontali dati={perTipo} />
          )}
        </div>

        <div className="card">
          <p className="titolo-sezione mb-4">Incassi per voce (€)</p>
          {incassiPerTipo.length === 0 ? (
            <Vuoto testo="Nessun incasso registrato." />
          ) : (
            <BarreOrizzontali dati={incassiPerTipo} unita=" €" />
          )}
        </div>
      </div>

      <div className="card">
        <p className="titolo-sezione mb-4">Adesioni registrate per mese</p>
        <Barre
          dati={mesiRecenti(
            rsvps
              .map((r) => eventi.find((e) => e.id === r.eventId)?.inizio)
              .filter((d): d is Date => !!d),
          )}
        />
      </div>
    </>
  );
}
