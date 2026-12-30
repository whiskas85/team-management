import type { StatoAssicurazione, StatoOperatore } from '@prisma/client';
import { prisma } from './db';
import { inRipiego, vedeAttivitaSquadra, type Tono } from './domain';
import { iniziali, nomeCompleto } from './format';
import { chiaveDaColonna, chiaveGiorno, dataLocale, giorniDi } from './giorni';
import { quotaPer } from './quote';

/**
 * Chi gioca da ospite va coperto con una giornaliera.
 *
 * Due condizioni insieme: non essere della squadra — i soci hanno la loro
 * tessera annuale, e segnalarli qui riempirebbe ogni attività di allarmi che
 * riguardano un'altra pagina — e non avere comunque un'annuale valida nel
 * giorno dell'attività, perché capita l'ospite già tesserato altrove.
 */
export function serveGiornaliera(
  diSquadra: boolean,
  stato: StatoOperatore,
  tessere: { status: string; scadeIl: Date | null }[],
  quando: Date,
): boolean {
  if (diSquadra) return false;
  if (stato === 'DISABILITATO' || stato === 'RIFIUTATO') return false;

  const coperto = tessere.some(
    (t) => t.status === 'ATTIVA' && (!t.scadeIl || t.scadeIl >= quando),
  );
  return !coperto;
}

/**
 * Sotto questa soglia le polizze prova vanno ricomprate.
 *
 * Sta in un posto solo perche' e' la stessa soglia in tre punti: il riquadro
 * della giacenza che diventa rosso, la notifica che parte a chi le compra, e
 * la previsione che segna in ambra le attivita' in cui si va al limite. Se
 * divergessero, il numero rosso e l'avviso racconterebbero due storie.
 */
export const SCORTA_POLIZZE = 5;

/** La polizza di ripiego com'è impostata: quanto, in che cassa, con che nome. */
export type Ripiego = {
  importo: number;
  /** Dalla voce del tariffario: si paga per ogni giorno dell'attività. */
  perGiorno: boolean;
  /** La cassa in cui entra: nulla, quella del club. */
  cassaId: string | null;
  /** Il nome della voce del tariffario, se viene da lì. */
  nome: string | null;
};

/**
 * La polizza di ripiego, o null se è spenta (vedi inRipiego).
 *
 * Una voce del tariffario scelta vale lei — importo, cassa, «per giorno» —
 * così il prezzo si cambia in un posto solo, il tariffario. Altrimenti
 * l'importo e la cassa scritti a mano.
 */
export async function ripiegoImpostato(): Promise<Ripiego | null> {
  const conf = await prisma.impostazioni.findUnique({
    where: { id: 'app' },
    select: {
      polizzaRipiego: true,
      polizzaRipiegoCassaId: true,
      polizzaRipiegoTariffa: {
        select: { nome: true, importo: true, cassaId: true, perGiorno: true },
      },
    },
  });
  const t = conf?.polizzaRipiegoTariffa;
  if (t) {
    return { importo: Number(t.importo), perGiorno: t.perGiorno, cassaId: t.cassaId, nome: t.nome };
  }
  if (conf?.polizzaRipiego == null) return null;
  return {
    importo: Number(conf.polizzaRipiego),
    perGiorno: false,
    cassaId: conf.polizzaRipiegoCassaId,
    nome: null,
  };
}

/** Il costo della polizza di ripiego, o null se è spenta. */
export async function costoRipiego(): Promise<number | null> {
  return (await ripiegoImpostato())?.importo ?? null;
}

export const ETICHETTA_ASSICURAZIONE: Record<StatoAssicurazione, string> = {
  NON_ASSICURATO: 'non assicurato',
  RICHIESTA: 'richiesta inviata',
  ASSICURATO: 'assicurato',
  ERRORE: 'assicurazione fallita',
};

export const TONO_ASSICURAZIONE: Record<StatoAssicurazione, Tono> = {
  NON_ASSICURATO: 'danger',
  RICHIESTA: 'warn',
  ASSICURATO: 'ok',
  ERRORE: 'danger',
};

// i giorni stanno in un modulo loro, senza database: li usa anche il browser
export {
  chiaveDaColonna,
  chiaveGiorno,
  dataLocale,
  etichettaGiorno,
  giornoDaChiave,
  giorniDi,
} from './giorni';

/**
 * La quota di un'attività è saldata?
 *
 * Nessuna quota vuol dire niente da pagare — un'attività gratuita, o una
 * riserva che il posto non ce l'ha — e non "non ha pagato": trattarli allo
 * stesso modo bloccherebbe la copertura di chi non deve un euro a nessuno.
 */
export const quotaSaldata = (quota: { status: string } | null | undefined) =>
  // «non gestita»: si paga fuori dal gestionale, e per il gestionale è chiusa
  !quota || quota.status === 'PAGATO' || quota.status === 'NON_GESTITO';

/**
 * Si può assicurare?
 *
 * Saldata davvero, **oppure** dichiarata dal diretto interessato: chi ha detto
 * «te li do in contanti» ci ha messo la faccia sui pagamenti, e la segreteria
 * ha solo da confermare l'incasso. Aspettare quella conferma vorrebbe dire
 * lasciare scoperto in campo qualcuno che ha già fatto la sua parte.
 *
 * Resta fuori solo chi non ha né pagato né detto niente: la polizza la paga il
 * club e non torna indietro, quindi il rischio si prende quando qualcuno se
 * l'è preso prima.
 */
export const quotaOnorata = (
  quota: { status: string; dichiaratoIl: Date | null } | null | undefined,
) => quotaSaldata(quota) || quota?.dichiaratoIl != null;

/**
 * Chi non paga niente non si assicura.
 *
 * Quando un nuovo viene invitato con la quota a zero — «Nessuna quota»,
 * l'open day offerto, la riunione — la giornaliera non si propone: né il
 * pallino rosso «non assicurato» nell'attività, né la pagina delle polizze, né
 * le polizze automatiche, che ne avrebbero comprata una vera.
 *
 * Conta il **prezzo** dell'attività per quella persona, non le quote già
 * nate: su una gara con lo schieramento la quota nasce quando il TL schiera,
 * e un nuovo segnato ma non ancora schierato non ne ha — ma non per questo
 * gioca gratis. Il prezzo è quello del club più quelli delle altre casse: il
 * Corso CQB che non chiede niente al club ma quaranta euro a un'altra associazione non
 * è gratis.
 */
export function nienteDaPagare(
  e: {
    costo: unknown;
    costoEsterni: unknown;
    quoteCasse: { importo: unknown; importoEsterni: unknown }[];
  },
  stato: StatoOperatore,
): boolean {
  const club = quotaPer(e, stato).importo;
  const altre = e.quoteCasse.reduce(
    (t, q) => t + quotaPer({ costo: q.importo, costoEsterni: q.importoEsterni }, stato).importo,
    0,
  );
  return club + altre === 0;
}

/** Com'è composta la quota di un'attività, quanto serve a sapere cosa paga la polizza. */
export type ComposizionePolizza = {
  costoEsterni: unknown;
  vociSquadra: string[];
  vociEsterni: string[];
  quoteCasse: { cassaId: string; importoEsterni: unknown }[];
  vociAttivita: {
    cassaId: string | null;
    perEsterni: boolean;
    scelta: boolean;
    perPolizza: boolean;
  }[];
};

/** Una voce del tariffario, per quello che conta alla polizza. */
export type TariffaPolizza = { id: string; cassaId: string | null; perPolizza: boolean };

/** Le voci del tariffario che un'attività usa, lette per la polizza. */
export async function tariffePolizza(ids: string[]): Promise<TariffaPolizza[]> {
  if (ids.length === 0) return [];
  return prisma.tariffa.findMany({
    where: { id: { in: ids } },
    select: { id: true, cassaId: true, perPolizza: true },
  });
}

/**
 * Le casse la cui quota paga la polizza di chi viene da fuori.
 *
 * Lo dice la voce, non la cassa: nel tariffario ogni voce ha «paga la polizza
 * giornaliera», e così le quote aggiunte con il +. Una cassa conta quando la
 * quota che chiede a un esterno contiene una di quelle voci — sul Corso CQB la
 * giornata a chi tiene i nuovi sì, l'istruttore a un'altra associazione no. Chi viene
 * da fuori paga le voci della card esterni; dove per quella cassa la card è
 * vuota paga come la squadra, e allora contano le voci della squadra. Il club
 * è la chiave vuota.
 */
export function cassePerPolizza(e: ComposizionePolizza, tariffe: TariffaPolizza[]): Set<string> {
  const chiavi = new Set<string>();
  for (const cassaId of [null, ...e.quoteCasse.map((q) => q.cassaId)]) {
    const comeSquadra =
      cassaId === null
        ? e.costoEsterni == null
        : e.quoteCasse.find((q) => q.cassaId === cassaId)?.importoEsterni == null;
    const ids = comeSquadra ? e.vociSquadra : e.vociEsterni;
    const dalListino = tariffe.some(
      (t) => t.perPolizza && t.cassaId === cassaId && ids.includes(t.id),
    );
    const aggiunte = e.vociAttivita.some(
      (v) => v.perPolizza && v.scelta && v.cassaId === cassaId && v.perEsterni === !comeSquadra,
    );
    if (dalListino || aggiunte) chiavi.add(cassaId ?? '');
  }
  return chiavi;
}

/** Delle quote di una persona, quelle che pagano la polizza. */
export const quotePerPolizza = <T extends { cassaId: string | null }>(
  quote: T[],
  casse: Set<string>,
) => quote.filter((q) => casse.has(q.cassaId ?? ''));

/** Tutte le quote che la polizza aspetta sono pagate o dichiarate. */
export const quoteOnorate = (
  quote: { status: string; dichiaratoIl: Date | null }[],
) => quote.every((q) => quotaOnorata(q));

/** La copertura di un ospite in un giorno dell'attività. */
export type GiornoDaCoprire = {
  /** «2026-09-12». */
  giorno: string;
  /** Gli serve la giornaliera, o ha già un'annuale valida quel giorno. */
  serve: boolean;
  copertura: StatoAssicurazione;
  codice: string | null;
};

export type NuovoDaCoprire = {
  id: string;
  /** Per esteso, callsign compreso: chi apre questa pagina segue le persone. */
  nome: string;
  iniziali: string;
  /** Ha una foto del profilo: senza, l'avatar mostra le iniziali. */
  foto: boolean;
  stato: StatoOperatore;
  /**
   * Un'attività di due giorni vuole due polizze: una voce per giorno, e
   * ognuna si fa per conto suo.
   */
  giorni: GiornoDaCoprire[];
  /** Ha detto lui di aver pagato: la segreteria deve ancora confermare. */
  dichiarata: boolean;
  /** Saldata o dichiarata: è la condizione per poterlo assicurare. */
  copribile: boolean;
  /** La quota di quella giornata è saldata. Quanto sia, qui, non si dice. */
  pagato: boolean;
  /** Ha una quota aperta: senza, "non pagato" non vorrebbe dire niente. */
  haQuota: boolean;
  /** Senza data e luogo di nascita il portale non emette niente. */
  datiCompleti: boolean;
  /**
   * È della squadra, ma senza il certificato che l'attività chiede: gioca con
   * la polizza di ripiego, e va assicurato come chi viene da fuori.
   */
  senzaCertificato: boolean;
};

export type AttivitaDaCoprire = {
  id: string;
  titolo: string;
  quando: Date;
  tipo: string | null;
  dove: string | null;
  /** I giorni ancora da giocare: quelli passati non si coprono più. */
  giorni: string[];
  /**
   * Le polizze automatiche per questa attività: vuoto è «come dice
   * l'impostazione generale», acceso e spento sono una decisione presa qui.
   */
  assicuraAuto: boolean | null;
  nuovi: NuovoDaCoprire[];
  /**
   * Quante polizze aspettano davvero: una per ospite e per giorno, con la
   * quota saldata o dichiarata e i dati a posto.
   */
  daFare: number;
};

/**
 * Le attività in programma con gli ospiti che ci vengono.
 *
 * Sta qui e non nella pagina perché da questa stessa lettura escono anche il
 * pallino del menu (pallinoPolizze) e le polizze automatiche.
 *
 * Solo le attività **rilasciate e non ancora passate**: su una giocata di
 * marzo non c'è più niente da assicurare, e su una bozza non si è ancora
 * segnato nessuno.
 */
export async function attivitaDaCoprire(): Promise<AttivitaDaCoprire[]> {
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);

  const eventi = await prisma.event.findMany({
    // anche quelle cominciate ieri e non ancora finite: una 24 ore partita
    // sabato ha ancora la domenica da coprire
    where: {
      status: 'RILASCIATA',
      OR: [{ inizio: { gte: oggi } }, { fine: { gte: oggi } }],
    },
    orderBy: { inizio: 'asc' },
    include: {
      tipo: {
        select: { nome: true, certMedico: true, certAgonistico: true, ripiegoPolizza: true },
      },
      field: { select: { nome: true } },
      giornaliere: { select: { userId: true, giorno: true, stato: true, codice: true } },
      // i rimborsi sono movimenti a sé: non dicono niente su cosa è dovuto
      // i rimborsi sono movimenti a sé: non dicono niente su cosa è dovuto
      payments: {
        where: { tipo: { not: 'RIMBORSO' } },
        select: { userId: true, status: true, dichiaratoIl: true, cassaId: true, importo: true },
      },
      // com'è composta la quota: serve a sapere quale paga la polizza
      quoteCasse: { select: { cassaId: true, importo: true, importoEsterni: true } },
      vociAttivita: {
        select: { cassaId: true, perEsterni: true, scelta: true, perPolizza: true },
      },
      rsvps: {
        // Solo chi ha detto **sì**.
        //
        // Prima bastava non aver detto no, e così nell'elenco finivano anche i
        // «forse», col loro pulsante «Assicura» accanto. Ma una polizza
        // giornaliera consuma una polizza vera e non si annulla: farla a chi
        // ancora non sa se viene vuol dire buttarla via ogni volta che poi non
        // si presenta. Chi passa da «forse» a «sì» compare qui in quel
        // momento, che è esattamente quando la polizza va fatta.
        where: { status: 'PRESENTE', sospesa: false },
        include: {
          user: {
            select: {
              id: true,
              nome: true,
              cognome: true,
              callsign: true,
              stato: true,
              dataNascita: true,
              luogoNascita: true,
              fotoPath: true,
              figtCards: { select: { status: true, scadeIl: true } },
              certificates: { select: { status: true, scadeIl: true, tipo: true } },
            },
          },
        },
      },
    },
  });

  const ripiego = await ripiegoImpostato();
  // la cassa la cui quota paga la polizza di ripiego (il club è la chiave vuota)
  const cassaRipiego = ripiego?.cassaId ?? '';
  // le voci del tariffario usate da queste attività, lette una volta sola
  const tariffe = await tariffePolizza([
    ...new Set(eventi.flatMap((e) => [...e.vociSquadra, ...e.vociEsterni])),
  ]);

  return eventi.map((e) => {
    // una copertura per persona e per giorno
    const coperture = new Map(
      e.giornaliere.map((g) => [`${g.userId}|${chiaveDaColonna(g.giorno)}`, g]),
    );
    // i giorni già passati non si coprono più: il portale non torna indietro
    const giorni = giorniDi(e.inizio, e.fine).filter((g) => g >= chiaveGiorno(oggi));
    // più quote per persona, e fra queste quelle che pagano la polizza
    const quote = new Map<string, (typeof e.payments)[number][]>();
    for (const p of e.payments) quote.set(p.userId, [...(quote.get(p.userId) ?? []), p]);
    const casse = cassePerPolizza(e, tariffe);

    // della squadra ma senza certificato, dove la tipologia ammette il
    // ripiego: si assicura anche lui, e la sua polizza la paga la quota del club
    const senzaCert = (r: (typeof e.rsvps)[number]) =>
      inRipiego(e.tipo, r.user.stato, r.user.certificates, e, ripiego?.importo ?? null);

    const nuovi = e.rsvps
      .filter((r) =>
        senzaCert(r)
          ? true
          : // invitato con la quota a zero: la polizza non si propone
            !vedeAttivitaSquadra(r.user.stato) && !nienteDaPagare(e, r.user.stato),
      )
      .map((r) => {
        const ripiegato = senzaCert(r);
        // tutte le sue quote dicono se ha pagato; quelle con le voci che
        // pagano la polizza dicono se lo si può assicurare
        const sue = quote.get(r.userId) ?? [];
        const perPolizza = quotePerPolizza(
          sue,
          ripiegato ? new Set([...casse, cassaRipiego]) : casse,
        );
        return {
          id: r.userId,
          nome: nomeCompleto(r.user),
          iniziali: iniziali(r.user.nome, r.user.cognome),
          foto: !!r.user.fotoPath,
          stato: r.user.stato,
          giorni: giorni.map((giorno) => {
            const g = coperture.get(`${r.userId}|${giorno}`);
            return {
              giorno,
              // in ripiego la tessera annuale non basta: senza certificato
              // non lo copre, e la giornaliera serve comunque
              serve:
                ripiegato ||
                serveGiornaliera(false, r.user.stato, r.user.figtCards, dataLocale(giorno)),
              copertura: g?.stato ?? 'NON_ASSICURATO',
              codice: g?.codice ?? null,
            };
          }),
          pagato: sue.every((q) => quotaSaldata(q)),
          // dichiarata ma non ancora confermata: basta per coprire, non per
          // dire che i soldi sono entrati — sono due cose diverse e si leggono
          // diverse
          dichiarata: sue.some((q) => q.dichiaratoIl != null && !quotaSaldata(q)),
          copribile: quoteOnorate(perPolizza),
          haQuota: sue.length > 0,
          datiCompleti: r.user.dataNascita !== null && r.user.luogoNascita !== null,
          senzaCertificato: ripiegato,
        } satisfies NuovoDaCoprire;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'it'));

    return {
      id: e.id,
      titolo: e.titolo,
      quando: e.inizio,
      tipo: e.tipo?.nome ?? null,
      dove: e.field?.nome ?? e.luogo ?? null,
      giorni,
      assicuraAuto: e.assicuraAuto,
      nuovi,
      // per giorno, e con la stessa condizione del pulsante: saldata o
      // dichiarata. Contare solo le saldate faceva dire al pallino meno di
      // quanto la pagina lasciasse fare
      daFare: nuovi.reduce(
        (t, n) =>
          t +
          (n.copribile && n.datiCompleti
            ? n.giorni.filter((g) => g.serve && g.copertura !== 'ASSICURATO').length
            : 0),
        0,
      ),
    };
  });
}

/** Quante polizze brucia un'attività: una per persona e per giorno ancora scoperto. */
export const polizzeCheServono = (a: Pick<AttivitaDaCoprire, 'nuovi'>) =>
  a.nuovi.reduce(
    (s, n) => s + n.giorni.filter((g) => g.serve && g.copertura !== 'ASSICURATO').length,
    0,
  );

/**
 * Il conto delle polizze giocata per giocata, nell'ordine in cui arrivano: si
 * parte da quelle in cassa e si scalano quelle che ogni giocata brucerebbe.
 * Dove il residuo va sotto zero, qualcuno resta scoperto. `inCassa` nullo: non
 * si è mai letto il portale, e non si sa.
 */
export function contoPolizze(attivita: AttivitaDaCoprire[], inCassa: number | null) {
  const conto = new Map<string, { serve: number; residuo: number | null }>();
  let residuo = inCassa;
  for (const a of attivita) {
    const serve = polizzeCheServono(a);
    if (serve === 0) continue;
    if (residuo !== null) residuo -= serve;
    conto.set(a.id, { serve, residuo });
  }
  return conto;
}

/** Quanti giorni prima una giocata è «imminente», se non si è scelto altro. */
export const PREAVVISO_POLIZZE = 14;

/**
 * Il pallino delle polizze: solo quello per cui serve davvero qualcuno, e solo
 * per le giocate imminenti (i giorni si scelgono in Polizze giornaliere).
 *
 * - **A mano**: le polizze pronte da fare.
 * - **Automatiche**: niente, si fanno da sole. A meno che non bastino: allora
 *   quante ne mancano.
 */
export function polizzeDaSegnalare(
  attivita: AttivitaDaCoprire[],
  {
    automatiche,
    inCassa,
    giorni,
  }: { automatiche: boolean; inCassa: number | null; giorni: number },
  adesso = new Date(),
): number {
  const conto = contoPolizze(attivita, inCassa);
  const limite = new Date(adesso);
  limite.setHours(0, 0, 0, 0);
  limite.setDate(limite.getDate() + giorni + 1);
  return attivita.reduce((t, a) => {
    if (a.quando >= limite) return t;
    if (!(a.assicuraAuto ?? automatiche)) return t + a.daFare;
    const c = conto.get(a.id);
    if (!c || c.residuo === null || c.residuo >= 0) return t;
    return t + Math.min(c.serve, -c.residuo);
  }, 0);
}

/** Il numero accanto a «Polizze giornaliere» nel menu. */
export async function pallinoPolizze(): Promise<number> {
  const attivita = await attivitaDaCoprire();
  if (!attivita.some((a) => polizzeCheServono(a) > 0)) return 0;
  const [conf, giacenza] = await Promise.all([
    prisma.impostazioni.findUnique({
      where: { id: 'app' },
      select: { assicuraAuto: true, polizzePreavvisoGiorni: true },
    }),
    prisma.credenzialeFigt.findUnique({
      where: { id: 'figt' },
      select: { polizzeResidue: true, polizzeLetteIl: true },
    }),
  ]);
  return polizzeDaSegnalare(attivita, {
    automatiche: conf?.assicuraAuto ?? false,
    inCassa: giacenza?.polizzeLetteIl ? giacenza.polizzeResidue : null,
    giorni: conf?.polizzePreavvisoGiorni ?? PREAVVISO_POLIZZE,
  });
}
