'use server';

import { togliFileChat } from '@/lib/chat';
import { puo, puoSu } from '@/lib/permessi';
import { RUOLI_PER_PERMESSI, soloAtleti } from '@/lib/ruoli';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { diffondiEvento, ritiraEvento, segnalaNumeri } from '@/lib/eventi-condivisi';
import { prisma } from '@/lib/db';
import { fmtEuro, nomeCompleto } from '@/lib/format';
import { avvisaPersona } from '@/lib/avvisi';
import { prezzoNoleggio } from '@/lib/quote';
import { costoRipiego, ripiegoImpostato } from '@/lib/assicurazione';
import { accoda } from '@/lib/federazione-coda';
import {
  coperturaDi,
  disponibilitaDaRivedere,
  motivoNonCoperto,
  regolaCopertura,
} from '@/lib/copertura';
import { stagioneAttiva } from '@/lib/stagioni';
import {
  componiQuota,
  leggiQuoteAttivita,
  salvaQuoteCasse,
  NESSUNA_QUOTA,
  quotaPer,
  sommaRighe,
  spaccatoRighe,
  vociSpuntate,
  type QuoteAttivita,
  type RigaQuota,
} from '@/lib/quote';
import { annoCredibile, annoSbagliato, giorniDi } from '@/lib/giorni';
import { getCurrentUser, requireUser } from '@/lib/auth';
import { avvisaCreditoArrivato } from '@/lib/avviso-credito';
import { chatApertaDi, diciSeAperta } from '@/lib/chat';
import { puoGestireCassa, quoteTutteSaldate } from '@/lib/casse';
import {
  chiudiQuoteAnnullata,
  pagaConCredito,
  parteDaCredito,
  passaCredito,
  quotaInCredito,
  riprendiCredito,
} from '@/lib/credito';
import { Prisma } from '@prisma/client';
import {
  MOTIVO_NON_IDONEO,
  NOTA_AGGIUNTO_STAFF,
  conFormazione,
  eAtleta,
  idoneoAl,
  idoneoPer,
  inRipiego,
  finoA,
  scadeCertificatoValido,
  STATI_SQUADRA,
  occupaPosto,
  schierato,
  serveCertificato,
  tieneInMano,
  vedeAttivitaSquadra,
} from '@/lib/domain';
import { data, enumOpt, enumVal, intOpt, num, str, strOpt, type StatoForm } from '@/lib/form';

const VISIBILITA = ['TEAM', 'TUTTI', 'INVITO'] as const;
const STATI = ['CREATA', 'RILASCIATA', 'ANNULLATA', 'CONCLUSA'] as const;
const RSVP = ['PRESENTE', 'ASSENTE', 'FORSE'] as const;
const ASSEGNAZIONI = ['NON_ASSEGNATO', 'CONVOCATO', 'TITOLARE', 'TOC', 'RISERVA'] as const;


/** Su un'attività di un'altra squadra collegata, i campi che decide lei. */
const CAMPI_DELL_ORGANIZZATORE = [
  'titolo',
  'descrizione',
  'inizio',
  'fine',
  'durataOre',
  'fieldId',
  'luogo',
  'luogoLat',
  'luogoLng',
  'ritrovo',
  'ritrovoLat',
  'ritrovoLng',
  'oraRitrovo',
  'linkRiunione',
];

/**
 * Una modifica fatta da noi su un'attività di cui ci hanno dato la gestione:
 * va all'organizzatore, che la applica e la rimanda a tutte le squadre.
 * Solo i campi suoi, e solo quelli che il modulo ha davvero mandato.
 */
async function proponiModifica(collegamentoId: string, idRemoto: string, scelti: Record<string, unknown>) {
  const campi: Record<string, unknown> = {};
  for (const k of CAMPI_DELL_ORGANIZZATORE) {
    if (k === 'fieldId' || !(k in scelti)) continue;
    const v = scelti[k];
    campi[k] = v instanceof Date ? v.toISOString() : v;
  }
  await accoda(collegamentoId, 'evento-modifica', {
    id: idRemoto,
    campi,
  } as unknown as Prisma.InputJsonValue).catch(() => null);
}

function aggiorna(id?: string) {
  // le adesioni cambiano quasi sempre passando di qui: i numeri vanno a chi
  // li deve sapere — l'organizzatore, o le squadre collegate invitate
  if (id) void segnalaNumeri(id).catch(() => null);
  revalidatePath('/calendario');
  revalidatePath('/dashboard');
  revalidatePath('/admin/statistiche');
  if (id) revalidatePath(`/calendario/${id}`);
}

/** Crea o aggiorna un evento. Solo admin. */
export async function salvaEvento(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();

  // Il team leader può sistemare la logistica di un'attività già creata:
  // titolo, dove si gioca, dove ci si trova. È lui che il sabato sera scopre
  // che il campo ha cambiato ingresso, e farglielo chiedere all'admin vuol
  // dire che l'informazione arriva alla squadra il giorno dopo. Quote, posti e
  // destinatari restano a chi gestisce il calendario: lì si decide, non si
  // corregge.
  const id = str(fd, 'id');
  // l'organizzatore di un'attività la modifica tutta anche senza il ruolo
  // (calendario.gestisci «sulle proprie»); crearne di nuove no
  const eOrganizzatore = id
    ? (await prisma.event.findUnique({ where: { id }, select: { organizzatoreId: true } }))
        ?.organizzatoreId === me.id
    : false;
  const soloLogistica = !puoSu(me, 'calendario.gestisci', eOrganizzatore);
  if (soloLogistica && !puo(me, 'calendario.logistica')) {
    return { errore: 'Solo l’admin può gestire il calendario.' };
  }

  // Organizzata da un'altra squadra collegata: titolo, date, descrizione e
  // luoghi arrivano da loro, e qui non si toccano — il modulo non li mostra,
  // e se arrivassero lo stesso si tengono quelli che ci sono. Tranne quando ci
  // hanno dato la **gestione**: allora li si cambia anche da qui, e la modifica
  // va a loro, che la applicano e la rimandano a tutti.
  const origine = id
    ? await prisma.event.findUnique({
        where: { id },
        select: {
          origineCollegamentoId: true,
          origineIdRemoto: true,
          origineAccesso: true,
          origineCollegamento: { select: { stato: true } },
          titolo: true,
          inizio: true,
          fine: true,
        },
      })
    : null;
  const gestita =
    !!origine?.origineCollegamentoId &&
    origine.origineAccesso === 'GESTIONE' &&
    origine.origineCollegamento?.stato === 'ATTIVO';
  const condivisa = !!origine?.origineCollegamentoId && !gestita;
  const titolo = condivisa ? origine!.titolo : str(fd, 'titolo');
  if (!titolo) return { errore: 'Il titolo è obbligatorio.' };
  // il team leader corregge, non crea: senza un'attività da sistemare non ha
  // niente da fare qui
  if (soloLogistica && !id) return { errore: 'Solo l’admin può creare un’attività.' };

  const inizio = condivisa ? origine!.inizio : data(fd, 'inizio');
  if (!soloLogistica && !inizio) return { errore: 'La data di inizio è obbligatoria.' };

  const fine = condivisa ? origine!.fine : data(fd, 'fine');
  if (fine && inizio && fine < inizio) return { errore: 'La fine non può precedere l’inizio.' };
  // un anno a tre cifre il browser lo lascia passare: qui si ferma, prima che
  // un'attività lunga secoli finisca nelle statistiche di tutti
  for (const [campo, d] of [
    ['Inizio', inizio],
    ['Fine', fine],
    ['Ora del ritrovo', data(fd, 'oraRitrovo')],
  ] as const) {
    if (d && !annoCredibile(d)) return { errore: annoSbagliato(campo, d) };
  }

  const esistente = id ? await prisma.event.findUnique({ where: { id } }) : null;
  if (id && !esistente) return { errore: 'Attività non trovata.' };

  // Ogni attività appartiene a una stagione: di solito quella in corso, ma la
  // gara di settembre si organizza a giugno e va nella stagione dopo. Chi la
  // scrive lo dice qui; senza indicazione resta quella in cui l'attività è
  // nata, perché le voci di listino da usare sono le sue e non quelle
  // dell'anno in cui la si sta ritoccando.
  // Un'attività nuova senza stagione detta (dall'assistente, per esempio) va
  // in quella in cui cade la sua data, se c'è ed è aperta: le uscite del 2027
  // scritte a dicembre non sono della stagione in corso.
  const stagioneScelta = strOpt(fd, 'stagioneId');
  const stagioneDellaData =
    !stagioneScelta && !esistente && inizio
      ? await prisma.stagione.findFirst({
          where: { chiusa: false, inizio: { lte: inizio }, fine: { gte: inizio } },
          orderBy: { inizio: 'desc' },
          select: { id: true },
        })
      : null;
  const stagioneId = stagioneScelta
    ? ((
        await prisma.stagione.findFirst({
          where: { id: stagioneScelta, chiusa: false },
          select: { id: true },
        })
      )?.id ?? esistente?.stagioneId ?? (await stagioneAttiva()).id)
    : (esistente?.stagioneId ?? stagioneDellaData?.id ?? (await stagioneAttiva()).id);

  // due quote: chi è in squadra e chi viene da fuori non pagano la stessa cosa.
  // Le voci «al giorno» contano i giorni che l'attività occupa, con le date di
  // questo salvataggio: se le si sposta, il conto si rifà da solo
  const giorni = inizio ? giorniDi(inizio, fine).length : 1;
  // Una quota che il modulo non ha mostrato non si tocca. Prima una card
  // nascosta — gli esterni su un'attività di squadra, i soldi di una riunione —
  // arrivava vuota, e il salvataggio cancellava il prezzo che c'era: i nuovi
  // finivano a pagare come la squadra senza che nessuno l'avesse deciso
  const tieni = (importo: unknown, dettaglio: string | null | undefined) => ({
    quota: importo == null ? null : Number(importo),
    dettaglio: dettaglio ?? null,
  });
  // Le quote come le ha lasciate il modulo: le voci del tariffario spuntate e
  // quelle aggiunte con il +, cassa per cassa. Quelle del club fanno la quota
  // di sempre; le altre casse hanno la loro, salvata dopo.
  const quote = soloLogistica ? null : await leggiQuoteAttivita(fd, stagioneId, giorni);
  const delClub = (righe: RigaQuota[] | undefined) => ({
    quota: sommaRighe(righe),
    dettaglio: spaccatoRighe(righe),
  });
  const squadra = quote?.lati.squadra
    ? delClub(quote.squadra.get(null))
    : tieni(esistente?.costo, esistente?.dettaglioCosto);
  const esterni = quote?.lati.esterni
    ? delClub(quote.esterni.get(null))
    : tieni(esistente?.costoEsterni, esistente?.dettaglioCostoEsterni);
  // le voci spuntate, per riaprire il modulo com'era
  const composizione = {
    ...(quote?.lati.squadra ? { vociSquadra: quote.tariffe.squadra } : {}),
    ...(quote?.lati.esterni ? { vociEsterni: quote.tariffe.esterni } : {}),
  };

  // stato e visibilità non passano da qui: si governano con i pulsanti sulla
  // scheda, così non si rilascia un'attività per sbaglio da una tendina
  // Quello che il team leader può toccare: il titolo e i luoghi. Sono i campi
  // che cambiano il sabato sera, non quelli su cui si decide.
  const logistica = {
    titolo,
    fieldId: strOpt(fd, 'fieldId'),
    luogo: strOpt(fd, 'luogo'),
    luogoLat: num(fd, 'luogoLat'),
    luogoLng: num(fd, 'luogoLng'),
    ritrovo: strOpt(fd, 'ritrovo'),
    ritrovoNome: strOpt(fd, 'ritrovoNome'),
    ritrovoLat: num(fd, 'ritrovoLat'),
    ritrovoLng: num(fd, 'ritrovoLng'),
    oraRitrovo: data(fd, 'oraRitrovo'),
  };

  const valori = {
    ...logistica,
    descrizione: strOpt(fd, 'descrizione'),
    tipoId: strOpt(fd, 'tipoId'),
    // La durata dichiarata si scrive e basta: **non si confronta con inizio e
    // fine**. Una 24 ore si gioca dentro un fine settimana che parte il
    // venerdì, perché quello spazio va tenuto occupato tutto — si viaggia, si
    // monta, si dorme, si smonta. La gara dura quello che dice il volantino,
    // l'attività dura quello che occupa: sono due fatti diversi e nessuno dei
    // due è sbagliato. Un controllo che pretendesse di farli coincidere
    // costringerebbe a scrivere una data falsa per far tacere un avviso.
    durataOre: intOpt(fd, 'durataOre'),
    inizio: inizio!,
    fine,
    // La stagione si salva anche modificando: prima valeva solo alla
    // creazione, e cambiarla dal modulo non restava
    stagioneId,
    costo: squadra.quota,
    dettaglioCosto: squadra.dettaglio,
    costoEsterni: esterni.quota,
    dettaglioCostoEsterni: esterni.dettaglio,
    ...composizione,
    maxPartecipanti: intOpt(fd, 'maxPartecipanti'),
    chiusuraIscrizioni: data(fd, 'chiusuraIscrizioni'),
    // i kit a noleggio per i nuovi: vuoto, il noleggio non c'è
    kitNoleggio: (() => {
      const n = intOpt(fd, 'kitNoleggio');
      return n === null || n < 0 ? null : n;
    })(),
    // le polizze automatiche su questa attività: vuoto resta vuoto, cioè
    // «come dice l'impostazione generale»
    assicuraAuto: { si: true, no: false }[str(fd, 'assicuraAuto')] ?? null,
    // la chat: vuoto, come dice la tipologia. Un modulo che non la mostra non la tocca
    ...(fd.has('chatAperta') ? { chatAperta: { si: true, no: false }[str(fd, 'chatAperta')] ?? null } : {}),
    // a quale altra attività è legata: mai a sé stessa, che sarebbe un anello
    collegatoAId: strOpt(fd, 'collegatoAId') === id ? null : strOpt(fd, 'collegatoAId'),
    note: strOpt(fd, 'note'),
    // il costo per le squadre ospiti collegate; se il modulo non l'ha
    // mostrato (una riunione, un'attività di altri) resta com'era
    ...(fd.has('costoOspiti')
      ? {
          costoOspiti: (() => {
            const n = num(fd, 'costoOspiti');
            return n !== null && n > 0 ? n : null;
          })(),
          costoOspitiPer:
            str(fd, 'costoOspitiPer') === 'SQUADRA' ? ('SQUADRA' as const) : ('OPERATORE' as const),
          // in che cassa finiscono: vuoto = quella del club
          cassaOspitiId: strOpt(fd, 'cassaOspitiId'),
        }
      : {}),
  };

  if (id) {
    const scelti: Record<string, unknown> = { ...(soloLogistica ? logistica : valori) };
    if (condivisa) for (const k of CAMPI_DELL_ORGANIZZATORE) delete scelti[k];
    // i nostri campi non esistono di là: il campo scelto diventa un luogo
    // scritto, con le sue coordinate, come quando arriva da loro
    if (gestita && scelti.fieldId) {
      const f = await prisma.field.findUnique({ where: { id: scelti.fieldId as string } });
      if (f) {
        scelti.luogo = [f.nome, f.indirizzo, f.citta].filter(Boolean).join(', ');
        scelti.luogoLat = f.lat;
        scelti.luogoLng = f.lng;
      }
      scelti.fieldId = null;
    }
    const eraAperta = await chatApertaDi(id);
    await prisma.event.update({
      where: { id },
      data: scelti as typeof valori,
    });
    // vale anche cambiando solo la tipologia
    const aperta = await chatApertaDi(id);
    if (aperta !== eraAperta) await diciSeAperta(id, aperta);
    if (gestita) await proponiModifica(origine!.origineCollegamentoId!, origine!.origineIdRemoto!, scelti);

    if (quote) await salvaQuoteCasse(id, quote);
    await salvaReferenti(id, fd);
    if (puo(me, 'calendario.gestisci')) await salvaOrganizzatore(id, fd);

    // Il costo può arrivare dopo che la gente si è già segnata: senza questo
    // giro le quote non nascevano più, e chi era titolare non vedeva niente
    // fra i suoi pagamenti.
    // la data può essere passata da un anno all'altro
    await rivediDisponibilita();
    await allineaQuoteEvento(id);
    // le squadre collegate invitate ricevono l'attività aggiornata
    await diffondiEvento(id).catch(() => null);

    aggiorna(id);
    revalidatePath('/pagamenti');
    revalidatePath('/admin/pagamenti');
    revalidatePath('/cassa');

    // «Salva e rilascia», dalla scheda Rilascio di una bozza: le modifiche
    // sono salvate, ora la si rilascia come dai pulsanti della pagina
    const rilascia = str(fd, 'rilascia');
    if (rilascia && !soloLogistica) {
      const passo = new FormData();
      passo.set('id', id);
      passo.set('visibilita', rilascia);
      const esito = await rilasciaEvento({}, passo);
      return esito.errore
        ? { errore: `Modifiche salvate, ma non rilasciata: ${esito.errore}` }
        : { ok: `Modifiche salvate. ${esito.ok ?? ''}`.trim() };
    }
    return { ok: 'Evento aggiornato.' };
  }

  // nasce sempre come bozza: a chi è rilasciata si decide dopo
  const creato = await prisma.event.create({
    data: {
      ...valori,
      status: 'CREATA',
      createdById: me.id,
      // l'attività nasce dentro la stagione in corso e ci resta
      stagioneId,
    },
  });
  if (quote) await salvaQuoteCasse(creato.id, quote);
  await salvaReferenti(creato.id, fd);
  await salvaOrganizzatore(creato.id, fd);
  aggiorna(creato.id);
  // dritti sull'attività appena creata, come per le riunioni: è lì che la si
  // rilascia, si aggiungono i partecipanti e si guarda se è venuta come doveva
  redirect(`/calendario/${creato.id}`);
}

/**
 * Chi tiene in mano l'attività.
 *
 * Arrivano dal modulo come elenco di id spuntati: si tengono solo quelli di
 * chi è davvero in rosa **e ha il ruolo atleta** — un referente che non c'è
 * più in squadra è un numero che squilla a vuoto, e uno che in campo non ci va
 * non sa rispondere alle domande per cui lo si chiama — e si riscrive la lista
 * da capo. Riscriverla invece di confrontarla riga per riga vuol dire che
 * togliere qualcuno funziona sempre, anche quando la spunta sparisce e non
 * arriva niente.
 *
 * Il controllo si rifà qui e non solo nel modulo: la spunta che arriva è una
 * stringa mandata da un browser, e il posto dove si decide chi è candidabile
 * non può essere la pagina che glielo chiede.
 */
/**
 * L'organizzatore scelto nella scheda Responsabili: una persona sola, o
 * nessuno. Lo sceglie solo chi gestisce il calendario (chi organizza non si
 * passa il ruolo da sé). Senza il campo nel modulo non si tocca.
 */
async function salvaOrganizzatore(eventId: string, fd: FormData) {
  if (!fd.has('organizzatoreScelta')) return;
  const scelto = str(fd, 'organizzatoreId');
  const valido = scelto
    ? await prisma.user.findFirst({
        where: { id: scelto, stato: { notIn: ['DISABILITATO', 'RIFIUTATO', 'REGISTRATO'] } },
        select: { id: true },
      })
    : null;
  await prisma.event.update({
    where: { id: eventId },
    data: { organizzatoreId: valido?.id ?? null },
  });
}

async function salvaReferenti(eventId: string, fd: FormData) {
  // Niente scelta nel modulo (per esempio la modifica ridotta del team leader
  // in un contesto che non la mostra): non si tocca quello che c'è.
  //
  // A dirlo è il campo nascosto e non le spunte: le caselle vuote non mandano
  // niente, quindi «ho tolto tutti» e «di referenti non si parlava» arrivano
  // identici. Senza questa distinzione togliere l'ultimo referente non
  // funzionava, e il nome tornava al suo posto da solo.
  if (!fd.has('referentiScelta') && !fd.has('referenti')) return;

  const scelti = fd
    .getAll('referenti')
    .map((v) => v.toString())
    .filter(Boolean);

  const validi = scelti.length
    ? (
        await prisma.user.findMany({
          where: {
            id: { in: scelti },
            stato: { in: STATI_SQUADRA },
            ...soloAtleti,
          },
          select: { id: true },
        })
      ).map((u) => u.id)
    : [];

  await prisma.$transaction([
    prisma.referenteEvento.deleteMany({ where: { eventId } }),
    ...(validi.length
      ? [prisma.referenteEvento.createMany({ data: validi.map((userId) => ({ eventId, userId })) })]
      : []),
  ]);
}



/**
 * Rilascio: qui la destinazione diventa obbligatoria, perché è il momento in
 * cui l'attività comincia a essere visibile a qualcuno.
 */
/**
 * La riga che si legge sullo schermo bloccato: quando, dove, e quanto costa.
 *
 * Tre informazioni e basta. Una notifica la legge chi ha il telefono in mano
 * in quel momento — al bar, sul tram, in mezzo ad altri — quindi niente nomi
 * di persone e niente conti: solo quello che serve a decidere se aprire.
 */
function descriviAttivita(e: {
  inizio: Date;
  luogo: string | null;
  field: { nome: string; citta: string | null } | null;
}): string {
  const quando = new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(e.inizio);

  const dove = e.field
    ? `${e.field.nome}${e.field.citta ? ` · ${e.field.citta}` : ''}`
    : (e.luogo ?? null);

  return dove ? `${quando} · ${dove}` : quando;
}

export async function rilasciaEvento(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.rilascia')) return { errore: 'Non puoi rilasciare le attività.' };

  const id = str(fd, 'id');
  const visibilita = enumOpt(fd, 'visibilita', VISIBILITA);
  if (!visibilita) return { errore: 'Scegli a chi rilasciare l’attività.' };

  const attuale = await prisma.event.findUnique({ where: { id }, include: { tipo: true } });
  if (!attuale) return { errore: 'Attività non trovata.' };
  if (attuale.status === 'INVITATA') {
    return { errore: 'È un invito di un’altra squadra: prima accettalo, poi si rilascia.' };
  }
  if (visibilita === 'TUTTI' && attuale.tipo?.soloInterno) {
    return {
      errore: `La tipologia "${attuale.tipo.nome}" è riservata alla squadra: non si può rilasciare a tutti.`,
    };
  }

  const evento = await prisma.event.update({
    where: { id },
    data: { status: 'RILASCIATA', visibilita },
    include: { field: { select: { nome: true, citta: true } } },
  });

  /*
   * L'avviso sul telefono parte **solo la prima volta**, cioè quando
   * l'attività esce dalla bozza. Cambiare i destinatari di una già rilasciata,
   * o riaprirla dopo, non è una novità per nessuno: suonare di nuovo
   * insegnerebbe soltanto a spegnere le notifiche.
   */
  if (attuale.status === 'CREATA') {
    const { avvisa, chiVedeAttivita } = await import('@/lib/push');
    void chiVedeAttivita(visibilita, me.id)
      .then((chi) =>
        avvisa(chi, {
          titolo: `Nuova attività: ${evento.titolo}`,
          testo: descriviAttivita(evento),
          url: `/calendario/${evento.id}`,
          // una sola riga per attività: se si ritocca e si riavvisa, l'avviso
          // vecchio viene sostituito invece di accumularsi
          tag: `evento-${evento.id}`,
        }),
      )
      .catch(() => {
        /* un avviso mancato non deve far fallire un rilascio riuscito */
      });
  }

  await diffondiEvento(id).catch(() => null);
  aggiorna(id);
  return {
    ok:
      visibilita === 'TUTTI'
        ? `"${evento.titolo}" è ora visibile a tutti, nuovi compresi.`
        : visibilita === 'INVITO'
          ? `"${evento.titolo}" è ora su invito: la vede solo chi aggiungi fra i partecipanti.`
          : `"${evento.titolo}" è ora visibile alla squadra.`,
  };
}

/** Cambio di stato dai pulsanti della scheda: bozza, conclusa, annullata. */
export async function cambiaStatoEvento(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');
  const status = enumOpt(fd, 'status', STATI);
  if (!status) return { errore: 'Stato non valido.' };

  const corrente = await prisma.event.findUnique({
    where: { id },
    select: { status: true, organizzatoreId: true },
  });
  // l'organizzatore, da sé, la può solo annullare: concludere, riaprire e
  // riportare in bozza restano a chi gestisce lo stato delle attività
  if (
    !puo(me, 'calendario.stato') &&
    !(status === 'ANNULLATA' && puoSu(me, 'calendario.stato', corrente?.organizzatoreId === me.id))
  ) {
    return { errore: 'Non puoi cambiare lo stato delle attività.' };
  }
  if (corrente?.status === 'INVITATA') {
    return { errore: 'È un invito di un’altra squadra: accettalo o rifiutalo dalla scheda.' };
  }

  if (status === 'RILASCIATA') {
    const evento = await prisma.event.findUnique({ where: { id } });
    if (!evento?.visibilita) {
      return { errore: 'Per rilasciare l’attività scegli prima a chi è destinata.' };
    }
  }

  // Annullare senza dire perché lascia nello storico una riga muta: fra sei
  // mesi «annullata» non distingue la pioggia dal campo occupato.
  const motivo = strOpt(fd, 'motivo');
  if (status === 'ANNULLATA' && !motivo) {
    return { errore: 'Scrivi perché l’attività viene annullata: resta scritto nello storico.' };
  }

  await prisma.event.update({
    where: { id },
    // riaprendola il motivo se ne va con lei: raccontava l'annullamento di
    // allora, e lasciarlo lì farebbe sembrare annullata un'attività viva
    data: { status, motivoAnnullamento: status === 'ANNULLATA' ? motivo : null },
  });
  // annullata: nella cassa non resta nessuno che la deve. Riaperta (o
  // comunque viva): le quote tornano in pari con le adesioni
  if (status === 'ANNULLATA') await chiudiQuoteAnnullata(id);
  else await allineaQuoteEvento(id);
  // un annullamento (o una riapertura) arriva anche alle squadre collegate
  await diffondiEvento(id).catch(() => null);

  aggiorna(id);
  const messaggi: Record<string, string> = {
    CREATA: 'Attività riportata in bozza: non è più visibile agli operatori.',
    RILASCIATA: 'Attività rilasciata.',
    CONCLUSA: 'Attività conclusa.',
    ANNULLATA: 'Attività annullata: resta visibile ma non accetta adesioni.',
  };
  return { ok: messaggi[status] };
}

/**
 * Blocca (o riapre) le iscrizioni: l'attività resta viva, ma da sé non ci si
 * segna più.
 *
 * È la chiusura delle iscrizioni portata ad adesso — la stessa che si scrive
 * nel modulo — così vale ovunque già valeva: il pulsante «ci sono», le card,
 * le notifiche. Chi schiera può ancora aggiungere a mano. Riaprendo la
 * scadenza si toglie: se ne serve una nuova, si rimette dal modulo.
 */
export async function bloccaIscrizioni(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.iscrizioni')) return { errore: 'Non puoi bloccare le iscrizioni.' };

  const id = str(fd, 'id');
  const blocca = str(fd, 'blocca') === '1';
  const evento = await prisma.event.findUnique({ where: { id }, select: { status: true } });
  if (!evento) return { errore: 'Attività non trovata.' };
  if (evento.status !== 'RILASCIATA') {
    return { errore: 'Le iscrizioni si bloccano solo su un’attività rilasciata.' };
  }

  await prisma.event.update({
    where: { id },
    data: { chiusuraIscrizioni: blocca ? new Date() : null },
  });
  aggiorna(id);
  return {
    ok: blocca
      ? 'Iscrizioni bloccate: l’attività resta attiva, ma non ci si può più segnare.'
      : 'Iscrizioni riaperte.',
  };
}

export async function eliminaEvento(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.elimina')) return { errore: 'Non puoi eliminare le attività.' };

  const id = str(fd, 'id');
  // le squadre collegate invitate la tolgono dal loro calendario
  const collegate = await prisma.squadraOspite.findMany({
    where: { eventId: id, collegamentoId: { not: null } },
    select: { collegamentoId: true },
  });
  await togliFileChat({ chat: { eventoId: id } });
  await prisma.event.delete({ where: { id } });
  for (const o of collegate) await ritiraEvento(o.collegamentoId!, id).catch(() => null);
  aggiorna();
  redirect('/calendario');
}

/** Adesione del singolo: presente, assente o forse. */
export async function rispondiEvento(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const eventId = str(fd, 'eventId');
  const status = enumVal(fd, 'status', RSVP, 'FORSE');

  const evento = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      tipo: true,
      _count: { select: { rsvps: { where: { status: 'PRESENTE', sospesa: false } } } },
    },
  });
  if (!evento) return { errore: 'Evento non trovato.' };

  if (evento.status === 'CREATA') return { errore: 'L’attività non è ancora stata rilasciata.' };

  // Chi è già fra i partecipanti risponde sempre: è stato aggiunto a mano — un
  // nuovo forzato, un invitato — e deve poter dire se viene o no. Gli altri
  // passano dalla regola di chi vede cosa.
  const giaDentro = await prisma.eventRsvp.findUnique({
    where: { eventId_userId: { eventId, userId: me.id } },
    select: { id: true },
  });
  if (!giaDentro) {
    if (evento.visibilita === 'INVITO') {
      return { errore: 'A questa attività si partecipa solo su invito.' };
    }
    if (evento.visibilita === 'TEAM' && !vedeAttivitaSquadra(me.stato)) {
      return { errore: 'Questa attività è riservata alla squadra.' };
    }
    /*
     * Chi è del club ma non è nel libro atleti non si segna da solo.
     *
     * Senza questo, il libro sarebbe una regola per chi schiera e non per chi
     * si schiera: il team leader non lo trova nell'elenco, ma lui apre
     * l'attività, preme «ci sono» ed è dentro lo stesso. Chi è già fra i
     * partecipanti resta fuori da questa regola — se qualcuno ce l'ha messo
     * apposta, deve poter dire se viene.
     */
    if (vedeAttivitaSquadra(me.stato) && !eAtleta(me)) {
      return {
        errore:
          'Non sei nel libro atleti: a questa non si segna chi in campo non ci va. Se è un errore, fattelo dire dall’admin.',
      };
    }
  }
  if (evento.status === 'ANNULLATA') return { errore: 'L’attività è stata annullata.' };
  // A cavallo di due anni: con l'iscrizione dell'anno prima ci si segna finché
  // quell'anno non si chiude. Poi no, nemmeno chi era già fra i partecipanti
  const { copertura, anno } = await coperturaDi(me, evento);
  if (copertura === 'nessuna') return { errore: motivoNonCoperto(anno) };
  // Chiuse le adesioni non ci si segna più, ma «non ci sono» si dice sempre:
  // chi ha un contrattempo deve poterlo far sapere, e tenerlo fra i presenti
  // perché il pulsante è sparito vuol dire contarlo in campo quando non c'è.
  if (
    evento.chiusuraIscrizioni &&
    evento.chiusuraIscrizioni < new Date() &&
    str(fd, 'status') !== 'ASSENTE'
  ) {
    return { errore: 'Le adesioni per questo evento sono chiuse: puoi solo dire che non ci sei.' };
  }

  // senza certificato medico valido non si scende in campo: vale per chi è in
  // squadra, sulle tipologie che lo richiedono. I nuovi che vengono alle open
  // non hanno l'obbligo, e a una riunione non lo chiede nessuno
  const togli = str(fd, 'status') === 'NESSUNA';
  // Ci si segna col certificato valido oggi. Se scade prima della fine
  // dell'attività lo si dice subito: il giorno dell'attività, senza rinnovo,
  // non si partecipa (l'appello non lo lascia spuntare).
  let avvisoCertificato = '';
  if (
    !togli &&
    status !== 'ASSENTE' &&
    vedeAttivitaSquadra(me.stato) &&
    serveCertificato(evento.tipo)
  ) {
    const certificati = await prisma.medicalCertificate.findMany({
      where: { userId: me.id },
      select: { status: true, scadeIl: true, tipo: true },
    });
    const serveAgonistico = evento.tipo?.certAgonistico ?? false;
    // Senza il certificato che serve, dove la tipologia lo ammette, si
    // partecipa con la polizza di ripiego: si paga con la quota e ci si
    // assicura come chi viene da fuori (vedi inRipiego)
    const ripiego = await costoRipiego();
    if (inRipiego(evento.tipo, me.stato, certificati, evento, ripiego)) {
      avvisoCertificato = ` Il tuo certificato medico non copre questa attività: partecipi con la polizza giornaliera${
        ripiego ? ` (${fmtEuro(ripiego)})` : ''
      }, che si aggiunge alla quota. Ti assicuriamo quando l’hai pagata o hai segnalato il pagamento. Se rinnovi il certificato prima, la polizza si toglie da sola.`;
    } else if (!idoneoPer(certificati, serveAgonistico)) {
      return { errore: `Non puoi segnarti. ${MOTIVO_NON_IDONEO(serveAgonistico)}` };
    } else if (!idoneoAl(certificati, serveAgonistico, finoA(evento))) {
      const scade = scadeCertificatoValido(certificati, serveAgonistico);
      avvisoCertificato = ` Attenzione: il tuo certificato medico scade${
        scade ? ` il ${scade.toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' })}` : ''
      }, prima dell’attività. Rinnovalo in tempo: senza, quel giorno non puoi partecipare.`;
    }
  }

  const esistente = await prisma.eventRsvp.findUnique({
    where: { eventId_userId: { eventId, userId: me.id } },
  });

  /*
   * Togliere la risposta: il pulsante già acceso, toccato di nuovo.
   *
   * Non è «non ci sono»: chi toglie torna a non aver risposto, come prima di
   * aprire l'attività. Serve a chi si è segnato per sbaglio, o su quella
   * sbagliata, e non vuole restare fra gli assenti come se avesse rinunciato.
   * Fatto l'appello invece no: lì la riga è una presenza registrata.
   */
  if (togli) {
    if (!esistente) return { ok: 'Nessuna risposta da togliere.' };
    if (esistente.presente !== null) {
      return { errore: 'L’appello è già stato fatto: la tua presenza è registrata.' };
    }
    await prisma.eventRsvp.delete({ where: { id: esistente.id } });
    await allineaQuota(evento.id, me.id);
    aggiorna(eventId);
    revalidatePath('/pagamenti');
    revalidatePath('/admin/pagamenti');
    return { ok: 'Risposta tolta: per questa attività non hai risposto.' };
  }

  // I posti non chiudono la porta a nessuno: la disponibilità la dà chiunque,
  // e se i disponibili superano i posti gli altri diventano riserve. Il tetto
  // vale al momento di schierare, che è quando qualcuno decide davvero — non
  // al momento di alzare la mano, che è solo dire "ci sarei".

  const note = strOpt(fd, 'note');

  /*
   * Il kit a noleggio: solo i nuovi, solo dove l'attività lo offre. La
   * casella c'è solo nel riquadro grande — dalla card si risponde senza, e
   * lì la richiesta resta com'era. Chi dice «non ci sono» la ritira; chi ce
   * l'ha confermato e toglie la spunta libera il kit.
   */
  const puoNoleggiare = evento.kitNoleggio !== null && !vedeAttivitaSquadra(me.stato);
  let noleggio: { noleggio: 'RICHIESTO' | null; noleggioImporto?: null; noleggioCassaId?: null } | null =
    null;
  if (status === 'ASSENTE') {
    if (esistente?.noleggio) noleggio = { noleggio: null, noleggioImporto: null, noleggioCassaId: null };
  } else if (puoNoleggiare && str(fd, 'noleggioCampo') === '1') {
    const vuole = str(fd, 'noleggio') === '1';
    if (vuole && !esistente?.noleggio) noleggio = { noleggio: 'RICHIESTO' };
    if (!vuole && esistente?.noleggio)
      noleggio = { noleggio: null, noleggioImporto: null, noleggioCassaId: null };
  }

  await prisma.eventRsvp.upsert({
    where: { eventId_userId: { eventId, userId: me.id } },
    create: { eventId, userId: me.id, status, note, ...(noleggio ?? {}) },
    update: { status, note, sospesa: false, respondedAt: new Date(), ...(noleggio ?? {}) },
  });

  const quota = await allineaQuota(evento.id, me.id);

  aggiorna(eventId);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');

  if (status === 'ASSENTE') return { ok: 'Risposta registrata.' };
  if (noleggio?.noleggio === 'RICHIESTO') {
    avvisoCertificato += ' Il kit a noleggio è richiesto: lo conferma chi organizza, e solo allora si aggiunge alla quota.';
  }

  // se i disponibili hanno superato i posti conviene dirlo subito, invece di
  // farlo scoprire il giorno dell'attività guardando la formazione
  const oltre =
    status === 'PRESENTE' &&
    !!evento.maxPartecipanti &&
    evento._count.rsvps + (esistente?.status === 'PRESENTE' ? 0 : 1) > evento.maxPartecipanti;
  if (copertura === 'provvisoria') {
    avvisoCertificato += ` Ricorda: per partecipare devi completare l’iscrizione ${anno}.`;
  }
  const avviso =
    (oltre
      ? ` I posti sono ${evento.maxPartecipanti}: i disponibili sono già di più, chi resta fuori va in riserva.`
      : '') + avvisoCertificato;

  if (evento.tipo?.riserve) {
    return {
      ok: quota
        ? `Disponibilità registrata. Vale a quota saldata (${quota} €): sarà poi il TL a comporre la formazione.${avviso}`
        : `Disponibilità registrata: sarà il TL a comporre la formazione.${avviso}`,
    };
  }
  return {
    ok: quota
      ? `Adesione registrata. Il posto è confermato al saldo della quota di ${quota} €.${avviso}`
      : `Adesione registrata.${avviso}`,
  };
}

/**
 * Chi deve la quota di un'attività.
 *
 * Dove c'è la formazione la deve **chi scende in campo**: una riserva al club
 * non deve niente, perché non gioca. Dove la formazione non c'è, la deve chi si
 * è segnato presente — e lì essere presenti *è* partecipare.
 */
const deveLaQuota = (
  rsvp: { status: string; assegnazione: string; esenteQuota: boolean; sospesa: boolean } | null,
  conFormazione: boolean,
) => {
  if (!rsvp || rsvp.status !== 'PRESENTE') return false;
  // nascosta finché non completa l'iscrizione: non viene, e non deve niente
  if (rsvp.sospesa) return false;
  // subentrato al posto di chi aveva già pagato: il club la somma ce l'ha
  if (rsvp.esenteQuota) return false;
  // la sala controllo non paga: la quota paga il campo, e lì non ci va
  if (rsvp.assegnazione === 'TOC') return false;
  if (!conFormazione) return true;
  // convocato o titolare: in entrambi i casi il posto è suo e la quota è dovuta
  return occupaPosto(rsvp);
};

/**
 * Rimette la quota di una persona in pari con la realtà.
 *
 * Legge lo stato dal database invece di farselo passare, ed è la ragione per
 * cui funziona: la stessa chiamata serve quando uno risponde, quando il TL lo
 * schiera o lo toglie dalla formazione, quando viene aggiunto a mano e quando
 * cambia il costo dell'attività. Prima la quota nasceva solo al momento della
 * risposta, e bastava che il costo arrivasse dopo perché non nascesse mai.
 */
async function allineaQuota(eventId: string, userId: string): Promise<number | null> {
  const evento = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      tipo: {
        select: {
          riserve: true,
          tipoQuota: true,
          certMedico: true,
          certAgonistico: true,
          ripiegoPolizza: true,
        },
      },
      quoteCasse: { include: { cassa: { select: { attiva: true } } } },
    },
  });
  if (!evento) return null;

  const [rsvp, chi, esistenti, ripiego] = await Promise.all([
    prisma.eventRsvp.findUnique({ where: { eventId_userId: { eventId, userId } } }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        stato: true,
        certificates: { select: { status: true, scadeIl: true, tipo: true } },
      },
    }),
    // i rimborsi sono movimenti a sé e non si toccano
    prisma.payment.findMany({ where: { eventId, userId, tipo: { not: 'RIMBORSO' } } }),
    ripiegoImpostato(),
  ]);

  // un'attività annullata non la deve nessuno (vedi chiudiQuoteAnnullata)
  const dovuta = evento.status !== 'ANNULLATA' && deveLaQuota(rsvp, conFormazione(evento));

  // Una quota per cassa: quella del club, e una per ogni altra cassa che
  // l'attività prevede — il campo al club, l'istruttore a Mario. Le deve la
  // stessa persona, con la stessa regola; ognuna è un pagamento a sé, nella
  // sua cassa, e la conferma chi la gestisce.
  const club = quotaPer(evento, chi?.stato);
  const voci = [
    {
      cassaId: null as string | null,
      importo: club.importo,
      // una quota sola, anche quando è fatta di più voci: si paga in una volta
      // e il dettaglio racconta di cosa è composta
      note: club.dettaglio,
      descrizione: evento.titolo,
      apribile: true,
      // la quota cresce dopo il pagamento: il kit a noleggio confermato, la
      // polizza di ripiego (più sotto)
      cresce: false,
    },
    ...evento.quoteCasse.map((q) => ({
      cassaId: q.cassaId as string | null,
      importo: quotaPer({ costo: q.importo, costoEsterni: q.importoEsterni }, chi?.stato).importo,
      note: null,
      descrizione: `${evento.titolo} · ${q.descrizione}`,
      // una cassa spenta non riceve quote nuove: quelle che ci sono restano
      apribile: q.cassa.attiva,
      cresce: false,
    })),
  ];

  // Il kit a noleggio confermato: il suo prezzo, fissato alla conferma, si
  // somma alla quota della cassa in cui entra — di solito quella del club.
  if (rsvp?.noleggio === 'CONFERMATO' && rsvp.noleggioImporto) {
    const prezzo = Number(rsvp.noleggioImporto);
    const kit = `kit a noleggio ${fmtEuro(prezzo)}`;
    const cassaKit = rsvp.noleggioCassaId ?? null;
    const voce = voci.find((v) => v.cassaId === cassaKit);
    if (voce) {
      voce.importo += prezzo;
      voce.note = voce.note ? `${voce.note} · ${kit}` : `Giocata + ${kit}`;
      voce.cresce = true;
    } else {
      voci.push({
        cassaId: cassaKit,
        importo: prezzo,
        note: null,
        descrizione: `${evento.titolo} · Kit a noleggio`,
        apribile: true,
        cresce: true,
      });
    }
  }

  // Senza il certificato che l'attività chiede, dove la tipologia ammette il
  // ripiego: la polizza giornaliera si somma alla quota della sua cassa — quella
  // della voce del tariffario scelta, o quella impostata a mano. Rinnovato il
  // certificato, sparisce da sola alla prossima rilettura (finché la quota non
  // è pagata).
  if (
    ripiego &&
    ripiego.importo > 0 &&
    chi &&
    inRipiego(evento.tipo, chi.stato, chi.certificates, evento, ripiego.importo)
  ) {
    const prezzo = ripiego.perGiorno
      ? ripiego.importo * giorniDi(evento.inizio, evento.fine).length
      : ripiego.importo;
    const polizza = `${ripiego.nome ?? 'polizza giornaliera'} (senza certificato) ${fmtEuro(prezzo)}`;
    const voce = voci.find((v) => v.cassaId === ripiego.cassaId);
    if (voce) {
      voce.importo += prezzo;
      voce.note = voce.note ? `${voce.note} · ${polizza}` : polizza;
      voce.cresce = true;
    } else {
      voci.push({
        cassaId: ripiego.cassaId,
        importo: prezzo,
        note: polizza,
        descrizione: `${evento.titolo} · Polizza giornaliera`,
        apribile: true,
        cresce: true,
      });
    }
  }

  let totale = 0;
  for (const v of voci) {
    let esistente = esistenti.find((p) => p.cassaId === v.cassaId) ?? null;

    // Pagata tutta col credito: per il gestionale è come non pagata. Se non
    // è più dovuta, o il costo è cambiato, il credito torna indietro e la
    // quota si ricalcola come una da pagare.
    if (esistente && Number(esistente.pagato) > 0 && esistente.status !== 'NON_GESTITO') {
      const dalCredito = await parteDaCredito(esistente.id);
      const cambia = !(dovuta && v.importo > 0) || Number(esistente.importo) !== v.importo;
      if (cambia && dalCredito > 0 && dalCredito + 0.001 >= Number(esistente.pagato)) {
        const tornato = await riprendiCredito(esistente.id);
        // a dirglielo solo se non è stato lui (ha appena detto «non ci sono»)
        const chi = await getCurrentUser().catch(() => null);
        await avvisaCreditoArrivato({
          userId,
          importo: tornato,
          cassaId: esistente.cassaId,
          perche: `La quota di «${evento.titolo}» ${
            dovuta && v.importo > 0 ? 'è cambiata' : 'non è più dovuta'
          } e quello che avevi pagato col credito ti torna`,
          chiId: chi?.id ?? null,
        });
        esistente = { ...esistente, pagato: new Prisma.Decimal(0), status: 'DA_PAGARE' };
      }
    }

    if (dovuta && v.importo > 0) {
      // Annullata quando non serviva più — non ci andava, e i soldi li ha
      // tenuti come credito — e ora ci torna: la quota si riapre da pagare,
      // con l'importo di adesso. Senza, restava annullata: nei pagamenti non
      // c'era niente da saldare (né da pagare col credito appena avuto), il
      // posto non si confermava mai e l'assicurazione la proponeva come se
      // avesse pagato.
      if (esistente && esistente.status === 'ANNULLATO' && Number(esistente.pagato) === 0) {
        const nota = `Riaperta il ${new Date().toLocaleDateString('it-IT')}: di nuovo presente`;
        await prisma.payment.update({
          where: { id: esistente.id },
          data: {
            status: 'DA_PAGARE',
            importo: v.importo,
            descrizione: v.descrizione,
            // la storia resta: «trasformata in credito», poi «riaperta»
            note: [v.note, esistente.note, nota].filter(Boolean).join(' · '),
            pagatoIl: null,
            dichiaratoIl: null,
            metodoId: null,
            scadenza: evento.inizio,
          },
        });
        totale += v.importo;
        continue;
      }
      if (!esistente) {
        if (!v.apribile) continue;
        await prisma.payment.create({
          data: {
            userId,
            tipo: (evento.tipo?.tipoQuota ?? 'EVENTO') as 'EVENTO',
            descrizione: v.descrizione,
            note: v.note,
            importo: v.importo,
            status: 'DA_PAGARE',
            scadenza: evento.inizio,
            eventId: evento.id,
            cassaId: v.cassaId,
          },
        });
      } else if (
        Number(esistente.pagato) === 0 &&
        Number(esistente.importo) !== v.importo &&
        // una quota gestita fuori è chiusa: il suo importo non si ricalcola
        esistente.status !== 'NON_GESTITO'
      ) {
        // il costo è cambiato dopo: finché non è entrato un euro la quota si
        // adegua, altrimenti resterebbe ferma a una cifra che non esiste più
        await prisma.payment.update({
          where: { id: esistente.id },
          data: { importo: v.importo, note: v.note, descrizione: v.descrizione },
        });
      } else if (
        v.cresce &&
        esistente.status !== 'NON_GESTITO' &&
        Number(esistente.pagato) > 0 &&
        v.importo > Number(esistente.importo)
      ) {
        // il kit confermato, o la polizza di ripiego, dopo che la giocata era
        // già pagata (o in parte): la quota cresce e resta da saldare la
        // differenza
        await prisma.payment.update({
          where: { id: esistente.id },
          data: {
            importo: v.importo,
            note: v.note,
            status: 'PARZIALE',
            pagatoIl: null,
          },
        });
      }
      totale += v.importo;
      continue;
    }

    // non la deve: la quota sparisce, ma solo se non è stato incassato nulla
    if (esistente && Number(esistente.pagato) === 0) {
      await prisma.payment.delete({ where: { id: esistente.id } });
    }
  }

  // La quota fatta solo della polizza di ripiego, in una cassa che l'attività
  // non prevede: se il ripiego non serve più (certificato rinnovato, ripiego
  // spento, cassa cambiata) e non è entrato niente, se ne va.
  for (const p of esistenti) {
    if (
      p.descrizione === `${evento.titolo} · Polizza giornaliera` &&
      !voci.some((v) => v.cassaId === p.cassaId) &&
      Number(p.pagato) === 0 &&
      p.status !== 'NON_GESTITO'
    ) {
      await prisma.payment.delete({ where: { id: p.id } });
    }
  }

  // I pagamenti di una cassa che l'attività non prevede non si toccano qui:
  // può averli registrati a mano la segreteria. Quando una quota viene tolta
  // dall'attività li ripulisce chi la toglie.
  return totale > 0 ? totale : null;
}

/**
 * Rilegge le quote delle attività in programma di una persona.
 *
 * Serve quando cambia il suo certificato: approvato il nuovo, la polizza di
 * ripiego esce dalle quote non ancora pagate; tolto quello valido, ci entra.
 * Lo chiama chi tocca i certificati — la persona stessa o chi li amministra.
 */
export async function riallineaQuoteDi(userId: string): Promise<void> {
  const me = await requireUser();
  if (me.id !== userId && !puo(me, 'nuovi.iscrizioni')) return;
  const rsvps = await prisma.eventRsvp.findMany({
    where: {
      userId,
      status: { in: ['PRESENTE', 'FORSE'] },
      event: {
        status: 'RILASCIATA',
        OR: [{ inizio: { gte: new Date() } }, { fine: { gte: new Date() } }],
      },
    },
    select: { eventId: true },
  });
  for (const r of rsvps) await allineaQuota(r.eventId, userId);
  if (rsvps.length > 0) {
    revalidatePath('/pagamenti');
    revalidatePath('/admin/pagamenti');
    revalidatePath('/admin/polizze');
  }
}

/**
 * Rilegge le quote delle attività in programma di alcune tipologie (tutte, se
 * non se ne dice nessuna): serve quando cambia la polizza di ripiego — il suo
 * costo, o l'interruttore su una tipologia.
 */
export async function riallineaQuoteTipologie(tipoIds?: string[]): Promise<void> {
  const me = await requireUser();
  if (!puo(me, 'squadra.tipologie')) return;
  const eventi = await prisma.event.findMany({
    where: {
      status: 'RILASCIATA',
      OR: [{ inizio: { gte: new Date() } }, { fine: { gte: new Date() } }],
      ...(tipoIds ? { tipoId: { in: tipoIds } } : { tipo: { ripiegoPolizza: true } }),
    },
    select: { id: true },
  });
  for (const e of eventi) await allineaQuoteEvento(e.id);
  if (eventi.length > 0) {
    revalidatePath('/pagamenti');
    revalidatePath('/admin/pagamenti');
    revalidatePath('/admin/polizze');
  }
}

/**
 * Nasconde le disponibilità di chi non è più coperto da un'iscrizione, e fa
 * riapparire quelle di chi l'ha completata (vedi lib/copertura). Le quote non
 * pagate seguono: spariscono e rinascono.
 *
 * Si chiama quando cambia qualcosa — un anno che si apre o si chiude,
 * un'iscrizione completata — e a ogni giro dei lavori, per quello che può
 * essere sfuggito. Non ha un permesso da controllare: non riceve niente, e
 * chiunque la chiami rimette solo i dati in pari con le regole.
 */
export async function rivediDisponibilita(): Promise<{ nascoste: number; tornate: number }> {
  const righe = await disponibilitaDaRivedere();
  for (const r of righe) {
    await prisma.eventRsvp.update({ where: { id: r.id }, data: { sospesa: r.sospesa } });
    await allineaQuota(r.eventId, r.userId);
  }
  // le squadre collegate leggono quanti ne portiamo
  for (const id of new Set(righe.map((r) => r.eventId))) await segnalaNumeri(id).catch(() => null);
  const nascoste = righe.filter((r) => r.sospesa).length;
  return { nascoste, tornate: righe.length - nascoste };
}

/** Ricalcola le quote di tutti: serve quando cambia il costo dell'attività. */
async function allineaQuoteEvento(eventId: string) {
  const rsvps = await prisma.eventRsvp.findMany({
    where: { eventId },
    select: { userId: true },
  });
  for (const r of rsvps) await allineaQuota(eventId, r.userId);
}

/** Schieramento: il TL decide chi è titolare e chi riserva. */
export async function schiera(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.schiera')) {
    return { errore: 'Non puoi comporre la squadra.' };
  }

  const rsvpId = str(fd, 'rsvpId');
  const assegnazione = enumVal(fd, 'assegnazione', ASSEGNAZIONI, 'NON_ASSEGNATO');

  const attuale = await prisma.eventRsvp.findUnique({
    where: { id: rsvpId },
    include: { event: { select: { maxPartecipanti: true } } },
  });
  if (!attuale || attuale.sospesa) return { errore: 'Adesione non trovata.' };

  // Qui sì che il tetto conta: i posti sono quelli, e nemmeno un TL ne fa
  // entrare uno in più. Chi avanza resta riserva — che è il motivo per cui
  // alzare la mano non è mai stato vietato a nessuno. I convocati occupano un
  // posto quanto i titolari: stanno solo aspettando di pagarlo.
  // il TOC non toglie un posto a nessuno: sta in sala controllo
  const entra = occupaPosto({ assegnazione });
  const gia = occupaPosto(attuale);
  const max = attuale.event.maxPartecipanti;

  if (entra && max && !gia) {
    const occupati = await prisma.eventRsvp.count({
      where: {
        eventId: attuale.eventId,
        assegnazione: { in: ['TITOLARE', 'CONVOCATO'] },
        sospesa: false,
      },
    });
    if (occupati >= max) {
      return {
        errore: `I posti sono ${max} e sono già assegnati: togli qualcuno, o lascialo in riserva.`,
      };
    }
  }

  await prisma.eventRsvp.update({ where: { id: rsvpId }, data: { assegnazione } });

  // Schierare è il momento in cui la quota nasce, toglierlo dalla formazione
  // quello in cui sparisce: una riserva al club non deve niente.
  const quota = await allineaQuota(attuale.eventId, attuale.userId);

  // **Il posto si tiene pagando.** Se la quota è dovuta e non è ancora saldata,
  // chi il TL ha scelto resta convocato: il posto è suo, ma la formazione non
  // è chiusa finché i soldi non entrano. Su un'attività gratuita, o per chi ha
  // già pagato, si è titolari subito e questo passaggio non si vede nemmeno.
  let finale: string = assegnazione;
  // Con più quote — il club e il corso di Mario — titolare si diventa quando
  // sono chiuse tutte.
  if (assegnazione === 'TITOLARE' && quota !== null) {
    if (!(await quoteTutteSaldate(attuale.eventId, attuale.userId))) {
      await prisma.eventRsvp.update({
        where: { id: rsvpId },
        data: { assegnazione: 'CONVOCATO' },
      });
      finale = 'CONVOCATO';
    }
  }

  aggiorna(attuale.eventId);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');

  if (finale === 'CONVOCATO') {
    return {
      ok: `Convocato: il posto è suo, e diventa titolare quando risulta saldato tutto (${quota} €).`,
    };
  }
  return { ok: quota !== null ? `Schierato titolare (quota ${quota} € già saldata).` : 'Schieramento aggiornato.' };
}

/**
 * Scambia un titolare con una riserva.
 *
 * Serve quando uno si fa male il giorno prima: la riserva subentra, e il TL
 * non deve smontare la formazione a mano.
 *
 * Il pezzo che conta sono i soldi. **Se chi esce aveva già pagato, chi entra
 * non paga**: la somma per quel posto il club l'ha incassata, e chiederla di
 * nuovo vorrebbe dire incassarla due volte per la stessa presenza. Il
 * pagamento di chi esce resta dov'è — se e come rimborsarlo è una decisione
 * di persone, non una regola da scrivere qui. Se invece non aveva pagato, la
 * sua quota sparisce e chi entra la trova addebitata come chiunque altro.
 */
export async function scambiaTitolare(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.schiera')) {
    return { errore: 'Non puoi comporre la squadra.' };
  }

  const [esce, entra] = await Promise.all([
    prisma.eventRsvp.findUnique({ where: { id: str(fd, 'rsvpId') } }),
    prisma.eventRsvp.findUnique({ where: { id: str(fd, 'conRsvpId') } }),
  ]);
  if (!esce || !entra || entra.sospesa) return { errore: 'Adesione non trovata.' };
  if (esce.eventId !== entra.eventId) return { errore: 'Sono di due attività diverse.' };

  // Il posto è pagato se chi esce ha chiuso **tutte** le sue quote — il club e
  // le altre casse; gestita fuori vale come pagata. Chi non ne aveva nessuna
  // non ha pagato niente: lì non c'è un posto saldato da passare.
  const uscente = await prisma.payment.count({
    where: { eventId: esce.eventId, userId: esce.userId, tipo: { not: 'RIMBORSO' } },
  });
  const postoGiaPagato = uscente > 0 && (await quoteTutteSaldate(esce.eventId, esce.userId));

  await prisma.$transaction([
    prisma.eventRsvp.update({
      where: { id: esce.id },
      // chi esce torna riserva e non è più esente: se un domani rientra,
      // rientra alle condizioni di allora
      data: { assegnazione: 'RISERVA', esenteQuota: false },
    }),
    prisma.eventRsvp.update({
      where: { id: entra.id },
      data: { assegnazione: 'TITOLARE', esenteQuota: postoGiaPagato },
    }),
  ]);

  // le quote si rimettono in pari da sole: a chi esce sparisce se non aveva
  // pagato, a chi entra nasce solo se il posto non era già stato saldato
  await allineaQuota(esce.eventId, esce.userId);
  const quotaEntrante = await allineaQuota(entra.eventId, entra.userId);

  // e vale anche per chi subentra: se la quota gliela ritrova addebitata, il
  // posto se lo tiene pagando come tutti gli altri
  if (quotaEntrante !== null && !postoGiaPagato) {
    await prisma.eventRsvp.update({
      where: { id: entra.id },
      data: { assegnazione: 'CONVOCATO' },
    });
  }

  aggiorna(esce.eventId);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');

  if (postoGiaPagato) {
    return {
      ok: 'Scambio fatto: subentra senza pagare, il posto era già stato saldato.',
    };
  }
  return {
    ok:
      quotaEntrante !== null
        ? `Scambio fatto: chi entra è convocato e diventa titolare al saldo della quota di ${quotaEntrante} €.`
        : 'Scambio fatto.',
  };
}

/**
 * Una persona ha pagato, non può più venire, e cede la quota a un'altra.
 *
 * Il caso semplice è uno della squadra che la passa a un altro della squadra:
 * stesso prezzo, posto pagato. Ma può cederla a uno da fuori, che paga di più
 * perché ha la polizza: Pippo ha pagato 40, Pluto ne deve 50. Si accordano
 * fra loro, e qui il conto lo fa il gestionale:
 *
 * - quello che Pippo ha pagato, cassa per cassa, diventa **credito di Pluto**
 *   in quella cassa (passando da Pippo: il registro racconta da dove viene);
 * - Pippo esce dall'attività, Pluto entra e trova la sua quota, al suo prezzo;
 * - il credito appena ricevuto la paga fin dove arriva: a Pluto restano i 10 €
 *   della polizza. Se invece la sua quota costa meno, quello che avanza gli
 *   resta come credito per la prossima.
 *
 * La fa chi tiene la cassa delle quote pagate: l'accordo fra i due è a voce,
 * e qualcuno che risponde dei soldi deve averlo visto.
 */
export async function cediQuota(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const eventId = str(fd, 'eventId');
  const daId = str(fd, 'daUserId');
  const aId = str(fd, 'aUserId');
  if (!daId) return { errore: 'Scegli chi cede la quota.' };
  if (!aId) return { errore: 'Scegli chi la riceve.' };
  if (daId === aId) return { errore: 'Chi cede e chi riceve sono la stessa persona.' };

  const [evento, da, a, rsvpDa, rsvpA] = await Promise.all([
    prisma.event.findUnique({ where: { id: eventId }, include: { tipo: true, quoteCasse: true } }),
    prisma.user.findUnique({
      where: { id: daId },
      select: { nome: true, cognome: true, callsign: true },
    }),
    prisma.user.findUnique({
      where: { id: aId },
      select: {
        nome: true,
        cognome: true,
        callsign: true,
        stato: true,
        ruoli: RUOLI_PER_PERMESSI,
        certificates: { select: { status: true, scadeIl: true, tipo: true } },
      },
    }),
    prisma.eventRsvp.findUnique({ where: { eventId_userId: { eventId, userId: daId } } }),
    prisma.eventRsvp.findUnique({ where: { eventId_userId: { eventId, userId: aId } } }),
  ]);
  if (!evento) return { errore: 'Attività non trovata.' };
  if (evento.status === 'ANNULLATA' || evento.status === 'CONCLUSA') {
    return { errore: 'L’attività è chiusa: la quota non si cede più.' };
  }
  if (!da || !a || a.stato === 'DISABILITATO' || a.stato === 'RIFIUTATO') {
    return { errore: 'Persona non trovata.' };
  }

  // quello che ha pagato davvero: una quota gestita fuori non è passata dal
  // gestionale, e non ha soldi da spostare
  const pagate = await prisma.payment.findMany({
    where: {
      eventId,
      userId: daId,
      tipo: { not: 'RIMBORSO' },
      status: { in: ['PAGATO', 'PARZIALE'] },
      pagato: { gt: 0 },
    },
  });
  if (pagate.length === 0) {
    return {
      errore: `${da.nome} non ha pagato niente per questa attività: non c’è una quota da cedere.`,
    };
  }
  for (const q of pagate) {
    if (!(await puoGestireCassa(me, q.cassaId))) {
      return { errore: 'La quota la cede chi tiene la cassa in cui è stata pagata.' };
    }
  }

  // chi entra deve poterci andare, con le regole di chi viene aggiunto a mano
  if (!rsvpA || rsvpA.status !== 'PRESENTE') {
    if (vedeAttivitaSquadra(a.stato) && !eAtleta(a)) {
      return { errore: `${a.nome} non è un atleta: in campo non ci va.` };
    }
    const c = await coperturaDi({ id: aId, stato: a.stato }, evento);
    if (c.copertura === 'nessuna') {
      return { errore: `${a.nome} deve prima completare l’iscrizione ${c.anno}.` };
    }
    const ripiego = await costoRipiego();
    if (
      serveCertificato(evento.tipo) &&
      vedeAttivitaSquadra(a.stato) &&
      !inRipiego(evento.tipo, a.stato, a.certificates, evento, ripiego) &&
      !idoneoPer(a.certificates, evento.tipo?.certAgonistico ?? false)
    ) {
      return { errore: `${a.nome} non ha un certificato medico valido per questa attività.` };
    }
    // da fuori, su un'attività senza un prezzo per gli esterni: quanto paga
    // lo decide l'admin, non uno scambio
    if (
      !vedeAttivitaSquadra(a.stato) &&
      evento.costoEsterni === null &&
      !(Number(evento.costo ?? 0) > 0) &&
      !evento.quoteCasse.some((q) => Number(q.importo) > 0 || q.importoEsterni !== null)
    ) {
      return {
        errore:
          'L’attività non ha un prezzo per chi viene da fuori: lo decide l’admin, poi si cede la quota.',
      };
    }
  }

  const chi = `${me.nome} ${me.cognome}`;
  const titolo = `Quota di «${evento.titolo}» ceduta da ${nomeCompleto(da)} a ${nomeCompleto(a)}`;

  // Pippo esce. Prima l'adesione, poi la quota in credito: così allineandola
  // non torna dovuta.
  if (rsvpDa) {
    await prisma.eventRsvp.update({
      where: { id: rsvpDa.id },
      data: {
        status: 'ASSENTE',
        assegnazione: 'NON_ASSEGNATO',
        presente: null,
        esenteQuota: false,
      },
    });
  }
  const ceduto = new Map<string | null, number>();
  for (const q of pagate) {
    const valore = await quotaInCredito(q.id, `ceduta a ${a.nome} ${a.cognome}, ${chi}`);
    if (valore <= 0) continue;
    const passato = await passaCredito({
      da: daId,
      a: aId,
      cassaId: q.cassaId,
      importo: valore,
      descrizione: titolo,
      registratoDaId: me.id,
    });
    if (passato > 0) ceduto.set(q.cassaId, (ceduto.get(q.cassaId) ?? 0) + passato);
  }
  await allineaQuota(eventId, daId);

  // Pluto entra al posto di Pippo: dove c'era una formazione è convocato, e
  // titolare quando la sua quota è chiusa (pagaConCredito lo promuove)
  const posto =
    rsvpDa && (rsvpDa.assegnazione === 'TITOLARE' || rsvpDa.assegnazione === 'CONVOCATO')
      ? 'CONVOCATO'
      : rsvpDa && rsvpDa.assegnazione !== 'NON_ASSEGNATO'
        ? rsvpDa.assegnazione
        : null;
  await prisma.eventRsvp.upsert({
    where: { eventId_userId: { eventId, userId: aId } },
    create: {
      eventId,
      userId: aId,
      status: 'PRESENTE',
      note: NOTA_AGGIUNTO_STAFF,
      ...(posto ? { assegnazione: posto } : {}),
    },
    update: {
      status: 'PRESENTE',
      ...(posto && (!rsvpA || rsvpA.assegnazione === 'NON_ASSEGNATO')
        ? { assegnazione: posto }
        : {}),
    },
  });
  await allineaQuota(eventId, aId);

  // il credito appena ricevuto paga la sua quota, cassa per cassa, e solo
  // quello: un credito che aveva già da prima non si tocca senza chiederglielo
  let usato = 0;
  const quoteA = await prisma.payment.findMany({
    where: {
      eventId,
      userId: aId,
      tipo: { not: 'RIMBORSO' },
      status: { in: ['DA_PAGARE', 'PARZIALE'] },
    },
  });
  for (const q of quoteA) {
    const disponibile = ceduto.get(q.cassaId) ?? 0;
    if (disponibile <= 0) continue;
    const fatto = await pagaConCredito(q.id, disponibile);
    ceduto.set(q.cassaId, disponibile - fatto);
    usato += fatto;
  }
  const totale = pagate.reduce((t, q) => t + Number(q.pagato), 0);
  const avanza = [...ceduto.values()].reduce((t, v) => t + v, 0);
  const dopo = await prisma.payment.findMany({
    where: {
      eventId,
      userId: aId,
      tipo: { not: 'RIMBORSO' },
      status: { in: ['DA_PAGARE', 'PARZIALE'] },
    },
    select: { importo: true, pagato: true },
  });
  const resta = dopo.reduce((t, q) => t + Number(q.importo) - Number(q.pagato), 0);

  const racconto =
    (resta > 0.001 ? ` Restano da pagare ${fmtEuro(resta)}.` : ' La quota è pagata.') +
    (avanza > 0.001 ? ` Avanzano ${fmtEuro(avanza)} di credito per le prossime.` : '');
  await avvisaPersona(aId, {
    titolo: 'Ti hanno ceduto una quota',
    testo: `${nomeCompleto(da)} ti ha ceduto la quota di «${evento.titolo}»: i ${fmtEuro(totale)} che aveva pagato sono diventati tuo credito, e ${fmtEuro(usato)} pagano la tua quota.${racconto}`,
    url: resta > 0.001 ? '/pagamenti' : `/calendario/${eventId}`,
    tag: `quota-ceduta-${eventId}-${aId}`,
  }).catch(() => null);
  await avvisaPersona(daId, {
    titolo: 'Quota ceduta',
    testo: `La tua quota di «${evento.titolo}» è passata a ${nomeCompleto(a)}: non risulti più fra i presenti.`,
    url: `/calendario/${eventId}`,
    tag: `quota-ceduta-${eventId}-${daId}`,
  }).catch(() => null);

  aggiorna(eventId);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');
  revalidatePath('/admin/cassa');
  revalidatePath('/cassa');

  return {
    ok: `Quota ceduta: i ${fmtEuro(totale)} di ${da.nome} sono credito di ${a.nome}, che ne usa ${fmtEuro(usato)} per la sua quota.${racconto}`,
  };
}

/**
 * Crea una riunione a partire da un'attività.
 *
 * Nasce dal modo in cui le cose succedono davvero: si guarda la gara di
 * domenica e si decide di vedersi mercoledì per prepararla. Il titolo arriva
 * già scritto — *"Riunione: Op. Silent Ridge"* — perché è quello che uno
 * scriverebbe comunque, e la data è l'unica cosa che deve digitare.
 *
 * La può fare anche il team leader: organizzare un ritrovo per parlare non è
 * decidere il calendario della squadra, ed è il genere di cosa che se richiede
 * un permesso non si fa.
 *
 * Nasce **rilasciata**: una riunione in bozza che nessuno vede non serve a
 * niente, e chi la crea l'ha decisa proprio in quel momento.
 */
export async function creaRiunione(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.riunioni')) {
    return { errore: 'Non puoi organizzare riunioni.' };
  }

  const titolo = str(fd, 'titolo');
  const inizio = data(fd, 'inizio');
  if (!titolo) return { errore: 'Serve un titolo.' };
  if (!inizio) return { errore: 'Serve giorno e ora.' };
  if (!annoCredibile(inizio)) return { errore: annoSbagliato('Giorno e ora', inizio) };

  // la tipologia deve essere una di quelle segnate come riunione: senza questo
  // controllo il modulo diventerebbe una scorciatoia per creare una gara
  const tipoId = strOpt(fd, 'tipoId');
  const tipo = tipoId
    ? await prisma.tipoAttivita.findFirst({ where: { id: tipoId, riunione: true } })
    : await prisma.tipoAttivita.findFirst({ where: { riunione: true, attivo: true } });
  if (!tipo) {
    return {
      errore:
        'Nessuna tipologia è segnata come riunione. Vai in Tipologie attività e spunta “È una riunione” su quella giusta.',
    };
  }

  const creata = await prisma.event.create({
    data: {
      titolo,
      descrizione: strOpt(fd, 'descrizione'),
      tipoId: tipo.id,
      inizio,
      fine: data(fd, 'fine'),
      luogo: strOpt(fd, 'luogo'),
      luogoLat: num(fd, 'luogoLat'),
      luogoLng: num(fd, 'luogoLng'),
      linkRiunione: strOpt(fd, 'linkRiunione'),
      stagioneId: (await stagioneAttiva()).id,
      createdById: me.id,
      status: 'RILASCIATA',
      visibilita: 'TEAM',
    },
  });

  // Chi c'era nell'attività di partenza si ritrova già dentro la riunione:
  // titolari, convocati, TOC e riserve. Se la riunione serve a preparare quella
  // gara, sono esattamente le persone che devono esserci — e riconvocarle una
  // per una a mano è il genere di lavoro che poi non si fa.
  const daEventId = strOpt(fd, 'daEventId');
  let invitati = 0;
  if (daEventId) {
    const origine = await prisma.event.findUnique({
      where: { id: daEventId },
      include: {
        tipo: { select: { riserve: true } },
        rsvps: { select: { userId: true, status: true, assegnazione: true } },
      },
    });

    if (origine) {
      // dove c'era una formazione conta chi ne faceva parte, a qualsiasi
      // titolo; dove non c'era, chi si era semplicemente segnato
      const chi = conFormazione(origine)
        ? origine.rsvps.filter((r) => r.assegnazione !== 'NON_ASSEGNATO')
        : origine.rsvps.filter((r) => r.status === 'PRESENTE');

      if (chi.length > 0) {
        const fatti = await prisma.eventRsvp.createMany({
          data: chi.map((r) => ({
            eventId: creata.id,
            userId: r.userId,
            status: 'PRESENTE' as const,
          })),
          skipDuplicates: true,
        });
        invitati = fatti.count;
      }
    }
  }

  aggiorna(creata.id);
  redirect(`/calendario/${creata.id}`);
}

/** Appello a evento concluso. */
export async function registraPresenze(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();

  const eventId = str(fd, 'eventId');
  const presenti = new Set(fd.getAll('presenti').map((v) => v.toString()));

  const evento = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      tipo: {
        select: { riserve: true, certMedico: true, certAgonistico: true, ripiegoPolizza: true },
      },
      referenti: { select: { userId: true } },
    },
  });
  if (!evento) return { errore: 'Attività non trovata.' };
  // l'appello lo fa chi tiene in mano l'attività: admin, team leader e i
  // suoi referenti, anche senza un ruolo
  if (!tieneInMano(me, evento.referenti, 'calendario.appello')) {
    return { errore: 'L’appello lo fanno admin, team leader e i referenti di questa attività.' };
  }

  // Dove c'è una formazione l'appello riguarda solo chi era atteso: titolari,
  // convocati e sala controllo. Spuntare anche le riserve vorrebbe dire
  // segnarle assenti a un'attività per cui non erano attese — comparirebbe
  // "non c'era" sulla loro scheda e peggiorerebbe la loro percentuale di
  // presenze, per una colpa che non hanno.
  const rsvps = await prisma.eventRsvp.findMany({
    // chi è nascosto in attesa dell'iscrizione non è atteso
    where: { eventId, sospesa: false },
    select: {
      id: true,
      assegnazione: true,
      user: {
        select: {
          id: true,
          nome: true,
          cognome: true,
          stato: true,
          certificates: { select: { status: true, scadeIl: true, tipo: true } },
        },
      },
    },
  });
  const daSpuntare = conFormazione(evento) ? rsvps.filter(schierato) : rsvps;

  // Senza certificato valido per tutta l'attività non si partecipa, per nessun
  // motivo: chi fa l'appello non può segnarlo presente, nemmeno spuntandolo.
  const serveCert = serveCertificato(evento.tipo);
  const agonistico = evento.tipo?.certAgonistico ?? false;
  // chi è in ripiego (tipologia che ammette la polizza) partecipa lo stesso
  const ripiego = await costoRipiego();
  const senzaCert = new Set(
    daSpuntare
      .filter(
        (r) =>
          serveCert &&
          vedeAttivitaSquadra(r.user.stato) &&
          !idoneoAl(r.user.certificates, agonistico, finoA(evento)) &&
          !inRipiego(evento.tipo, r.user.stato, r.user.certificates, evento, ripiego),
      )
      .map((r) => r.id),
  );
  // Iscritto solo all'anno prima: ha potuto dare la disponibilità, ma in campo
  // ci va chi ha completato l'iscrizione all'anno dell'attività
  const regola = await regolaCopertura(daSpuntare.map((r) => r.user));
  const senzaIscrizione = new Map(
    daSpuntare
      .map((r) => [r.id, regola(r.user, evento)] as const)
      .filter(([, c]) => c.copertura !== 'piena'),
  );
  const respinto = (r: { id: string }) => senzaCert.has(r.id) || senzaIscrizione.has(r.id);
  await prisma.$transaction(
    daSpuntare.map((r) =>
      prisma.eventRsvp.update({
        where: { id: r.id },
        data: { presente: presenti.has(r.id) && !respinto(r) },
      }),
    ),
  );
  const respinti = daSpuntare.filter((r) => presenti.has(r.id) && respinto(r));
  // quando e da chi: in cima alla scheda si legge che l'appello c'è
  await prisma.event.update({
    where: { id: eventId },
    data: { appelloIl: new Date(), appelloDaId: me.id },
  });
  const quanti = daSpuntare.filter((r) => presenti.has(r.id) && !respinto(r)).length;

  /*
   * L'appello registra chi c'è. **Chiudere è un'altra cosa, e la fa una persona.**
   *
   * Si fa l'appello al ritrovo, con la giornata davanti, e lo si rifà quando
   * arriva chi era in ritardo: se salvare chiudesse, la prima spunta
   * marcherebbe come finita una giocata appena cominciata — via da «in
   * programma», via l'appello, via tutto quello che serve mentre si gioca.
   *
   * E nemmeno dopo la fine: l'ora scritta sul calendario è una previsione, la
   * giornata finisce quando lo dice chi c'era. Chiudere un'attività vuol dire
   * «questa è andata, non si tocca più», ed è un gesto che merita un pulsante
   * premuto apposta — c'è, in fondo alla pagina, accanto al condividi.
   */

  aggiorna(eventId);
  if (respinti.length > 0) {
    return {
      errore: `Presenze registrate, tranne ${respinti
        .map((r) => {
          const c = senzaIscrizione.get(r.id);
          return `${r.user.nome} ${r.user.cognome} (${
            c ? `iscrizione ${c.anno} da completare` : 'senza certificato medico valido'
          })`;
        })
        .join(', ')}: non si può partecipare.`,
    };
  }
  return {
    ok: `✓ Appello salvato: ${quanti} present${quanti === 1 ? 'e' : 'i'} su ${daSpuntare.length}.`,
  };
}

/**
 * Aggiunge più operatori in una volta. Chi non ha il certificato in regola
 * viene scartato e segnalato: non è una svista, è una regola di sicurezza.
 */
export async function iscriviOperatori(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.schiera')) return { errore: 'Non hai i permessi.' };

  const eventId = str(fd, 'eventId');
  const userIds = fd.getAll('userIds').map((v) => v.toString());
  if (userIds.length === 0) return { errore: 'Seleziona almeno un operatore.' };

  const [evento, utenti] = await Promise.all([
    prisma.event.findUnique({ where: { id: eventId }, include: { tipo: true } }),
    prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        nome: true,
        cognome: true,
        stato: true,
        ruoli: RUOLI_PER_PERMESSI,
        certificates: { select: { status: true, scadeIl: true, tipo: true } },
      },
    }),
  ]);
  if (!evento) return { errore: 'Attività non trovata.' };

  /*
   * Chi è del club ma non è nel libro atleti non si schiera.
   *
   * Nell'elenco non compare nemmeno, quindi qui ci si arriva solo da una
   * pagina rimasta aperta da prima o da una richiesta costruita a mano: il
   * filtro nell'interfaccia rende la cosa comoda, questo la rende **vera**.
   *
   * Non è lo scarto per il certificato, che è «ci andrebbe e gli manca un
   * foglio»: questo è «in campo non ci va», e dirlo con le parole dell'altro
   * manderebbe qualcuno a cercare una visita medica che non serve.
   */
  const nonAtleti = utenti.filter((u) => vedeAttivitaSquadra(u.stato) && !eAtleta(u));
  if (nonAtleti.length > 0) {
    return {
      errore: `${nonAtleti
        .map((u) => u.nome)
        .join(', ')} non ${nonAtleti.length === 1 ? 'è un atleta' : 'sono atleti'}: in campo non ci va${
        nonAtleti.length === 1 ? '' : 'nno'
      }. Se deve giocare, dagli il ruolo atleta dagli operatori.`,
    };
  }

  // Chi non è iscritto all'anno dell'attività: dall'appello non si aggiunge,
  // e a disponibilità solo finché l'anno prima è aperto
  const regola = await regolaCopertura(utenti);
  const nonIscritti = utenti
    .map((u) => ({ u, c: regola(u, evento) }))
    .filter(
      ({ c }) =>
        c.copertura === 'nessuna' ||
        (c.copertura === 'provvisoria' && str(fd, 'dallAppello') === '1'),
    );
  if (nonIscritti.length > 0) {
    return {
      errore: `${nonIscritti.map(({ u }) => u.nome).join(', ')}: prima va completata l’iscrizione ${nonIscritti[0].c.anno}.`,
    };
  }

  const serveAgonistico = evento.tipo?.certAgonistico ?? false;
  const serveCert = serveCertificato(evento.tipo);
  // Dall'appello si entra già presenti: lì il certificato deve valere per
  // tutta l'attività, come per chi è spuntato. Altrove basta che valga oggi
  // (chi scade prima ha l'avviso sulla sua riga, e all'appello non passa).
  const perAppello = str(fd, 'dallAppello') === '1';
  const ripiego = await costoRipiego();
  const ammessi = utenti.filter(
    (u) =>
      !serveCert ||
      !vedeAttivitaSquadra(u.stato) ||
      // senza certificato, con la polizza di ripiego
      inRipiego(evento.tipo, u.stato, u.certificates, evento, ripiego) ||
      (perAppello
        ? idoneoAl(u.certificates, serveAgonistico, finoA(evento))
        : idoneoPer(u.certificates, serveAgonistico)),
  );
  const scartati = utenti.filter((u) => !ammessi.includes(u));

  // Un nuovo paga il prezzo per gli esterni, o quello della squadra se il primo
  // non c'è. Se l'attività non ha né l'uno né l'altro, aggiungerlo vorrebbe dire
  // farlo giocare gratis senza averlo deciso — e poterlo assicurare senza che
  // abbia pagato. Il prezzo arriva allora insieme ai nomi, dal selettore, e lo
  // decide l'admin come ogni altra quota dell'attività.
  //
  // L'admin, dal selettore, lo può anche **correggere** su un'attività che il
  // prezzo ce l'ha già, o metterlo a «Nessuna quota». Vale per tutti i nuovi
  // dell'attività, anche quelli già aggiunti: le loro quote si riallineano. Il
  // selettore dice se la card è stata toccata — se no, il prezzo resta com'era.
  const nuovi = ammessi.filter((u) => !vedeAttivitaSquadra(u.stato));
  // Il prezzo c'è se c'è una quota qualsiasi, del club o di un'altra cassa: il
  // Corso CQB non chiede niente al club ma 40 € a un'altra associazione, e chiedere di
  // decidere un prezzo che esiste già era un errore.
  const altreCasse = await prisma.quotaCassa.findMany({
    where: { eventId },
    select: { id: true, importo: true, importoEsterni: true },
  });
  const daDecidere =
    evento.costoEsterni === null &&
    !(Number(evento.costo ?? 0) > 0) &&
    !altreCasse.some((q) => Number(q.importo) > 0 || q.importoEsterni !== null);
  const toccato = str(fd, 'prezzoToccato') === '1';
  const nessunaQuota = str(fd, 'nessunaQuota') === '1';

  let prezzoFissato: number | null = null;
  let prezzoCambiato = false;
  if (nuovi.length > 0 && (daDecidere || toccato)) {
    if (!puo(me, 'calendario.gestisci')) {
      if (daDecidere) {
        return {
          errore:
            'L’attività non ha un prezzo per chi viene da fuori, e lo decide l’admin: chiediglielo, poi aggiungi i nuovi.',
        };
      }
      // un prezzo che c'è già lo cambia solo l'admin: agli altri la card non
      // compare nemmeno, e un modulo ritoccato a mano non passa
    } else {
      const aggiunteClub = await prisma.voceAttivita.findMany({
        where: { eventId, perEsterni: true, cassaId: null, scelta: true },
      });

      if (nessunaQuota) {
        // Niente da pagare, per nessuna cassa: una quota da zero euro,
        // spuntata e senza polizza, così il modulo dell'attività la ritrova
        await prisma.event.update({
          where: { id: eventId },
          data: { costoEsterni: 0, dettaglioCostoEsterni: NESSUNA_QUOTA, vociEsterni: [] },
        });
        await prisma.voceAttivita.updateMany({
          where: { id: { in: aggiunteClub.map((v) => v.id) } },
          data: { scelta: false },
        });
        await prisma.voceAttivita.create({
          data: {
            eventId,
            perEsterni: true,
            nome: NESSUNA_QUOTA,
            importo: 0,
            scelta: true,
            perPolizza: false,
          },
        });
        if (altreCasse.length > 0) {
          await prisma.quotaCassa.updateMany({
            where: { id: { in: altreCasse.map((q) => q.id) } },
            data: { importoEsterni: 0 },
          });
        }
        prezzoFissato = 0;
      } else {
        const esterni = await componiQuota(fd, {
          voci: 'tariffeEsterni',
          importo: 'costoEsterni',
          stagioneId: evento.stagioneId,
          giorni: giorniDi(evento.inizio, evento.fine).length,
          sommaAMano: true,
        });
        if (esterni.quota === null) {
          return {
            errore:
              'Scegli quanto paga chi viene da fuori — dal listino, a mano, o «Nessuna quota» — poi aggiungi.',
          };
        }
        await prisma.event.update({
          where: { id: eventId },
          data: {
            costoEsterni: esterni.quota,
            dettaglioCostoEsterni: esterni.dettaglio,
            // per ritrovarla uguale nel modulo dell'attività: le voci spuntate, e
            // l'importo scritto a mano come una quota aggiunta
            vociEsterni: vociSpuntate(fd, 'tariffeEsterni'),
          },
        });

        // L'importo a mano è la somma delle quote aggiunte con il + del club:
        // se non è cambiato, quelle restano come sono — erano magari due, «campo»
        // e «pranzo», e fonderle in una sola le avrebbe cancellate. Se è
        // cambiato, prendono il suo posto in una quota sola. «Nessuna quota»,
        // se c'era, si toglie comunque: adesso qualcosa si paga.
        const aMano = num(fd, 'costoEsterni');
        const prima = aggiunteClub.filter((v) => v.nome !== NESSUNA_QUOTA);
        const primaAMano =
          prima.length > 0 ? prima.reduce((t, v) => t + Number(v.importo), 0) : null;
        const uguale = (aMano ?? 0) === (primaAMano ?? 0) && (aMano === null) === (primaAMano === null);
        await prisma.voceAttivita.updateMany({
          where: {
            id: {
              in: (uguale ? aggiunteClub.filter((v) => v.nome === NESSUNA_QUOTA) : aggiunteClub).map(
                (v) => v.id,
              ),
            },
          },
          data: { scelta: false },
        });
        if (!uguale && aMano !== null) {
          await prisma.voceAttivita.create({
            data: {
              eventId,
              perEsterni: true,
              nome: aMano === 0 ? 'Offerta' : 'Quota esterni',
              importo: aMano,
              scelta: true,
              // è il prezzo della giocata di chi viene da fuori: paga la polizza
              perPolizza: true,
            },
          });
        }
        prezzoFissato = esterni.quota;
      }
      prezzoCambiato = true;
    }
  }

  // Aggiunto dall'appello: c'era, e in campo. Si segna già presente, e dove
  // c'è una formazione entra da titolare — l'appello spunta solo chi è
  // schierato, e uno arrivato all'ultimo momento sparirebbe dall'elenco.
  const dallAppello = str(fd, 'dallAppello') === '1';
  const inCampo = dallAppello
    ? { presente: true, ...(conFormazione(evento) ? { assegnazione: 'TITOLARE' as const } : {}) }
    : {};

  for (const u of ammessi) {
    await prisma.eventRsvp.upsert({
      where: { eventId_userId: { eventId, userId: u.id } },
      create: { eventId, userId: u.id, status: 'PRESENTE', note: NOTA_AGGIUNTO_STAFF, ...inCampo },
      update: { status: 'PRESENTE', sospesa: false, ...inCampo },
    });
    if (!prezzoCambiato) await allineaQuota(evento.id, u.id);
  }
  // il prezzo per gli esterni è cambiato: si riallineano tutti, anche i nuovi
  // aggiunti prima — vale per l'attività, non per chi entra adesso
  if (prezzoCambiato) await allineaQuoteEvento(evento.id);

  aggiorna(eventId);
  revalidatePath('/admin/pagamenti');

  if (ammessi.length === 0) {
    return {
      errore: `Nessuno aggiunto: ${scartati.map((u) => u.nome).join(', ')} senza certificato valido.`,
    };
  }

  const quota = evento.costo ? Number(evento.costo) : 0;
  // la quota della squadra la si dice solo se è entrato qualcuno della
  // squadra: aggiungendo un nuovo con «Nessuna quota», «10 € a testa» era falso
  const diSquadra = ammessi.length - nuovi.length;
  return {
    ok:
      `Aggiunti ${ammessi.length} ${ammessi.length === 1 ? 'operatore' : 'operatori'}` +
      (quota > 0 && diSquadra > 0 ? `, la squadra con quota di ${quota} € a testa` : '') +
      (scartati.length > 0
        ? `. Esclusi per il certificato: ${scartati.map((u) => u.nome).join(', ')}`
        : '') +
      (prezzoFissato === null
        ? ''
        : prezzoFissato === 0
          ? '. Chi viene da fuori non paga niente, e non va assicurato'
          : `. Chi viene da fuori paga ${prezzoFissato.toFixed(2)} €`) +
      '.',
  };
}

export async function rimuoviPartecipante(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'calendario.schiera')) return { errore: 'Non hai i permessi.' };

  /*
   * Chi è già stato spuntato all'appello non si toglie più.
   *
   * La sua presenza — o la sua assenza — è un fatto registrato: è finita nella
   * sua percentuale di presenze e nello storico della giornata. Cancellarla
   * vorrebbe dire riscrivere cos'è successo, e per sbaglio, perché il cestino
   * sta accanto al nome. Il pulsante infatti sparisce; questo è il controllo
   * che regge anche a una pagina rimasta aperta da prima dell'appello.
   */
  const prima = await prisma.eventRsvp.findUnique({
    where: { id: str(fd, 'rsvpId') },
    select: { presente: true, user: { select: { nome: true } } },
  });
  if (!prima) return { errore: 'Quel partecipante non c’è più.' };
  if (prima.presente !== null) {
    return {
      errore: `L’appello è già stato fatto: la presenza di ${prima.user.nome} è registrata e non si toglie. Se è un errore, rifai l’appello.`,
    };
  }

  const rsvp = await prisma.eventRsvp.delete({ where: { id: str(fd, 'rsvpId') } });

  // via lui, via la sua quota: restava addebitata a chi non c'era più
  await allineaQuota(rsvp.eventId, rsvp.userId);

  aggiorna(rsvp.eventId);
  revalidatePath('/pagamenti');
  return { ok: 'Partecipante rimosso.' };
}

/** Chi decide sui kit a noleggio: chi schiera e chi amministra. */
const decideNoleggi = (me: { permessi: readonly string[] }) => puo(me, 'calendario.noleggi');

/**
 * Conferma il kit a noleggio chiesto da un nuovo: il prezzo del Tariffario si
 * fissa adesso e si somma alla sua quota. Finiti i kit, non se ne conferma
 * un altro.
 */
export async function confermaNoleggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!decideNoleggi(me)) return { errore: 'I noleggi li gestisce chi organizza.' };
  const rsvp = await prisma.eventRsvp.findUnique({
    where: { id: str(fd, 'id') },
    include: {
      event: { select: { id: true, titolo: true, kitNoleggio: true, stagioneId: true, inizio: true, fine: true } },
      user: { select: { nome: true, cognome: true } },
    },
  });
  if (!rsvp || rsvp.noleggio !== 'RICHIESTO') return { errore: 'Non c’è una richiesta da confermare.' };
  const evento = rsvp.event;
  const confermati = await prisma.eventRsvp.count({
    where: { eventId: evento.id, noleggio: 'CONFERMATO' },
  });
  if (evento.kitNoleggio !== null && confermati >= evento.kitNoleggio) {
    return { errore: `I kit sono finiti: ${confermati} su ${evento.kitNoleggio} già confermati.` };
  }
  const prezzo = await prezzoNoleggio(evento);
  if (!prezzo) {
    return { errore: 'Nel Tariffario non c’è una voce con l’uso «Noleggio attrezzatura»: aggiungila, poi conferma.' };
  }

  await prisma.eventRsvp.update({
    where: { id: rsvp.id },
    data: { noleggio: 'CONFERMATO', noleggioImporto: prezzo.importo, noleggioCassaId: prezzo.cassaId },
  });
  await allineaQuota(evento.id, rsvp.userId);
  await avvisaPersona(rsvp.userId, {
    titolo: 'Kit a noleggio confermato',
    testo: `Per «${evento.titolo}» il kit c’è: ${fmtEuro(prezzo.importo)} in più nella quota.`,
    url: `/calendario/${evento.id}`,
    tag: `noleggio-${rsvp.id}`,
  }).catch(() => null);

  aggiorna(evento.id);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');
  return { ok: `Kit confermato a ${rsvp.user.nome} ${rsvp.user.cognome}: ${fmtEuro(prezzo.importo)} in più nella quota.` };
}

/**
 * Rifiuta il kit a noleggio: e con il kit, la partecipazione. Senza
 * attrezzatura un nuovo non gioca, quindi la sua adesione si toglie — con il
 * motivo scritto, che gli arriva con l'avviso. Quello che avesse già pagato
 * resta, e si gestisce come per un'attività a cui non va più (credito o
 * rimborso).
 */
export async function rifiutaNoleggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!decideNoleggi(me)) return { errore: 'I noleggi li gestisce chi organizza.' };
  const motivo = strOpt(fd, 'motivo');
  if (!motivo) return { errore: 'Scrivi perché rifiuti: lo legge chi l’aveva chiesto.' };
  const rsvp = await prisma.eventRsvp.findUnique({
    where: { id: str(fd, 'id') },
    include: {
      event: { select: { id: true, titolo: true } },
      user: { select: { nome: true, cognome: true } },
    },
  });
  if (!rsvp || !rsvp.noleggio) return { errore: 'Non c’è un noleggio da rifiutare.' };
  if (rsvp.presente !== null) return { errore: 'L’appello è già stato fatto: non si toglie più nessuno.' };

  await prisma.eventRsvp.delete({ where: { id: rsvp.id } });
  await allineaQuota(rsvp.event.id, rsvp.userId);
  await avvisaPersona(rsvp.userId, {
    titolo: 'Kit a noleggio non disponibile',
    testo: `Per «${rsvp.event.titolo}» il kit non c’è: ${motivo}. La tua adesione è stata tolta.`,
    url: `/calendario/${rsvp.event.id}`,
    tag: `noleggio-${rsvp.id}`,
  }).catch(() => null);

  aggiorna(rsvp.event.id);
  revalidatePath('/pagamenti');
  revalidatePath('/admin/pagamenti');
  return { ok: `Richiesta rifiutata: ${rsvp.user.nome} ${rsvp.user.cognome} non è più segnato, ed è stato avvisato.` };
}
