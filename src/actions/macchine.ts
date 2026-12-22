'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { avvisaPersona } from '@/lib/avvisi';
import { fmtEuro, nomeCompleto } from '@/lib/format';
import { data, enumOpt, enumVal, intOpt, num, str, strOpt, type StatoForm } from '@/lib/form';
import { caricaMacchina, casaDi, nomeDi, ruoloIn } from '@/lib/macchine';
import { ALIMENTAZIONI, durateTratti, orariAritroso } from '@/lib/percorso';

/**
 * Le macchinate: chi mette la macchina, chi sale, dove si passa, e quanto si è
 * speso. Tutto quello che c'è qui è un aiuto ad organizzarsi: non tocca le
 * quote, le casse né le presenze.
 */

const MODI = ['PRENDO', 'RITROVO'] as const;
const TIPI_SPESA = ['CARBURANTE', 'CASELLO', 'ALTRO'] as const;

const pagina = (eventId: string, macchinaId?: string) => {
  revalidatePath(`/calendario/${eventId}`);
  if (macchinaId) revalidatePath(`/calendario/${eventId}/viaggio/${macchinaId}`);
  revalidatePath('/calendario');
  revalidatePath('/dashboard');
};

const linkViaggio = (eventId: string, id: string) => `/calendario/${eventId}/viaggio/${id}`;

/** Le attività su cui si organizzano ancora i viaggi: rilasciate e non finite. */
const viaggiAperti = (status: string) => status === 'RILASCIATA';

/** La macchina, e io che ci posso fare. */
async function miaMacchina(id: string) {
  const me = await requireUser();
  const m = await caricaMacchina(id);
  if (!m) return { me, m: null, ruolo: null, guida: false } as const;
  const ruolo = ruoloIn(m, me);
  // l'autista la gestisce; l'admin anche, per rimediare quando serve
  const guida = ruolo === 'autista' || ruolo === 'admin';
  return { me, m, ruolo, guida } as const;
}

// ------------------------------------------------------------ la macchina

/** Metto la macchina: nasce coi suggerimenti già scritti, e si va al viaggio. */
export async function creaMacchina(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const eventId = str(fd, 'eventId');
  const evento = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      status: true,
      rsvps: { where: { userId: me.id, sospesa: false }, select: { status: true } },
    },
  });
  if (!evento) return { errore: 'Attività non trovata.' };
  if (!viaggiAperti(evento.status)) {
    return { errore: 'Questa attività non è aperta: i viaggi si organizzano prima.' };
  }
  const mia = evento.rsvps[0]?.status;
  if (mia !== 'PRESENTE' && mia !== 'FORSE') {
    return { errore: 'Prima di mettere la macchina segnati all’attività.' };
  }
  const giaSu = await prisma.passeggeroMacchina.findFirst({
    where: { userId: me.id, stato: 'ACCETTATO', macchina: { eventId } },
    include: { macchina: { include: { autista: true } } },
  });
  if (giaSu) {
    return {
      errore: `Hai già un passaggio con ${nomeDi(giaSu.macchina.autista)}: scendi da quella prima di mettere la tua.`,
    };
  }

  let id: string;
  try {
    const m = await prisma.macchina.create({
      data: {
        eventId,
        autistaId: me.id,
        modo: enumVal(fd, 'modo', MODI, 'RITROVO'),
        // la macchina di sempre: alimentazione e consumo dell'ultima volta
        ...(await prisma.user
          .findUnique({
            where: { id: me.id },
            select: { autoAlimentazione: true, autoConsumo: true },
          })
          .then((u) => ({
            alimentazione: u?.autoAlimentazione ?? null,
            consumo: u?.autoConsumo ?? null,
          }))),
        posti: intOpt(fd, 'posti'),
        partenza: strOpt(fd, 'partenza'),
        partenzaLat: num(fd, 'partenzaLat'),
        partenzaLng: num(fd, 'partenzaLng'),
        partenzaOra: data(fd, 'partenzaOra'),
        arrivo: strOpt(fd, 'arrivo'),
        arrivoLat: num(fd, 'arrivoLat'),
        arrivoLng: num(fd, 'arrivoLng'),
        arrivoOra: data(fd, 'arrivoOra'),
        note: strOpt(fd, 'note'),
      },
    });
    id = m.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { errore: 'Per questa attività hai già messo la macchina.' };
    }
    throw e;
  }
  // gli inviti per cui ero in attesa su altre macchine non hanno più senso
  await prisma.passeggeroMacchina.updateMany({
    where: { userId: me.id, stato: { in: ['INVITATO', 'RICHIESTO'] }, macchina: { eventId } },
    data: { stato: 'RIFIUTATO', rispostoIl: new Date() },
  });
  pagina(eventId, id);
  redirect(linkViaggio(eventId, id));
}

/** Cambia i dati della macchina: modo, posti, partenza, arrivo, note. */
export async function salvaMacchina(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'La macchina la sistema chi guida.' };

  const modo = enumVal(fd, 'modo', MODI, m.modo);
  const posti = intOpt(fd, 'posti');
  const saliti = m.passeggeri.filter((p) => p.stato === 'ACCETTATO').length;
  if (posti !== null && posti < saliti) {
    return { errore: `A bordo ci sono già ${saliti} passeggeri: i posti non possono essere meno.` };
  }

  await prisma.$transaction(async (tx) => {
    // cambiando modo le tappe di prima non valgono più: in uno sono case, nell'altro ritrovi
    if (modo !== m.modo) {
      await tx.passeggeroMacchina.updateMany({
        where: { macchinaId: m.id },
        data: { tappaId: null },
      });
      await tx.tappaMacchina.deleteMany({ where: { macchinaId: m.id } });
    }
    await tx.macchina.update({
      where: { id: m.id },
      data: {
        modo,
        posti,
        partenza: strOpt(fd, 'partenza'),
        partenzaLat: num(fd, 'partenzaLat'),
        partenzaLng: num(fd, 'partenzaLng'),
        partenzaOra: data(fd, 'partenzaOra'),
        arrivo: strOpt(fd, 'arrivo'),
        arrivoLat: num(fd, 'arrivoLat'),
        arrivoLng: num(fd, 'arrivoLng'),
        arrivoOra: data(fd, 'arrivoOra'),
        note: strOpt(fd, 'note'),
      },
    });
  });

  if (modo !== m.modo && saliti > 0) {
    const nome = nomeDi(m.autista);
    for (const p of m.passeggeri.filter((p) => p.stato === 'ACCETTATO')) {
      await avvisaPersona(p.userId, {
        titolo: `Viaggio per ${m.event.titolo}`,
        testo:
          modo === 'PRENDO'
            ? `${nome} passa a prenderti: digli dove.`
            : `${nome} ha cambiato: ci si trova a un punto di ritrovo.`,
        url: linkViaggio(m.eventId, m.id),
        tag: `viaggio-${m.id}`,
      }).catch(() => null);
    }
  }
  pagina(m.eventId, m.id);
  return {
    ok:
      modo !== m.modo
        ? 'Salvato. Cambiando modo le tappe sono ripartite da zero.'
        : 'Macchina aggiornata.',
  };
}

/** Tolgo la macchina: i passeggeri restano a piedi, e lo sanno. */
export async function eliminaMacchina(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'La macchina la toglie chi guida.' };

  await prisma.macchina.delete({ where: { id: m.id } });
  const nome = nomeDi(m.autista);
  for (const p of m.passeggeri.filter((p) => p.stato !== 'RIFIUTATO')) {
    await avvisaPersona(p.userId, {
      titolo: `Niente passaggio per ${m.event.titolo}`,
      testo: `${nome} non porta più la macchina: cerca un altro passaggio.`,
      url: `/calendario/${m.eventId}`,
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
  }
  pagina(m.eventId);
  redirect(`/calendario/${m.eventId}`);
}

// ------------------------------------------------------------ i passeggeri

/** Invito dei compagni: ognuno riceve l'avviso e risponde dalla pagina del viaggio. */
export async function invitaPasseggeri(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'I passeggeri li invita chi guida.' };
  if (!viaggiAperti(m.event.status)) return { errore: 'L’attività non è più aperta.' };

  const scelti = [...new Set(fd.getAll('userId').map(String).filter(Boolean))].filter(
    (u) => u !== m.autistaId,
  );
  if (scelti.length === 0) return { errore: 'Scegli chi invitare.' };

  const giaQui = new Map(m.passeggeri.map((p) => [p.userId, p]));
  const altrove = await prisma.passeggeroMacchina.findMany({
    where: {
      userId: { in: scelti },
      stato: 'ACCETTATO',
      macchina: { eventId: m.eventId, id: { not: m.id } },
    },
    select: { userId: true },
  });
  const autisti = await prisma.macchina.findMany({
    where: { eventId: m.eventId, autistaId: { in: scelti } },
    select: { autistaId: true },
  });
  const occupati = new Set([...altrove.map((a) => a.userId), ...autisti.map((a) => a.autistaId)]);

  const nuovi = scelti.filter(
    (u) => !occupati.has(u) && (!giaQui.has(u) || giaQui.get(u)!.stato === 'RIFIUTATO'),
  );
  if (nuovi.length === 0) {
    return { errore: 'Sono già tutti invitati, o hanno già un passaggio.' };
  }

  for (const u of nuovi) {
    await prisma.passeggeroMacchina.upsert({
      where: { macchinaId_userId: { macchinaId: m.id, userId: u } },
      create: { macchinaId: m.id, userId: u },
      update: { stato: 'INVITATO', invitatoIl: new Date(), rispostoIl: null, tappaId: null },
    });
  }

  const nome = nomeDi(m.autista);
  for (const u of nuovi) {
    await avvisaPersona(u, {
      titolo: `Passaggio per ${m.event.titolo}`,
      testo: `${nome} ti offre un posto in macchina. Rispondi dal gestionale.`,
      url: linkViaggio(m.eventId, m.id),
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
  }

  pagina(m.eventId, m.id);
  const saltati = scelti.length - nuovi.length;
  return {
    ok:
      `${nuovi.length === 1 ? 'Invito mandato' : `${nuovi.length} inviti mandati`}.` +
      (saltati > 0 ? ` ${saltati} saltati: già invitati o con un altro passaggio.` : ''),
  };
}

/**
 * La risposta di un passeggero.
 *
 * Nel modo «passo a prenderti» accettare vuol dire anche dire **dove**: il
 * profilo suggerisce casa, ma si sceglie, e si conferma di volerlo far sapere
 * all'autista. Lo stesso modulo serve a cambiare il punto dopo.
 */
export async function rispondiPassaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, m } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  const io = m.passeggeri.find((p) => p.userId === me.id);
  if (!io || io.stato === 'RIFIUTATO') return { errore: 'Non sei invitato su questa macchina.' };

  const accetta = str(fd, 'accetta') === '1';
  const nome = nomeCompleto(io.user);

  // una richiesta la accetta l'autista; chi l'ha fatta può solo ritirarla
  if (io.stato === 'RICHIESTO') {
    if (accetta) return { errore: 'Hai già chiesto: aspetta che risponda chi guida.' };
    await prisma.passeggeroMacchina.update({
      where: { id: io.id },
      data: { stato: 'RIFIUTATO', rispostoIl: new Date() },
    });
    pagina(m.eventId, m.id);
    return { ok: 'Richiesta ritirata.' };
  }

  if (!accetta) {
    await prisma.$transaction(async (tx) => {
      await tx.passeggeroMacchina.update({
        where: { id: io.id },
        data: { stato: 'RIFIUTATO', rispostoIl: new Date(), tappaId: null },
      });
      // la sua tappa a casa sua non serve più
      if (m.modo === 'PRENDO' && io.tappaId) {
        await tx.tappaMacchina.delete({ where: { id: io.tappaId } }).catch(() => null);
      }
    });
    await avvisaPersona(m.autistaId, {
      titolo: `Viaggio per ${m.event.titolo}`,
      testo:
        io.stato === 'ACCETTATO'
          ? `${nome} non sale più in macchina.`
          : `${nome} non viene in macchina.`,
      url: linkViaggio(m.eventId, m.id),
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
    pagina(m.eventId, m.id);
    return { ok: io.stato === 'ACCETTATO' ? 'Sei sceso dalla macchina.' : 'Risposta mandata.' };
  }

  if (!viaggiAperti(m.event.status)) return { errore: 'L’attività non è più aperta.' };

  if (io.stato === 'INVITATO') {
    const altro = await prisma.passeggeroMacchina.findFirst({
      where: {
        userId: me.id,
        stato: 'ACCETTATO',
        macchina: { eventId: m.eventId, id: { not: m.id } },
      },
      include: { macchina: { include: { autista: true } } },
    });
    if (altro) {
      return {
        errore: `Sei già in macchina con ${nomeDi(altro.macchina.autista)}: scendi da quella prima.`,
      };
    }
    const guido = await prisma.macchina.findFirst({
      where: { eventId: m.eventId, autistaId: me.id },
    });
    if (guido)
      return { errore: 'Per questa attività guidi tu: non puoi salire su un’altra macchina.' };
    const saliti = m.passeggeri.filter((p) => p.stato === 'ACCETTATO').length;
    if (m.posti !== null && saliti >= m.posti) return { errore: 'La macchina è piena.' };
  }

  // dove sale: nel modo PRENDO lo dice lui, con il suo consenso
  let tappa: { luogo: string; lat: number | null; lng: number | null } | null = null;
  if (m.modo === 'PRENDO') {
    // il consenso, una volta dato, vale per i passaggi che vengono: si chiede
    // solo a chi non l'ha mai dato (o l'ha tolto dal profilo)
    const io2 = await prisma.user.findUnique({
      where: { id: me.id },
      select: { consensoIndirizzoIl: true, indirizzo: true, cap: true, citta: true },
    });
    const consenso = !!io2?.consensoIndirizzoIl || str(fd, 'consenso') === 'on';
    if (!consenso) {
      return {
        errore: 'Per farti passare a prendere, l’autista deve sapere dove: spunta la conferma.',
      };
    }
    // senza un posto scritto, con il consenso, si passa da casa
    const luogo = str(fd, 'dove') || (io2 ? casaDi(io2) : '');
    if (!luogo) return { errore: 'Scrivi dove passare a prenderti.' };
    if (!io2?.consensoIndirizzoIl) {
      await prisma.user.update({ where: { id: me.id }, data: { consensoIndirizzoIl: new Date() } });
    }
    tappa = { luogo, lat: num(fd, 'doveLat'), lng: num(fd, 'doveLng') };
  }

  await prisma.$transaction(async (tx) => {
    let tappaId = io.tappaId;
    if (tappa) {
      if (tappaId) {
        await tx.tappaMacchina.update({ where: { id: tappaId }, data: tappa });
      } else {
        const ultima = await tx.tappaMacchina.aggregate({
          where: { macchinaId: m.id },
          _max: { ordine: true },
        });
        const t = await tx.tappaMacchina.create({
          data: { macchinaId: m.id, ordine: (ultima._max.ordine ?? -1) + 1, ...tappa },
        });
        tappaId = t.id;
      }
    } else if (!tappaId && m.tappe.length === 1) {
      // un ritrovo solo: si va lì, senza che l'autista debba spuntarlo
      tappaId = m.tappe[0].id;
    }
    await tx.passeggeroMacchina.update({
      where: { id: io.id },
      data: { stato: 'ACCETTATO', rispostoIl: io.rispostoIl ?? new Date(), tappaId },
    });
    // gli altri inviti per la stessa attività decadono: un posto basta
    if (io.stato === 'INVITATO') {
      await tx.passeggeroMacchina.updateMany({
        where: {
          userId: me.id,
          stato: { in: ['INVITATO', 'RICHIESTO'] },
          macchina: { eventId: m.eventId, id: { not: m.id } },
        },
        data: { stato: 'RIFIUTATO', rispostoIl: new Date() },
      });
    }
  });

  if (io.stato === 'INVITATO') {
    await avvisaPersona(m.autistaId, {
      titolo: `Viaggio per ${m.event.titolo}`,
      testo:
        m.modo === 'PRENDO'
          ? `${nome} sale in macchina: la sua tappa è nell'itinerario.`
          : `${nome} sale in macchina.` +
            (io.user.consensoIndirizzoIl
              ? ''
              : ' Non condivide la posizione di casa: puoi chiedergliela.'),
      url: linkViaggio(m.eventId, m.id),
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
  }
  pagina(m.eventId, m.id);
  return {
    ok: io.stato === 'INVITATO' ? 'Sei in macchina.' : 'Fatto: il punto è aggiornato.',
  };
}

/** L'autista fa scendere qualcuno, o ritira un invito. */
export async function togliPasseggero(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Lo può fare solo chi guida.' };
  const p = m.passeggeri.find((x) => x.userId === str(fd, 'userId'));
  if (!p) return { errore: 'Non è su questa macchina.' };

  await prisma.$transaction(async (tx) => {
    await tx.passeggeroMacchina.delete({ where: { id: p.id } });
    if (m.modo === 'PRENDO' && p.tappaId) {
      await tx.tappaMacchina.delete({ where: { id: p.tappaId } }).catch(() => null);
    }
  });
  if (p.stato !== 'RIFIUTATO') {
    await avvisaPersona(p.userId, {
      titolo: `Viaggio per ${m.event.titolo}`,
      testo: `${nomeDi(m.autista)} non ti porta più: cerca un altro passaggio.`,
      url: `/calendario/${m.eventId}`,
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
  }
  pagina(m.eventId, m.id);
  return { ok: `${nomeCompleto(p.user)} non è più sulla macchina.` };
}

// ------------------------------------------------------------ le tappe

/** I passeggeri spuntati vanno su questa tappa; quelli tolti restano da assegnare. */
async function assegna(
  tx: Prisma.TransactionClient,
  macchinaId: string,
  tappaId: string,
  userIds: string[],
) {
  await tx.passeggeroMacchina.updateMany({
    where: { macchinaId, tappaId, userId: { notIn: userIds } },
    data: { tappaId: null },
  });
  await tx.passeggeroMacchina.updateMany({
    where: { macchinaId, userId: { in: userIds }, stato: 'ACCETTATO' },
    data: { tappaId },
  });
}

/** Un punto di ritrovo nuovo, con chi ci si trova. */
export async function aggiungiTappa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Le tappe le decide chi guida.' };
  if (m.modo !== 'RITROVO')
    return { errore: 'Nel modo «passo a prenderli» le tappe sono le case dei passeggeri.' };
  // basta il nome («Bar Puccini»): Maps lo cerca anche così
  const luogo = str(fd, 'luogo') || str(fd, 'nome');
  if (!luogo) return { errore: 'Scrivi dov’è il ritrovo.' };

  await prisma.$transaction(async (tx) => {
    const ultima = await tx.tappaMacchina.aggregate({
      where: { macchinaId: m.id },
      _max: { ordine: true },
    });
    const t = await tx.tappaMacchina.create({
      data: {
        macchinaId: m.id,
        ordine: (ultima._max.ordine ?? -1) + 1,
        nome: strOpt(fd, 'nome'),
        luogo,
        lat: num(fd, 'luogoLat'),
        lng: num(fd, 'luogoLng'),
        ora: data(fd, 'ora'),
      },
    });
    await assegna(tx, m.id, t.id, fd.getAll('userId').map(String));
  });
  pagina(m.eventId, m.id);
  return { ok: 'Ritrovo aggiunto.' };
}

/** Cambia una tappa: dove, a che ora e — se è un ritrovo — chi ci si trova. */
export async function modificaTappa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Le tappe le decide chi guida.' };
  const t = m.tappe.find((x) => x.id === str(fd, 'tappaId'));
  if (!t) return { errore: 'Tappa non trovata.' };
  const luogo = str(fd, 'luogo') || str(fd, 'nome');
  if (!luogo) return { errore: 'Scrivi dov’è la tappa.' };

  await prisma.$transaction(async (tx) => {
    await tx.tappaMacchina.update({
      where: { id: t.id },
      data: {
        nome: strOpt(fd, 'nome'),
        luogo,
        lat: num(fd, 'luogoLat'),
        lng: num(fd, 'luogoLng'),
        ora: data(fd, 'ora'),
      },
    });
    if (m.modo === 'RITROVO') await assegna(tx, m.id, t.id, fd.getAll('userId').map(String));
  });
  pagina(m.eventId, m.id);
  return { ok: 'Tappa aggiornata.' };
}

export async function eliminaTappa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Le tappe le decide chi guida.' };
  if (m.modo === 'PRENDO') {
    return { errore: 'È la tappa di un passeggero: per toglierla fallo scendere.' };
  }
  await prisma.tappaMacchina.deleteMany({ where: { id: str(fd, 'tappaId'), macchinaId: m.id } });
  pagina(m.eventId, m.id);
  return { ok: 'Ritrovo tolto: chi era lì resta da assegnare.' };
}

/** L'ordine delle tappe, trascinando. */
export async function riordinaTappe(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Le tappe le decide chi guida.' };
  const ids = str(fd, 'ids').split(',').filter(Boolean);
  const mie = new Set(m.tappe.map((t) => t.id));
  if (ids.some((i) => !mie.has(i))) return { errore: 'Tappe non riconosciute.' };
  await prisma.$transaction(
    ids.map((tid, i) => prisma.tappaMacchina.update({ where: { id: tid }, data: { ordine: i } })),
  );
  pagina(m.eventId, m.id);
  return {};
}

// ------------------------------------------------------------ i costi

/** Il costo vero del viaggio: chilometri, consumo, prezzo, caselli. */
export async function salvaCostiViaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'I costi del viaggio li scrive chi guida.' };
  const km = intOpt(fd, 'km');
  const consumo = num(fd, 'consumo');
  const prezzo = num(fd, 'prezzoLitro');
  const caselli = num(fd, 'caselli');
  const alimentazione = enumOpt(fd, 'alimentazione', ALIMENTAZIONI);
  if ([km, consumo, prezzo, caselli].some((v) => v !== null && v < 0)) {
    return { errore: 'Niente numeri negativi.' };
  }
  await prisma.macchina.update({
    where: { id: m.id },
    data: { km, consumo, prezzoLitro: prezzo, caselli, alimentazione },
  });
  // la macchina dell'autista si ricorda per la prossima volta
  await prisma.user.update({
    where: { id: m.autistaId },
    data: {
      ...(alimentazione ? { autoAlimentazione: alimentazione } : {}),
      ...(consumo ? { autoConsumo: consumo } : {}),
    },
  });
  pagina(m.eventId, m.id);
  return { ok: 'Costi del viaggio aggiornati.' };
}

/** Ho pagato io: un pieno, un casello, il parcheggio. */
export async function aggiungiSpesaViaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, m, ruolo, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (ruolo !== 'autista' && ruolo !== 'passeggero' && ruolo !== 'admin') {
    return { errore: 'Le spese le segna chi era a bordo.' };
  }
  const tipo = enumOpt(fd, 'tipo', TIPI_SPESA);
  if (!tipo) return { errore: 'Scegli cosa hai pagato.' };
  const importo = num(fd, 'importo');
  if (importo === null || importo <= 0) return { errore: 'Scrivi quanto.' };
  // l'autista può segnare anche per gli altri: è lui che tiene il conto
  const chi = guida ? str(fd, 'userId') || me.id : me.id;
  const bordo = [
    m.autistaId,
    ...m.passeggeri.filter((p) => p.stato === 'ACCETTATO').map((p) => p.userId),
  ];
  if (!bordo.includes(chi)) return { errore: 'Può pagare solo chi era a bordo.' };

  await prisma.spesaViaggio.create({
    data: { macchinaId: m.id, userId: chi, tipo, importo, note: strOpt(fd, 'note') },
  });
  pagina(m.eventId, m.id);
  return { ok: `Segnato: ${fmtEuro(importo)}.` };
}

export async function eliminaSpesaViaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  const s = m.spese.find((x) => x.id === str(fd, 'spesaId'));
  if (!s) return { errore: 'Spesa non trovata.' };
  if (!guida && s.userId !== me.id) return { errore: 'Puoi togliere solo le tue spese.' };
  await prisma.spesaViaggio.delete({ where: { id: s.id } });
  pagina(m.eventId, m.id);
  return { ok: 'Spesa tolta.' };
}

// ------------------------------------------------------------ le richieste

/**
 * Chiedo un passaggio: su una macchina con posto, per un'attività a cui vengo.
 * L'autista riceve l'avviso e dice sì o no.
 */
export async function chiediPassaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { me, m } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!viaggiAperti(m.event.status)) return { errore: 'L’attività non è più aperta.' };
  if (m.autistaId === me.id) return { errore: 'Questa macchina la guidi tu.' };
  if (!m.pubblica) return { errore: 'Questa macchina è privata: si sale solo su invito.' };

  const [risposta, giaSu, guido] = await Promise.all([
    prisma.eventRsvp.findUnique({
      where: { eventId_userId: { eventId: m.eventId, userId: me.id }, sospesa: false },
      select: { status: true },
    }),
    prisma.passeggeroMacchina.findFirst({
      where: { userId: me.id, stato: 'ACCETTATO', macchina: { eventId: m.eventId } },
    }),
    prisma.macchina.findFirst({ where: { eventId: m.eventId, autistaId: me.id } }),
  ]);
  if (risposta?.status !== 'PRESENTE' && risposta?.status !== 'FORSE') {
    return { errore: 'Prima segnati all’attività.' };
  }
  if (giaSu) return { errore: 'Hai già un passaggio per questa attività.' };
  if (guido) return { errore: 'Per questa attività guidi tu.' };
  const saliti = m.passeggeri.filter((p) => p.stato === 'ACCETTATO').length;
  if (m.posti !== null && saliti >= m.posti) return { errore: 'La macchina è piena.' };

  const io = m.passeggeri.find((p) => p.userId === me.id);
  if (io?.stato === 'INVITATO') {
    return { errore: 'Ti ha già invitato: rispondi all’invito.' };
  }
  if (io?.stato === 'RICHIESTO') return { errore: 'L’hai già chiesto.' };

  await prisma.passeggeroMacchina.upsert({
    where: { macchinaId_userId: { macchinaId: m.id, userId: me.id } },
    create: { macchinaId: m.id, userId: me.id, stato: 'RICHIESTO' },
    update: { stato: 'RICHIESTO', invitatoIl: new Date(), rispostoIl: null, tappaId: null },
  });
  const chi = await prisma.user.findUnique({
    where: { id: me.id },
    select: { nome: true, cognome: true, callsign: true, consensoIndirizzoIl: true },
  });
  await avvisaPersona(m.autistaId, {
    titolo: `Passaggio per ${m.event.titolo}`,
    testo:
      `${chi ? nomeCompleto(chi) : 'Qualcuno'} ti chiede un posto in macchina.` +
      (chi?.consensoIndirizzoIl ? '' : ' Non condivide la posizione di casa: puoi chiedergliela.'),
    url: `${linkViaggio(m.eventId, m.id)}?scheda=bordo`,
    tag: `viaggio-${m.id}`,
  }).catch(() => null);
  pagina(m.eventId, m.id);
  return {
    ok: chi?.consensoIndirizzoIl
      ? `Chiesto a ${nomeDi(m.autista)}: ti avvisiamo quando risponde.`
      : `Chiesto a ${nomeDi(m.autista)}. Non vede dove abiti: se vuoi, condividi la posizione di casa.`,
  };
}

/** L'autista risponde a chi gli ha chiesto un passaggio. */
export async function rispondiRichiesta(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Risponde chi guida.' };
  const p = m.passeggeri.find((x) => x.userId === str(fd, 'userId') && x.stato === 'RICHIESTO');
  if (!p) return { errore: 'Questa richiesta non c’è più.' };
  const accetta = str(fd, 'accetta') === '1';
  const nome = nomeDi(m.autista);

  if (!accetta) {
    await prisma.passeggeroMacchina.update({
      where: { id: p.id },
      data: { stato: 'RIFIUTATO', rispostoIl: new Date() },
    });
    await avvisaPersona(p.userId, {
      titolo: `Passaggio per ${m.event.titolo}`,
      testo: `${nome} non ha posto per te: cerca un altro passaggio.`,
      url: `/calendario/${m.eventId}`,
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
    pagina(m.eventId, m.id);
    return { ok: 'Risposta mandata.' };
  }

  const saliti = m.passeggeri.filter((x) => x.stato === 'ACCETTATO').length;
  if (m.posti !== null && saliti >= m.posti) return { errore: 'La macchina è già piena.' };
  const altrove = await prisma.passeggeroMacchina.findFirst({
    where: { userId: p.userId, stato: 'ACCETTATO', macchina: { eventId: m.eventId } },
  });
  if (altrove) return { errore: 'Nel frattempo ha trovato un altro passaggio.' };

  await prisma.$transaction(async (tx) => {
    await tx.passeggeroMacchina.update({
      where: { id: p.id },
      data: {
        stato: 'ACCETTATO',
        rispostoIl: new Date(),
        // un ritrovo solo: si va lì
        tappaId: m.modo === 'RITROVO' && m.tappe.length === 1 ? m.tappe[0].id : null,
      },
    });
    await tx.passeggeroMacchina.updateMany({
      where: {
        userId: p.userId,
        stato: { in: ['INVITATO', 'RICHIESTO'] },
        macchina: { eventId: m.eventId, id: { not: m.id } },
      },
      data: { stato: 'RIFIUTATO', rispostoIl: new Date() },
    });
  });
  await avvisaPersona(p.userId, {
    titolo: `Passaggio per ${m.event.titolo}`,
    testo:
      m.modo === 'PRENDO'
        ? `${nome} ti porta: digli dove passare a prenderti.`
        : `${nome} ti porta.`,
    url: linkViaggio(m.eventId, m.id),
    tag: `viaggio-${m.id}`,
  }).catch(() => null);
  pagina(m.eventId, m.id);
  return { ok: `${nomeCompleto(p.user)} è a bordo.` };
}

// ------------------------------------------------------------ itinerario

/**
 * Il modo, scelto dall'itinerario: punto di ritrovo o passo a prenderli.
 * Cambiando, le tappe di prima non valgono più — in uno sono case, nell'altro
 * ritrovi — e si riparte da zero.
 */
export async function cambiaModo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Il modo lo decide chi guida.' };
  const modo = enumOpt(fd, 'modo', MODI);
  if (!modo || modo === m.modo) return {};

  await prisma.$transaction(async (tx) => {
    await tx.passeggeroMacchina.updateMany({
      where: { macchinaId: m.id },
      data: { tappaId: null },
    });
    await tx.tappaMacchina.deleteMany({ where: { macchinaId: m.id } });
    await tx.macchina.update({ where: { id: m.id }, data: { modo } });
  });
  const nome = nomeDi(m.autista);
  for (const p of m.passeggeri.filter((p) => p.stato === 'ACCETTATO')) {
    await avvisaPersona(p.userId, {
      titolo: `Viaggio per ${m.event.titolo}`,
      testo:
        modo === 'PRENDO'
          ? `${nome} passa a prenderti: digli dove.`
          : `${nome} ha cambiato: ci si trova a un punto di ritrovo.`,
      url: linkViaggio(m.eventId, m.id),
      tag: `viaggio-${m.id}`,
    }).catch(() => null);
  }
  pagina(m.eventId, m.id);
  return {
    ok:
      modo === 'PRENDO'
        ? 'Passi a prenderli: ognuno ti dirà dove.'
        : 'Punto di ritrovo: aggiungi i ritrovi.',
  };
}

/** Un passeggero su una tappa (o su nessuna, con tappaId vuoto). */
export async function spostaPasseggero(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Le tappe le decide chi guida.' };
  if (m.modo !== 'RITROVO') return { errore: 'Nel modo «passo a prenderli» la tappa è casa sua.' };
  const p = m.passeggeri.find((x) => x.userId === str(fd, 'userId') && x.stato === 'ACCETTATO');
  if (!p) return { errore: 'Non è a bordo.' };
  const tappaId = str(fd, 'tappaId') || null;
  if (tappaId && !m.tappe.some((t) => t.id === tappaId)) return { errore: 'Tappa non trovata.' };
  await prisma.passeggeroMacchina.update({ where: { id: p.id }, data: { tappaId } });
  pagina(m.eventId, m.id);
  return {};
}

/** Andata e ritorno, o sola andata: cambia i chilometri, e con loro i costi. */
export async function impostaAndataRitorno(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Lo decide chi guida.' };
  const si = str(fd, 'andataRitorno') === '1';
  await prisma.macchina.update({ where: { id: m.id }, data: { andataRitorno: si } });
  pagina(m.eventId, m.id);
  return { ok: si ? 'Andata e ritorno: i costi contano anche il ritorno.' : 'Sola andata.' };
}

/** Privata (solo chi è invitato) o visibile a chi viene all'attività. */
export async function impostaVisibilita(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Lo decide chi guida.' };
  const pubblica = str(fd, 'pubblica') === '1';
  await prisma.macchina.update({ where: { id: m.id }, data: { pubblica } });
  pagina(m.eventId, m.id);
  return {
    ok: pubblica
      ? 'Visibile: chi viene all’attività la vede e può chiederti un posto.'
      : 'Privata: la vedono solo gli invitati.',
  };
}

/**
 * Pianifica gli orari: a ritroso dall'arrivo, coi tempi di strada del percorso
 * e i minuti di margine per tappa, arrotondati ai 5 minuti. È un suggerimento:
 * ogni orario poi si cambia a mano.
 */
export async function pianificaOrari(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Gli orari li decide chi guida.' };
  if (!m.arrivoOra) return { errore: 'Prima scrivi a che ora arrivate.' };
  const minuti = Math.max(0, Math.min(60, intOpt(fd, 'minutiTappa') ?? m.minutiTappa));

  const durate = await durateTratti([
    { luogo: m.partenza, lat: m.partenzaLat, lng: m.partenzaLng },
    ...m.tappe,
    { luogo: m.arrivo, lat: m.arrivoLat, lng: m.arrivoLng },
  ]);
  if (!durate) {
    // il margine scelto si tiene comunque
    await prisma.macchina.update({ where: { id: m.id }, data: { minutiTappa: minuti } });
    return {
      errore:
        'Non trovo tutti i punti sulla mappa: controlla partenza, tappe e arrivo (usa «Cerca»), poi riprova.',
    };
  }
  const orari = orariAritroso(m.arrivoOra, durate, minuti);
  await prisma.$transaction([
    prisma.macchina.update({
      where: { id: m.id },
      data: { minutiTappa: minuti, partenzaOra: orari.partenza },
    }),
    ...m.tappe.map((t, i) =>
      prisma.tappaMacchina.update({ where: { id: t.id }, data: { ora: orari.tappe[i] } }),
    ),
  ]);
  pagina(m.eventId, m.id);
  return { ok: 'Orari pianificati: cambiali pure a mano dove serve.' };
}

/** Un orario dell'itinerario cambiato a mano: si salva da solo. */
export async function salvaOraViaggio(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'Gli orari li decide chi guida.' };
  const dove = str(fd, 'dove');
  const ora = str(fd, 'ora');
  const giorno = str(fd, 'giorno');
  const valore =
    /^\d{2}:\d{2}$/.test(ora) && /^\d{4}-\d{2}-\d{2}$/.test(giorno)
      ? new Date(`${giorno}T${ora}`)
      : null;
  if (ora && !valore) return { errore: 'Orario non valido.' };

  if (dove === 'partenza') {
    await prisma.macchina.update({ where: { id: m.id }, data: { partenzaOra: valore } });
  } else if (dove === 'arrivo') {
    await prisma.macchina.update({ where: { id: m.id }, data: { arrivoOra: valore } });
  } else {
    if (!m.tappe.some((t) => t.id === dove)) return { errore: 'Tappa non trovata.' };
    await prisma.tappaMacchina.update({ where: { id: dove }, data: { ora: valore } });
  }
  pagina(m.eventId, m.id);
  return {};
}

// ------------------------------------------------------------ la posizione di casa

/**
 * «Chi mi porta può sapere dove abito»: lo stesso consenso del profilo, dato
 * con un tocco da dove si chiede un passaggio. Chi guida le macchine su cui sono
 * (o che ho chiesto) lo viene a sapere: la mia casa entra nel suo itinerario.
 */
export async function condividiCasa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const io = await prisma.user.findUnique({
    where: { id: me.id },
    select: {
      nome: true,
      cognome: true,
      callsign: true,
      indirizzo: true,
      cap: true,
      citta: true,
      consensoIndirizzoIl: true,
    },
  });
  if (!io) return { errore: 'Utente non trovato.' };
  if (!casaDi(io)) {
    return {
      errore: 'Prima scrivi l’indirizzo di casa nel profilo: è quello che vede chi ti porta.',
    };
  }
  if (io.consensoIndirizzoIl) return { ok: 'La condividi già.' };
  await prisma.user.update({ where: { id: me.id }, data: { consensoIndirizzoIl: new Date() } });

  // chi guida le macchine su cui sono, o che ho chiesto, nei viaggi ancora aperti
  const posti = await prisma.passeggeroMacchina.findMany({
    where: {
      userId: me.id,
      stato: { in: ['ACCETTATO', 'RICHIESTO'] },
      macchina: { event: { status: 'RILASCIATA' } },
    },
    select: {
      macchina: {
        select: { id: true, eventId: true, autistaId: true, event: { select: { titolo: true } } },
      },
    },
  });
  for (const { macchina: mc } of posti) {
    await avvisaPersona(mc.autistaId, {
      titolo: `Viaggio per ${mc.event.titolo}`,
      testo: `${nomeCompleto(io)} ora condivide la posizione di casa: è nel tuo itinerario.`,
      url: linkViaggio(mc.eventId, mc.id),
      tag: `viaggio-${mc.id}`,
    }).catch(() => null);
    pagina(mc.eventId, mc.id);
  }
  const eventId = strOpt(fd, 'eventId');
  if (eventId) pagina(eventId);
  revalidatePath('/profilo');
  return { ok: 'Fatto: chi ti porta vede dove abiti.' };
}

/** Chi guida chiede a un passeggero (o a chi chiede un posto) la posizione di casa. */
export async function chiediPosizioneCasa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const { m, guida } = await miaMacchina(str(fd, 'id'));
  if (!m) return { errore: 'Macchina non trovata.' };
  if (!guida) return { errore: 'La chiede chi guida.' };
  const p = m.passeggeri.find(
    (x) => x.userId === str(fd, 'userId') && (x.stato === 'ACCETTATO' || x.stato === 'RICHIESTO'),
  );
  if (!p) return { errore: 'Non è in macchina con te.' };
  if (p.user.consensoIndirizzoIl) return { ok: 'La condivide già.' };
  await avvisaPersona(p.userId, {
    titolo: `Viaggio per ${m.event.titolo}`,
    testo: `${nomeDi(m.autista)} ti chiede la posizione di casa, per sapere dove passarti a prendere. Condividila dal viaggio.`,
    url: linkViaggio(m.eventId, m.id),
    tag: `viaggio-${m.id}`,
  }).catch(() => null);
  return { ok: `Chiesta a ${nomeDi(p.user)}: riceve una notifica.` };
}
