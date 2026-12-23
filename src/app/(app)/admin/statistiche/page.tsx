import { RUOLI_PER_PERMESSI } from '@/lib/ruoli';
import { requirePermesso } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { prisma } from '@/lib/db';
import { stagioneAttiva } from '@/lib/stagioni';
import { eAtleta, statoEffettivo } from '@/lib/domain';
import { impegni } from '@/lib/impegni';
import { fmtEuro, umanizza } from '@/lib/format';
import { Intestazione, Statistica, Vuoto } from '@/components/ui';
import { Anello, Barre, BarreOrizzontali, mesiRecenti } from '@/components/Grafico';
import { Podio } from '@/components/Podio';
import { Premi, type Premio } from '@/components/Premi';
import Link from 'next/link';

/**
 * Le schede della pagina: una per argomento, si passa con ?scheda=. Ognuna ha
 * il suo permesso: Squadra, Attività e Operatori le vedono tutti, la Cassa
 * chi gestisce.
 */
const SCHEDE = [
  { chiave: 'squadra', testo: 'Squadra', permesso: 'statistiche.squadra' },
  { chiave: 'attivita', testo: 'Attività', permesso: 'statistiche.attivita' },
  { chiave: 'operatori', testo: 'Operatori', permesso: 'statistiche.operatori' },
  { chiave: 'cassa', testo: 'Cassa', permesso: 'squadra.statistiche' },
] as const;
type Scheda = (typeof SCHEDE)[number]['chiave'];

export default async function StatistichePage({
  searchParams,
}: {
  searchParams: Promise<{ scheda?: string }>;
}) {
  const me = await requirePermesso((u) => SCHEDE.some((s) => puo(u, s.permesso)));
  // solo le schede che chi guarda può aprire; chiesta un'altra, si apre la prima
  const visibili = SCHEDE.filter((s) => puo(me, s.permesso));
  const { scheda: chiesta } = await searchParams;
  const scheda: Scheda = visibili.some((s) => s.chiave === chiesta)
    ? (chiesta as Scheda)
    : visibili[0].chiave;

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
        note: true,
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
  const squadra = utenti.filter(
    (u) => (u.stato === 'SQUADRA' || u.stato === 'DA_RICONFERMARE') && eAtleta(u),
  );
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
        // solo il nick: nome e cognome solo per chi un nick non ce l'ha
        etichetta: u.callsign || `${u.nome} ${u.cognome}`,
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

  /*
   * I premi degli operatori. Per ridere, ma con numeri veri: lo storico delle
   * risposte (lo scrive il database a ogni cambio), l'appello e le macchine.
   * Solo la scheda Operatori li mostra, e solo lei va a leggere lo storico.
   */
  const premi: Premio[] = [];
  if (scheda === 'operatori') {
    const [storico, macchine] = await Promise.all([
      prisma.storicoRisposta.findMany({
        where: { eventId: { in: [...idEventi] } },
        orderBy: { quando: 'asc' },
        select: { eventId: true, userId: true, cosa: true, quando: true },
      }),
      prisma.macchina.findMany({
        where: { eventId: { in: [...idEventi] } },
        select: { autistaId: true, eventId: true },
      }),
    ]);
    const inizioDi = new Map(eventi.map((e) => [e.id, new Date(e.inizio)]));
    // le risposte vere: «TOLTO» è chi gestisce che lo leva dall'attività
    const risposte = storico.filter((v) => v.cosa !== 'TOLTO');

    // per attività e persona, le risposte in ordine
    const filo = new Map<string, typeof risposte>();
    for (const v of risposte) {
      const k = `${v.eventId}|${v.userId}`;
      filo.set(k, [...(filo.get(k) ?? []), v]);
    }
    const cambi = new Map<string, number>();
    const ultimoMinuto = new Map<string, number>();
    for (const sue of filo.values()) {
      const chi = sue[0].userId;
      // un cambio è una risposta diversa dalla precedente (la nota da sola no)
      const n = sue.filter((v, i) => i > 0 && v.cosa !== sue[i - 1].cosa).length;
      cambi.set(chi, (cambi.get(chi) ?? 0) + n);
      // la prima risposta arrivata nelle 24 ore prima dell'inizio
      const inizio = inizioDi.get(sue[0].eventId);
      const prima = sue[0].quando.getTime();
      if (inizio && prima <= inizio.getTime() && inizio.getTime() - prima < 24 * 3600 * 1000) {
        ultimoMinuto.set(chi, (ultimoMinuto.get(chi) ?? 0) + 1);
      }
    }
    // il primo a rispondere a ogni attività
    const primi = new Map<string, number>();
    const vista = new Set<string>();
    for (const v of risposte) {
      if (vista.has(v.eventId)) continue;
      vista.add(v.eventId);
      primi.set(v.userId, (primi.get(v.userId) ?? 0) + 1);
    }
    // le giornate in cui ha guidato (una macchina per impegno basta)
    const guide = new Map<string, Set<string>>();
    for (const m of macchine) {
      guide.set(m.autistaId, (guide.get(m.autistaId) ?? new Set()).add(impegnoDi(m.eventId)));
    }

    const conta = (filtro: (r: (typeof rsvps)[number]) => boolean) => {
      const m = new Map<string, number>();
      for (const r of rsvps) {
        if (idEventi.has(r.eventId) && filtro(r)) m.set(r.userId, (m.get(r.userId) ?? 0) + 1);
      }
      return m;
    };
    const perOperatore = (m: Map<string, number>) =>
      squadra.map((u) => ({
        etichetta: u.callsign || `${u.nome} ${u.cognome}`,
        valore: m.get(u.id) ?? 0,
      }));

    premi.push(
      {
        chiave: 'indeciso',
        titolo: 'Il più indeciso',
        perche: 'Ci sono, forse, no, anzi sì: chi ha cambiato risposta più volte.',
        icona: 'forse',
        tono: 'warn',
        unita: ['cambio di idea', 'cambi di idea'],
        dati: perOperatore(cambi),
      },
      {
        chiave: 'fulmine',
        titolo: 'Il fulmine',
        perche: 'Esce l’attività e lui ha già risposto: il primo a farlo, più volte di tutti.',
        icona: 'avvisi',
        tono: 'ok',
        unita: ['volta primo', 'volte primo'],
        dati: perOperatore(primi),
      },
      {
        chiave: 'ultimo-minuto',
        titolo: 'Zona Cesarini',
        perche: 'Risponde nelle ultime 24 ore prima dell’inizio. Sempre.',
        icona: 'calendario',
        tono: 'info',
        unita: ['risposta all’ultimo', 'risposte all’ultimo'],
        dati: perOperatore(ultimoMinuto),
      },
      {
        chiave: 'forse',
        titolo: 'Mister Forse',
        perche: 'Chi è rimasto più spesso sul «forse», senza mai decidersi.',
        icona: 'forse',
        tono: 'warn',
        unita: ['forse', 'forse'],
        dati: perOperatore(conta((r) => r.status === 'FORSE')),
      },
      {
        chiave: 'fantasma',
        titolo: 'Il fantasma',
        perche: 'Aveva detto «ci sono», ma all’appello nessuno l’ha visto.',
        icona: 'assente',
        tono: 'danger',
        unita: ['apparizione mancata', 'apparizioni mancate'],
        dati: perOperatore(conta((r) => r.status === 'PRESENTE' && r.presente === false)),
      },
      {
        chiave: 'sorpresa',
        titolo: 'L’imboscata',
        perche: 'Aveva detto no o forse, e all’appello era lì.',
        icona: 'presente',
        tono: 'ok',
        unita: ['sorpresa', 'sorprese'],
        dati: perOperatore(conta((r) => r.status !== 'PRESENTE' && r.presente === true)),
      },
      {
        chiave: 'tassista',
        titolo: 'Il tassista',
        perche: 'Chi ha messo la macchina a disposizione più giornate.',
        icona: 'macchina',
        tono: 'info',
        unita: ['giornata al volante', 'giornate al volante'],
        dati: perOperatore(new Map([...guide].map(([k, v]) => [k, v.size]))),
      },
      {
        chiave: 'poeta',
        titolo: 'Il poeta',
        perche: 'Non risponde e basta: ci scrive sempre una nota.',
        icona: 'commento',
        tono: 'info',
        unita: ['nota', 'note'],
        dati: perOperatore(conta((r) => !!r.note?.trim())),
      },
    );
  }

  // il nome della stagione lo decide chi l'ha aperta, non il calendario:
  // calcolarlo qui vorrebbe dire scrivere "2026/2027" dove la squadra legge "2026"
  const stagione = await stagioneAttiva();

  return (
    <>
      <Intestazione
        titolo="Statistiche"
        sottotitolo={`Andamento del team · stagione ${stagione.nome}`}
        azioni={
          <div className="flex rounded-md border border-line p-0.5">
            {visibili.map((v) => (
              <Link
                key={v.chiave}
                href={
                  v.chiave === 'squadra'
                    ? '/admin/statistiche'
                    : `/admin/statistiche?scheda=${v.chiave}`
                }
                className={`rounded px-3 py-1.5 text-xs ${
                  scheda === v.chiave ? 'bg-nvg/15 text-nvg' : 'text-muted'
                }`}
              >
                {v.testo}
              </Link>
            ))}
          </div>
        }
      />

      {scheda === 'squadra' && (
        <>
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
              etichetta="Certificati in regola"
              valore={`${certValidi}/${squadra.length}`}
              tono={certValidi < squadra.length ? 'warn' : 'ok'}
            />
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
      )}

      {scheda === 'attivita' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card">
            <p className="titolo-sezione mb-4">Eventi per tipologia</p>
            {perTipo.length === 0 ? (
              <Vuoto testo="Nessun evento." />
            ) : (
              <BarreOrizzontali dati={perTipo} />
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
        </div>
      )}

      {scheda === 'operatori' && (
        <>
          <div className="card mb-6">
            <p className="titolo-sezione mb-4">Classifica delle presenze</p>
            {classifica.every((c) => c.valore === 0) ? (
              <Vuoto testo="Nessuna presenza registrata." />
            ) : (
              <Podio dati={classifica} />
            )}
          </div>

          <p className="titolo-sezione mb-1">I premi della squadra</p>
          <p className="mb-4 text-xs text-muted">
            Per ridere, ma con i numeri veri: le risposte date, l’appello e le macchine.
          </p>
          <Premi premi={premi} />
        </>
      )}

      {scheda === 'cassa' && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Statistica etichetta="Incassato" valore={fmtEuro(incassato)} tono="ok" />
            <Statistica
              etichetta="Da incassare"
              valore={fmtEuro(daIncassare)}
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

          <div className="card">
            <p className="titolo-sezione mb-4">Incassi per voce (€)</p>
            {incassiPerTipo.length === 0 ? (
              <Vuoto testo="Nessun incasso registrato." />
            ) : (
              <BarreOrizzontali dati={incassiPerTipo} unita=" €" />
            )}
          </div>
        </>
      )}
    </>
  );
}
