import type { Prisma, StatoOperatore, TipoChat, TipoMessaggioChat } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { prisma } from './db';
import { puo } from './permessi';
import { chiPuo, RUOLI_PER_PERMESSI, conPermessi } from './ruoli';
import { inSquadra, isContatto, isNuovo, STATI_SQUADRA, vedeAttivitaSquadra } from './domain';
import { comeChiamare, fmtDate, fmtDateTime } from './format';
import { filtroVisibilita } from './query';
import { stagioneAttiva } from './stagioni';
import { loRiguarda, eAperto, puoFareSondaggi, risultato } from './sondaggi';
import { collegato, dillo, haDavanti, type Novita } from './chat-vivo';
import { leggiAspetto } from './aspetto-chat';
import { avvisaChat } from './push';
import { linkVedi } from './vedi';
import { copiaAllegato, eliminaAllegato, type FileSalvato, type RegoleFile } from './storage';
import type { EventoVisto, Intesta, MessaggioVisto, PersonaChat, RigaChat, SchedaChat, SondaggioVisto } from './chat-tipi';
import type { EventoLista } from '@/components/CardEvento';

/**
 * Le chat: chi c'è dentro, cosa si vede, chi comanda.
 *
 * **Chi c'è dentro si calcola, non si salva.** Nella chat di un'attività c'è
 * chi ha risposto «ci sono» o «forse», più chi la tiene in mano; in quella
 * della rosa chi è in rosa; in quella dei nuovi chi si sta affacciando. La
 * stessa regola è scritta due volte — `filtroChat` per chiedere al database
 * «le mie», `membriDi` per «a chi lo dico» — e sono una sopra l'altra apposta:
 * cambiandone una si cambia l'altra.
 *
 * **La chat di un'attività può essere aperta**, per tipologia o per quella sola
 * (`chatAperta`): allora la legge e ci scrive chiunque veda l'attività
 * (`filtroLeggibili`, `lettoriDi`), ma non è una «sua» chat finché non partecipa
 * o non accende le notifiche (`segue`). Riservata, per chi non partecipa non esiste.
 *
 * **Chi non c'è dentro non legge, nemmeno l'admin.** L'unica cosa che arriva a
 * chi modera è la copia di un messaggio segnalato. Per questo «Vedi come» qui
 * non funziona: guardare con gli occhi di un altro vorrebbe dire leggergli la
 * posta (`chiChatta`).
 *
 * **I nuovi li vede chi ha il permesso di vederli** (`nuovi.vedi`), come nel
 * resto del gestionale: gli altri non li trovano fra le persone da scegliere e
 * nella chat dei nuovi non entrano, nemmeno se qualcuno ce li mette. Dove ci si
 * incontra lo stesso — la chat di un'attività, un gruppo — ne leggono il nome
 * ridotto («Marco R.»), come nell'elenco dei presenti.
 */

export type Io = { id: string; stato: StatoOperatore; permessi: readonly string[] };

const SENZA_CHAT: StatoOperatore[] = ['REGISTRATO', 'RIFIUTATO', 'DISABILITATO'];
const IN_ROSA: StatoOperatore[] = ['SQUADRA', 'SOSPESO'];
const NUOVI: StatoOperatore[] = ['NUOVO', 'ATTESA_COMPILAZIONE', 'ATTESA_ACCETTAZIONE'];
const GIORNI_DOPO = 30;

/** Se questa persona può usare le chat. Con «Vedi come» no: sono di un altro. */
export const chatta = (me: { stato: StatoOperatore; vistoDa?: unknown }) =>
  !me.vistoDa && !SENZA_CHAT.includes(me.stato);

/** Chi può cominciare una chat privata: in squadra. Un nuovo risponde e basta. */
export const scriveInPrivato = (me: Io) => vedeAttivitaSquadra(me.stato) && puo(me, 'chat.privata');
export const creaGruppi = (me: Io) => vedeAttivitaSquadra(me.stato) && puo(me, 'chat.gruppi');

/** Le persone che si possono scegliere per una chat: la squadra, e i nuovi per chi li vede. */
export const sceglibili = (me: Io): Prisma.UserWhereInput => ({
  stato: { in: puo(me, 'nuovi.vedi') ? [...STATI_SQUADRA, ...NUOVI] : STATI_SQUADRA },
});

/** Chi si può aggiungere alla chat dei nuovi: in squadra, e con il permesso di vederli. */
export const perChatNuovi: Prisma.UserWhereInput = {
  AND: [{ stato: { in: STATI_SQUADRA } }, chiPuo('nuovi.vedi')],
};

// ------------------------------------------------------------ chi c'è dentro

/** Le attività che chi chiede vede, con la chat aperta. */
const conChatAperta = (me: Io): Prisma.EventWhereInput => ({
  AND: [
    { OR: [{ chatAperta: true }, { chatAperta: null, tipo: { chatAperta: true } }] },
    filtroVisibilita(me.stato, false, me.id),
  ],
});

const eAperta = (c: ChatConRegole) =>
  c.tipo === 'EVENTO' && !!(c.evento?.chatAperta ?? c.evento?.tipo?.chatAperta);

/** Le mie: quelle in cui sono, e le aperte di cui ho acceso le notifiche. */
export function filtroChat(me: Io): Prisma.ChatWhereInput {
  if (SENZA_CHAT.includes(me.stato)) return { id: { in: [] } };
  return {
    OR: [filtroPartecipo(me), { evento: conChatAperta(me), membri: { some: { userId: me.id, segue: true } } }],
  };
}

/** Quelle che posso leggere: le mie, e quelle aperte delle attività che vedo. */
function filtroLeggibili(me: Io): Prisma.ChatWhereInput {
  if (SENZA_CHAT.includes(me.stato)) return { id: { in: [] } };
  return { OR: [filtroPartecipo(me), { evento: conChatAperta(me) }] };
}

function filtroPartecipo(me: Io): Prisma.ChatWhereInput {
  if (SENZA_CHAT.includes(me.stato)) return { id: { in: [] } };
  const miei = { some: { userId: me.id } };
  return {
    OR: [
      {
        membri: { some: { userId: me.id, aMano: true } },
        // messo a mano fra i nuovi, ma senza più il permesso di vederli: è fuori
        ...(puo(me, 'nuovi.vedi') ? {} : { tipo: { not: 'NUOVI' as const } }),
      },
      {
        tipo: 'EVENTO',
        evento: {
          status: { notIn: ['CREATA', 'INVITATA'] },
          OR: [
            { rsvps: { some: { userId: me.id, status: { in: ['PRESENTE', 'FORSE'] }, sospesa: false } } },
            { referenti: miei },
            { organizzatoreId: me.id },
          ],
        },
      },
      ...(vedeAttivitaSquadra(me.stato)
        ? [
            {
              tipo: 'ROSA' as const,
              OR: [
                { stagione: { memberships: { some: { userId: me.id, status: 'ATTIVA' as const } } } },
                // in rosa adesso, anche senza la pratica di iscrizione
                ...(inSquadra(me.stato) ? [{ stagione: { corrente: true } }] : []),
                // c'era mentre la stagione era in corso: la ritrova anche dopo
                { stagione: { corrente: false }, membri: miei },
              ],
            },
          ]
        : []),
      ...(isNuovo(me.stato) ? [{ tipo: 'NUOVI' as const }] : []),
    ],
  };
}

export const PERSONA = {
  id: true,
  nome: true,
  cognome: true,
  callsign: true,
  fotoPath: true,
  stato: true,
} as const;

const conRegole = {
  evento: {
    select: {
      id: true,
      titolo: true,
      inizio: true,
      fine: true,
      status: true,
      organizzatoreId: true,
      visibilita: true,
      chatAperta: true,
      tipo: { select: { chatAperta: true } },
      referenti: { select: { userId: true } },
    },
  },
  stagione: { select: { id: true, nome: true, corrente: true, chiusa: true } },
  membri: { select: { userId: true, aMano: true, admin: true, lettoIl: true, silenziata: true, segue: true } },
} satisfies Prisma.ChatInclude;

export type ChatConRegole = Prisma.ChatGetPayload<{ include: typeof conRegole }>;

/** La chat, se chi chiede la può leggere. Altrimenti nulla: non si dice che esiste. */
export async function chatMia(id: string, me: Io): Promise<ChatConRegole | null> {
  return prisma.chat.findFirst({ where: { AND: [{ id }, filtroLeggibili(me)] }, include: conRegole });
}

/** La chat com'è, senza chiedersi chi guarda: solo per chi la gestisce. */
export const chatConRegole = (id: string): Promise<ChatConRegole | null> =>
  prisma.chat.findUnique({ where: { id }, include: conRegole });

/** `conChatAperta`, vista dall'altra parte: chi può leggere questa senza esserci. */
function filtroDiPassaggio(c: ChatConRegole): Prisma.UserWhereInput {
  const e = c.evento;
  if (!e || !eAperta(c) || e.status === 'CREATA' || e.status === 'INVITATA') return { id: { in: [] } };
  return {
    OR: [
      { rsvps: { some: { eventId: e.id } } },
      ...(e.visibilita === 'TUTTI' ? [{}] : []),
      ...(e.visibilita === 'TEAM' ? [{ stato: { in: STATI_SQUADRA } }] : []),
    ],
  };
}

/** La regola di `filtroChat`, vista dall'altra parte: chi c'è in questa chat. */
function filtroMembri(c: ChatConRegole): Prisma.UserWhereInput {
  const aMano = c.membri.filter((m) => m.aMano).map((m) => m.userId);
  const regole: Prisma.UserWhereInput[] = [
    c.tipo === 'NUOVI' ? { AND: [{ id: { in: aMano } }, chiPuo('nuovi.vedi')] } : { id: { in: aMano } },
  ];
  if (c.tipo === 'EVENTO' && c.evento && c.evento.status !== 'CREATA' && c.evento.status !== 'INVITATA') {
    const inMano = [c.evento.organizzatoreId, ...c.evento.referenti.map((r) => r.userId)];
    regole.push(
      { id: { in: inMano.filter((x): x is string => !!x) } },
      {
        rsvps: {
          some: { eventId: c.evento.id, status: { in: ['PRESENTE', 'FORSE'] }, sospesa: false },
        },
      },
      { AND: [{ id: { in: c.membri.filter((m) => m.segue).map((m) => m.userId) } }, filtroDiPassaggio(c)] },
    );
  }
  if (c.tipo === 'ROSA' && c.stagione) {
    regole.push({
      stato: { in: STATI_SQUADRA },
      memberships: { some: { stagioneId: c.stagione.id, status: 'ATTIVA' } },
    });
    if (c.stagione.corrente) regole.push({ stato: { in: IN_ROSA } });
    else
      regole.push({
        stato: { in: STATI_SQUADRA },
        id: { in: c.membri.map((m) => m.userId) },
      });
  }
  if (c.tipo === 'NUOVI') regole.push({ stato: { in: NUOVI } });
  return { stato: { notIn: SENZA_CHAT }, OR: regole };
}

const personeDi = (c: ChatConRegole) =>
  prisma.user.findMany({
    where: filtroMembri(c),
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    select: { ...PERSONA, ruoli: RUOLI_PER_PERMESSI },
  });

/** Chi può avere questa chat davanti: chi c'è, e se è aperta chi vede l'attività. */
export async function lettoriDi(c: ChatConRegole): Promise<string[]> {
  const dove = eAperta(c)
    ? { stato: { notIn: SENZA_CHAT }, OR: [filtroMembri(c), filtroDiPassaggio(c)] }
    : filtroMembri(c);
  return (await prisma.user.findMany({ where: dove, select: { id: true } })).map((p) => p.id);
}

/** Se ci sono per regola o perché mi ci hanno messo, non per le notifiche accese. */
export const partecipo = async (id: string, me: Io) =>
  (await prisma.chat.count({ where: { AND: [{ id }, filtroPartecipo(me)] } })) > 0;

/** È aperta o riservata, per effetto dell'attività e della sua tipologia. */
export async function chatApertaDi(eventoId: string): Promise<boolean> {
  const e = await prisma.event.findUnique({
    where: { id: eventoId },
    select: { chatAperta: true, tipo: { select: { chatAperta: true } } },
  });
  return !!(e?.chatAperta ?? e?.tipo?.chatAperta);
}

/**
 * La chat è passata da aperta a riservata, o il contrario: lo si dice lì, perché
 * chi ha scritto sappia chi legge. Una chat ancora vuota non ha niente da dire.
 */
export async function diciSeAperta(eventoId: string, aperta: boolean) {
  const c = await prisma.chat.findFirst({
    where: { eventoId, messaggi: { some: {} } },
    include: conRegole,
  });
  if (c)
    await messaggioDiSistema(
      c,
      aperta
        ? 'La chat ora è aperta: la legge chi vede l’attività, anche i messaggi di prima'
        : 'La chat ora è riservata: la legge solo chi partecipa',
    );
}

export async function membriDi(c: ChatConRegole): Promise<string[]> {
  return (await prisma.user.findMany({ where: filtroMembri(c), select: { id: true } })).map(
    (p) => p.id,
  );
}

/**
 * Chi comanda in una chat: aggiunge, toglie, fissa, cancella i messaggi altrui.
 * In un'attività chi la tiene in mano; nei gruppi chi li amministra; in rosa e
 * nuovi chi ha il permesso, e per i nuovi serve anche poterli vedere. In una
 * privata nessuno.
 */
export function amministra(c: ChatConRegole, me: Io): boolean {
  if (!vedeAttivitaSquadra(me.stato)) return false;
  switch (c.tipo) {
    case 'PRIVATA':
      return false;
    case 'GRUPPO':
      return c.membri.some((m) => m.userId === me.id && m.aMano && m.admin);
    case 'EVENTO':
      return (
        puo(me, 'calendario.gestisci') ||
        c.evento?.organizzatoreId === me.id ||
        !!c.evento?.referenti.some((r) => r.userId === me.id)
      );
    case 'NUOVI':
      return puo(me, 'chat.squadra') && puo(me, 'nuovi.vedi');
    default:
      return puo(me, 'chat.squadra');
  }
}

/** Finita da un mese, o la stagione chiusa: si legge, non si scrive più. */
export function archiviata(c: Pick<ChatConRegole, 'tipo' | 'evento' | 'stagione'>) {
  if (c.tipo === 'EVENTO' && c.evento) {
    const fine = c.evento.fine ?? c.evento.inizio;
    return fine.getTime() + GIORNI_DOPO * 86_400_000 < Date.now();
  }
  return c.tipo === 'ROSA' && !!c.stagione?.chiusa;
}

/** Perché qui non si può scrivere, detto a chi ci prova. Nulla se si può. */
export async function chiusa(c: ChatConRegole, me: { id: string }): Promise<string | null> {
  if (archiviata(c)) {
    return c.tipo === 'EVENTO'
      ? 'Attività finita da più di un mese: la chat si legge soltanto.'
      : 'Stagione chiusa: la chat si legge soltanto.';
  }
  if (c.tipo !== 'PRIVATA') return null;
  const altro = c.membri.find((m) => m.userId !== me.id);
  const u = altro
    ? await prisma.user.findUnique({ where: { id: altro.userId }, select: { stato: true } })
    : null;
  return !u || SENZA_CHAT.includes(u.stato) ? 'Questa persona non è più nel gestionale.' : null;
}

/**
 * Fa nascere le chat che mancano: quella dei nuovi, quella della rosa, quelle
 * delle attività in cui c'è chi guarda. Si chiama aprendo l'elenco: così un
 * evento «porta con sé» la sua chat senza che nessuno la debba creare.
 */
export async function assicuraChat(me: Io) {
  const vecchio = new Date(Date.now() - GIORNI_DOPO * 86_400_000);
  const [stagione, eventi] = await Promise.all([
    stagioneAttiva(),
    prisma.event.findMany({
      where: {
        chat: null,
        status: { notIn: ['CREATA', 'INVITATA', 'ANNULLATA'] },
        AND: [
          { OR: [{ fine: { gte: vecchio } }, { fine: null, inizio: { gte: vecchio } }] },
          {
            OR: [
              { rsvps: { some: { userId: me.id, status: { in: ['PRESENTE', 'FORSE'] }, sospesa: false } } },
              { referenti: { some: { userId: me.id } } },
              { organizzatoreId: me.id },
              conChatAperta(me),
            ],
          },
        ],
      },
      select: { id: true },
    }),
  ]);
  await prisma.chat.createMany({
    data: [
      { tipo: 'NUOVI' as TipoChat, chiave: 'nuovi' },
      { tipo: 'ROSA' as TipoChat, chiave: `rosa-${stagione.id}`, stagioneId: stagione.id },
      ...eventi.map((e) => ({ tipo: 'EVENTO' as TipoChat, chiave: `evento-${e.id}`, eventoId: e.id })),
    ],
    skipDuplicates: true,
  });
}

/** Le leggibili che vale la pena mostrare: di una giornata passata, una chat vuota non mia no. */
const daOffrire = (me: Io): Prisma.ChatWhereInput => ({
  AND: [
    filtroLeggibili(me),
    {
      OR: [
        filtroChat(me),
        { messaggi: { some: {} } },
        { evento: { status: 'RILASCIATA', OR: [{ inizio: { gt: new Date() } }, { fine: { gt: new Date() } }] } },
      ],
    },
  ],
});

/** La chat di un'attività, per il pulsante nella sua scheda. Nulla per chi non la può leggere. */
export async function chatDellAttivita(
  eventoId: string,
  me: Io,
): Promise<{ id: string; nonLetti: number } | null> {
  const cerca = () =>
    prisma.chat.findFirst({ where: { AND: [{ eventoId }, daOffrire(me)] }, select: { id: true } });
  let c = await cerca();
  if (!c) {
    await assicuraChat(me);
    c = await cerca();
  }
  return c && { id: c.id, nonLetti: (await nonLetti(me, await mie(me, [c.id]))).get(c.id) ?? 0 };
}

// ---------------------------------------------------------- come si presenta

type Nominabile = {
  id: string;
  nome: string;
  cognome: string;
  callsign: string | null;
  fotoPath: string | null;
  stato: StatoOperatore;
};

/**
 * Come si legge una persona, per chi guarda. I cognomi interi sono fra
 * compagni di squadra; quello di un nuovo solo per chi può vedere i nuovi.
 */
export function personaChat(u: Nominabile, me: Io): PersonaChat {
  const intero = isContatto(u.stato) ? puo(me, 'nuovi.vedi') : vedeAttivitaSquadra(me.stato);
  const n = comeChiamare(u, { incarico: false, diSquadra: intero });
  return { id: u.id, nome: n.nome, iniziali: n.iniziali, foto: !!u.fotoPath };
}

/** Il nome scritto una volta per tutti quelli che sono dentro, nuovi compresi: il ridotto. */
export const nomePerTutti = (u: Nominabile) =>
  personaChat(u, { id: '', stato: 'NUOVO', permessi: [] }).nome;

const SPARITO: PersonaChat = { id: '', nome: 'Account eliminato', iniziali: '–', foto: false };

function titolo(c: ChatConRegole, altro: PersonaChat | null) {
  switch (c.tipo) {
    case 'PRIVATA':
      return (altro ?? SPARITO).nome;
    case 'GRUPPO':
      return c.nome ?? 'Gruppo';
    case 'EVENTO':
      return c.evento?.titolo ?? 'Attività';
    case 'ROSA':
      return `Rosa ${c.stagione?.nome ?? ''}`.trim();
    default:
      return 'Nuovi';
  }
}

const sottotitolo = (c: ChatConRegole) =>
  c.tipo === 'EVENTO' && c.evento ? fmtDate(c.evento.inizio) : null;

/** Un messaggio in una riga: l'elenco, la citazione, la notifica. */
export function inBreve(m: {
  tipo: TipoMessaggioChat;
  testo: string | null;
  eliminatoIl: Date | null;
  fileName?: string | null;
  sondaggio?: { domanda: string; chatId: string | null } | null;
}): string {
  if (m.eliminatoIl) return 'Messaggio eliminato';
  const t = m.testo?.replace(/\s+/g, ' ').slice(0, 140) ?? '';
  switch (m.tipo) {
    case 'FOTO':
      return t ? `📷 ${t}` : '📷 Foto';
    case 'GIF':
      return 'GIF';
    case 'VOCALE':
      return '🎤 Messaggio vocale';
    case 'DOCUMENTO':
      return `📎 ${m.fileName ?? 'Documento'}`;
    case 'SONDAGGIO':
      // di uno della squadra la domanda no: in chat c'è chi non lo può vedere
      return `📊 ${m.sondaggio?.chatId ? m.sondaggio.domanda : 'Sondaggio'}`;
    case 'POSIZIONE':
      return '📍 Posizione';
    // il titolo no: fra chi legge c'è chi l'attività non la può vedere
    case 'EVENTO':
      return '📅 Attività';
    default:
      return t;
  }
}

const RIGA_BREVE = {
  id: true,
  tipo: true,
  testo: true,
  eliminatoIl: true,
  fileName: true,
  creatoIl: true,
  autoreId: true,
  autore: { select: PERSONA },
  sondaggio: { select: { domanda: true, chatId: true } },
} as const;

/** Fra queste, le mie: in una aperta che non seguo non c'è niente «da leggere». */
const mie = async (me: Io, ids: string[]) =>
  (await prisma.chat.findMany({ where: { AND: [{ id: { in: ids } }, filtroChat(me)] }, select: { id: true } })).map(
    (c) => c.id,
  );

/** Quanti messaggi non letti ho, chat per chat. */
async function nonLetti(me: Io, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const righe = await prisma.$queryRaw<{ chatId: string; n: bigint }[]>`
    SELECT m."chatId", COUNT(*) AS n
    FROM "MessaggioChat" m
    LEFT JOIN "MembroChat" s ON s."chatId" = m."chatId" AND s."userId" = ${me.id}
    WHERE m."chatId" = ANY(${ids})
      AND m."autoreId" IS NOT NULL AND m."autoreId" <> ${me.id}
      AND m."tipo" <> 'SISTEMA' AND m."eliminatoIl" IS NULL
      AND (s."lettoIl" IS NULL OR m."creatoIl" > s."lettoIl")
    GROUP BY m."chatId"`;
  return new Map(righe.map((r) => [r.chatId, Number(r.n)]));
}

/**
 * Le attività di un elenco con la loro chat accanto, per il pulsante sulla
 * card. Ce l'ha solo quella che chi guarda può leggere.
 */
export async function conChat(
  lista: EventoLista[],
  me: Io & { vistoDa?: unknown },
): Promise<EventoLista[]> {
  if (lista.length === 0 || !chatta(me)) return lista;
  await assicuraChat(me);
  const chat = await prisma.chat.findMany({
    where: { AND: [{ eventoId: { in: lista.map((e) => e.id) } }, daOffrire(me)] },
    select: { id: true, eventoId: true },
  });
  const conti = await nonLetti(
    me,
    await mie(
      me,
      chat.map((c) => c.id),
    ),
  );
  const di = new Map(chat.map((c) => [c.eventoId, { id: c.id, nonLetti: conti.get(c.id) ?? 0 }]));
  return lista.map((e) => ({ ...e, chat: di.get(e.id) ?? null }));
}

/** Le private ancora vuote le vede solo chi le ha aperte: all'altro non è arrivato niente. */
const daMostrare = (me: Io): Prisma.ChatWhereInput => ({
  AND: [
    filtroChat(me),
    { OR: [{ tipo: { not: 'PRIVATA' } }, { creataDaId: me.id }, { messaggi: { some: {} } }] },
  ],
});

export async function elencoChat(me: Io): Promise<RigaChat[]> {
  const chat = await prisma.chat.findMany({
    where: daMostrare(me),
    orderBy: { ultimoIl: 'desc' },
    include: {
      ...conRegole,
      messaggi: { orderBy: [{ creatoIl: 'desc' }, { id: 'desc' }], take: 1, select: RIGA_BREVE },
    },
  });
  const altriId = chat
    .filter((c) => c.tipo === 'PRIVATA')
    .map((c) => c.membri.find((m) => m.userId !== me.id)?.userId)
    .filter((x): x is string => !!x);
  const [conti, altri] = await Promise.all([
    nonLetti(
      me,
      chat.map((c) => c.id),
    ),
    prisma.user.findMany({ where: { id: { in: altriId } }, select: PERSONA }),
  ]);
  return chat.map((c) => {
    const altroId = c.membri.find((m) => m.userId !== me.id)?.userId;
    const u = c.tipo === 'PRIVATA' ? altri.find((a) => a.id === altroId) : undefined;
    const persona = u ? personaChat(u, me) : null;
    const m = c.messaggi[0];
    return {
      id: c.id,
      tipo: c.tipo,
      nome: titolo(c, persona),
      persona,
      sotto: sottotitolo(c),
      ultimo: m
        ? {
            testo: inBreve(m),
            chi: m.autore && m.tipo !== 'SISTEMA' ? personaChat(m.autore, me).nome : null,
            mio: m.autoreId === me.id,
            quando: m.creatoIl.toISOString(),
          }
        : null,
      ultimoIl: c.ultimoIl.toISOString(),
      nonLetti: conti.get(c.id) ?? 0,
      silenziata: !!c.membri.find((x) => x.userId === me.id)?.silenziata,
      archiviata: archiviata(c),
    };
  });
}

/**
 * La scheda di una persona dentro le chat. Si apre di chi si potrebbe scegliere
 * e di chi si incontra in una chat; di chiunque altro non si dice nemmeno che
 * esiste. Le chat in comune sono le mie in cui c'è anche lei, mai le sue.
 */
export async function schedaChat(id: string, me: Io): Promise<SchedaChat | null> {
  const u = await prisma.user.findUnique({
    where: { id },
    select: { ...PERSONA, telefono: true, email: true, frase: true, copertinaPath: true, ruoli: RUOLI_PER_PERMESSI },
  });
  if (!u) return null;
  const [insieme, sceglibile] = await Promise.all([
    prisma.chat.findMany({
      where: { AND: [{ OR: [daMostrare(me), { evento: conChatAperta(me) }] }, filtroChat(conPermessi(u))] },
      orderBy: { ultimoIl: 'desc' },
      include: conRegole,
    }),
    prisma.user.count({ where: { AND: [{ id }, sceglibili(me)] } }),
  ]);
  if (id !== me.id && insieme.length === 0 && (!sceglibile || !vedeAttivitaSquadra(me.stato))) return null;
  const persona = personaChat(u, me);
  const compagni = vedeAttivitaSquadra(me.stato) && vedeAttivitaSquadra(u.stato);
  const cognomi = compagni || (isContatto(u.stato) && puo(me, 'nuovi.vedi'));
  const intero = `${u.nome} ${u.cognome}`.trim();
  return {
    ...persona,
    intero: cognomi && intero !== persona.nome ? intero : null,
    collegato: collegato(u.id),
    nuovo: isNuovo(u.stato),
    io: u.id === me.id,
    telefono: compagni ? u.telefono : null,
    email: compagni ? u.email : null,
    frase: compagni ? u.frase : null,
    profilo: compagni ? `/operatori/${u.id}` : null,
    copertina:
      compagni && u.copertinaPath
        ? `/api/foto/${u.id}?copertina=${u.copertinaPath.replace(/^.*\//, '').slice(0, 8)}`
        : null,
    comuni: insieme
      .filter((c) => c.tipo !== 'PRIVATA')
      .map((c) => ({ id: c.id, tipo: c.tipo, nome: titolo(c, null), sotto: sottotitolo(c) })),
  };
}

/** In quante chat c'è qualcosa da leggere: il numero del menu. Le silenziate non contano. */
export async function chatDaLeggere(me: Io & { vistoDa?: unknown }): Promise<number> {
  if (!chatta(me)) return 0;
  const chat = await prisma.chat.findMany({
    where: {
      AND: [daMostrare(me), { NOT: { membri: { some: { userId: me.id, silenziata: true } } } }],
    },
    select: { id: true },
  });
  return (
    await nonLetti(
      me,
      chat.map((c) => c.id),
    )
  ).size;
}

export async function intestaChat(c: ChatConRegole, me: Io): Promise<Intesta> {
  const altroId = c.tipo === 'PRIVATA' ? c.membri.find((m) => m.userId !== me.id)?.userId : null;
  const [persone, altro, perche, fissato, gif, dentro, io, qui] = await Promise.all([
    personeDi(c),
    altroId ? prisma.user.findUnique({ where: { id: altroId }, select: PERSONA }) : null,
    chiusa(c, me),
    c.fissatoId
      ? prisma.messaggioChat.findUnique({ where: { id: c.fissatoId }, select: RIGA_BREVE })
      : null,
    prisma.chiaveGif.count(),
    partecipo(c.id, me),
    prisma.user.findUnique({ where: { id: me.id }, select: { aspettoChat: true } }),
    prisma.membroChat.findUnique({
      where: { chatId_userId: { chatId: c.id, userId: me.id } },
      select: { aspetto: true },
    }),
  ]);
  const persona = altro ? personaChat(altro, me) : null;
  const amministro = amministra(c, me);
  const mia = c.membri.find((m) => m.userId === me.id);
  return {
    id: c.id,
    tipo: c.tipo,
    nome: titolo(c, persona),
    persona,
    sotto: sottotitolo(c),
    eventoId: c.eventoId,
    membri: persone.map((p) => {
      const riga = c.membri.find((m) => m.userId === p.id);
      return {
        ...personaChat(p, me),
        nuovo: isNuovo(p.stato),
        admin: amministra(c, conPermessi(p)),
        aMano: !!riga?.aMano,
        collegato: collegato(p.id),
        lettoIl: riga?.lettoIl?.toISOString() ?? null,
        io: p.id === me.id,
      };
    }),
    amministro,
    aggiungo: amministro && c.tipo !== 'PRIVATA',
    // di passaggio in una aperta, finché non le accende
    silenziata: dentro ? !!mia?.silenziata : !mia?.segue,
    partecipo: dentro,
    aperta: eAperta(c),
    letto: mia?.lettoIl?.toISOString() ?? null,
    aspetto: { tutte: leggiAspetto(io?.aspettoChat), questa: leggiAspetto(qui?.aspetto) },
    chiusa: perche,
    fissato:
      fissato && !fissato.eliminatoIl
        ? {
            id: fissato.id,
            testo: inBreve(fissato),
            chi: fissato.autore ? personaChat(fissato.autore, me).nome : null,
          }
        : null,
    gif: gif > 0,
    sondaggiSquadra: puoFareSondaggi(me),
  };
}

// ---------------------------------------------------------------- messaggi

const includiMessaggio = {
  autore: { select: PERSONA },
  rispostaA: { select: RIGA_BREVE },
  allegato: { select: { id: true, titolo: true, fileName: true, fileSize: true, mimeType: true } },
  reazioni: { include: { utente: { select: PERSONA } } },
  evento: {
    select: {
      id: true,
      titolo: true,
      inizio: true,
      fine: true,
      status: true,
      visibilita: true,
      luogo: true,
      field: { select: { nome: true } },
      rsvps: { select: { userId: true, status: true, sospesa: true } },
    },
  },
  sondaggio: {
    include: {
      opzioni: {
        orderBy: { ordine: 'asc' as const },
        include: {
          propostaDa: { select: PERSONA },
          voti: { select: { userId: true, utente: { select: PERSONA } } },
        },
      },
    },
  },
} satisfies Prisma.MessaggioChatInclude;

type MessaggioIntero = Prisma.MessaggioChatGetPayload<{ include: typeof includiMessaggio }>;

/** Uno della squadra mandato qui non si apre a chi non lo vedrebbe nella pagina Sondaggi. */
function vistoSondaggio(s: NonNullable<MessaggioIntero['sondaggio']>, me: Io): SondaggioVisto | null {
  const perMe = !!s.chatId || loRiguarda(s.destinatari, me.stato);
  if (!perMe && !puoFareSondaggi(me) && s.creatoDaId !== me.id) return null;
  const aperto = eAperto(s);
  const { vincitrice } = risultato(s.opzioni);
  // i nomi, come nella sua pagina: in una chat a tutti, altrove a chi li fa o a cose finite
  const nomi = !s.segreto && (!!s.chatId || !aperto || puoFareSondaggi(me));
  return {
    id: s.id,
    domanda: s.domanda,
    dettaglio: s.dettaglio,
    copertina: s.copertinaPath ? `/api/sondaggi/copertina/${s.id}` : null,
    diChat: !!s.chatId,
    scadeIl: s.scadeIl?.toISOString() ?? null,
    proposte: s.proposteAperte && perMe,
    multipla: s.sceltaMultipla,
    segreto: s.segreto,
    aperto,
    votanti: new Set(s.opzioni.flatMap((o) => o.voti.map((v) => v.userId))).size,
    soloOsservo: !perMe,
    miei: s.opzioni.filter((o) => o.voti.some((v) => v.userId === me.id)).map((o) => o.id),
    opzioni: s.opzioni.map((o) => ({
      id: o.id,
      testo: o.quando ? fmtDateTime(o.quando) : o.testo,
      voti: o.voti.length,
      vince: vincitrice === o.id,
      chi: nomi ? o.voti.map((v) => personaChat(v.utente, me).nome) : null,
      proposta: o.propostaDa && !s.segreto ? personaChat(o.propostaDa, me).nome : null,
    })),
  };
}

/** La stessa regola di `filtroVisibilita`: mandarla in chat non apre l'attività a chi non la vede. */
function vistoEvento(e: NonNullable<MessaggioIntero['evento']>, me: Io): EventoVisto | null {
  const mia = e.rsvps.find((r) => r.userId === me.id);
  const aperta = e.visibilita === 'TUTTI' || (e.visibilita === 'TEAM' && vedeAttivitaSquadra(me.stato));
  const bozza = e.status === 'CREATA' || e.status === 'INVITATA';
  if (!puo(me, 'calendario.bozze') && (bozza || !(aperta || mia))) return null;
  const conta = (s: string) => e.rsvps.filter((r) => r.status === s && !r.sospesa).length;
  return {
    id: e.id,
    titolo: e.titolo,
    quando: fmtDateTime(e.inizio),
    dove: e.field?.nome ?? e.luogo,
    mio: mia && !mia.sospesa ? mia.status : null,
    presenti: conta('PRESENTE'),
    forse: conta('FORSE'),
    aperto: !bozza && !['ANNULLATA', 'CONCLUSA'].includes(e.status) && (e.fine ?? e.inizio) > new Date(),
    annullato: e.status === 'ANNULLATA',
  };
}

export function vistoMessaggio(m: MessaggioIntero, me: Io): MessaggioVisto {
  const via = !!m.eliminatoIl;
  // il documento di un'attività si apre come dalla sua scheda
  const url = m.allegato ? `/api/allegati/${m.allegato.id}` : `/api/chat/file/${m.id}`;
  const conFile = !via && (m.filePath || m.allegato);
  const nome = m.allegato?.fileName ?? m.fileName ?? 'file';
  const reazioni = new Map<string, { emoji: string; chi: string[]; mia: boolean }>();
  for (const r of m.reazioni) {
    const x = reazioni.get(r.emoji) ?? { emoji: r.emoji, chi: [], mia: false };
    x.chi.push(personaChat(r.utente, me).nome);
    x.mia ||= r.userId === me.id;
    reazioni.set(r.emoji, x);
  }
  return {
    id: m.id,
    tipo: m.tipo,
    autore: m.autore ? personaChat(m.autore, me) : null,
    mio: m.autoreId === me.id,
    testo: via ? null : m.testo,
    creatoIl: m.creatoIl.toISOString(),
    modificato: !!m.modificatoIl,
    eliminato: via,
    risposta: m.rispostaA
      ? {
          id: m.rispostaA.id,
          chi: m.rispostaA.autore ? personaChat(m.rispostaA.autore, me).nome : null,
          testo: inBreve(m.rispostaA),
        }
      : null,
    file: conFile
      ? {
          // i documenti nel visore, dentro l'app: una pagina nuova sul telefono la chiude
          url: m.tipo === 'DOCUMENTO' ? linkDocumento(url, nome) : url,
          grezzo: `${url}?scarica=1`,
          nome,
          peso: m.allegato?.fileSize ?? m.fileSize ?? 0,
          tipo: m.allegato?.mimeType ?? m.mimeType ?? '',
        }
      : null,
    larghezza: m.larghezza,
    altezza: m.altezza,
    durata: m.durata,
    gif: via ? null : m.gifUrl,
    sondaggio: !via && m.sondaggio ? vistoSondaggio(m.sondaggio, me) : null,
    posizione: !via && m.lat !== null && m.lng !== null ? { lat: m.lat, lng: m.lng } : null,
    evento: !via && m.evento ? vistoEvento(m.evento, me) : null,
    inoltrato: m.inoltrato && !via,
    reazioni: via ? [] : [...reazioni.values()],
  };
}

/** PDF e testi si leggono nel visore; Word ed Excel si scaricano. */
export const linkDocumento = (url: string, nome: string, titoloSuo = nome) =>
  /\.(pdf|txt|md|html?|markdown)$/i.test(nome) ? linkVedi(url, titoloSuo) : `${url}?scarica=1`;

const QUANTI = 40;

/** Un pezzo di conversazione: gli ultimi, quelli prima di uno, o uno solo. */
export async function leggiMessaggi(
  c: { id: string },
  me: Io,
  { prima, solo, fino }: { prima?: string | null; solo?: string | null; fino?: string | null } = {},
) {
  if (solo) {
    const m = await prisma.messaggioChat.findFirst({
      where: { id: solo, chatId: c.id },
      include: includiMessaggio,
    });
    return { messaggi: m ? [vistoMessaggio(m, me)] : [], altri: false };
  }
  // `fino`: dal fondo fino a quel messaggio compreso, per saltare a una citazione
  const arrivo = fino
    ? await prisma.messaggioChat.findFirst({
        where: { id: fino, chatId: c.id },
        select: { creatoIl: true },
      })
    : null;
  const ancora = prima
    ? await prisma.messaggioChat.findFirst({
        where: { id: prima, chatId: c.id },
        select: { id: true },
      })
    : null;
  if (prima && !ancora) return { messaggi: [], altri: false };
  const quanti = arrivo
    ? Math.min(
        1000,
        QUANTI +
          (await prisma.messaggioChat.count({
            where: { chatId: c.id, creatoIl: { gte: arrivo.creatoIl } },
          })),
      )
    : QUANTI;
  const righe = await prisma.messaggioChat.findMany({
    where: { chatId: c.id },
    orderBy: [{ creatoIl: 'desc' }, { id: 'desc' }],
    take: quanti + 1,
    ...(ancora ? { cursor: { id: ancora.id }, skip: 1 } : {}),
    include: includiMessaggio,
  });
  return {
    messaggi: righe
      .slice(0, quanti)
      .reverse()
      .map((m) => vistoMessaggio(m, me)),
    altri: righe.length > quanti,
  };
}

/** I sondaggi a cui si può arrivare: quelli della squadra, e quelli nati nelle mie chat. */
export const filtroSondaggi = (me: Io & { vistoDa?: unknown }): Prisma.SondaggioWhereInput =>
  chatta(me) ? { OR: [{ chatId: null }, { chat: filtroChat(me) }] } : { chatId: null };

/** Un sondaggio è cambiato: lo si dice alle chat che lo mostrano. */
export async function dilloDelSondaggio(id: string) {
  const m = await prisma.messaggioChat.findMany({ where: { sondaggioId: id }, select: { id: true } });
  await dilloDeiMessaggi(m.map((x) => x.id));
}

export async function dilloDeiMessaggi(ids: string[]) {
  const righe = await prisma.messaggioChat.findMany({
    where: { id: { in: ids } },
    select: { id: true, chat: { include: conRegole } },
  });
  for (const m of righe) await dilloAllaChat(m.chat, { tipo: 'messaggio', chatId: m.chat.id, id: m.id });
}

/** Dice a chi è nella chat che è successo qualcosa. */
export async function dilloAllaChat(c: ChatConRegole, n: Novita, extra: string[] = []) {
  dillo([...(await lettoriDi(c)), ...extra], n);
}

/** «Marco ha aggiunto Anna». */
export async function messaggioDiSistema(c: ChatConRegole, testo: string) {
  const m = await prisma.messaggioChat.create({
    data: { chatId: c.id, tipo: 'SISTEMA', testo },
  });
  await dilloAllaChat(c, { tipo: 'messaggio', chatId: c.id, id: m.id });
  await dilloAllaChat(c, { tipo: 'chat', chatId: c.id });
}

/**
 * Un messaggio nuovo: si scrive, si dice a chi è collegato, e agli altri
 * arriva la notifica. Non a chi ha la chat davanti né a chi l'ha silenziata.
 */
export async function mandaMessaggio(
  c: ChatConRegole,
  me: Io,
  dati: Omit<Prisma.MessaggioChatUncheckedCreateInput, 'chatId' | 'autoreId'>,
): Promise<MessaggioVisto> {
  const m = await prisma.messaggioChat.create({
    data: { ...dati, chatId: c.id, autoreId: me.id },
    include: includiMessaggio,
  });
  await Promise.all([
    prisma.chat.update({ where: { id: c.id }, data: { ultimoIl: m.creatoIl } }),
    // chi scrive ha letto
    prisma.membroChat.upsert({
      where: { chatId_userId: { chatId: c.id, userId: me.id } },
      create: { chatId: c.id, userId: me.id, lettoIl: m.creatoIl },
      update: { lettoIl: m.creatoIl },
    }),
  ]);

  const [persone, lettori] = await Promise.all([personeDi(c), lettoriDi(c)]);
  dillo(lettori, { tipo: 'messaggio', chatId: c.id, id: m.id, nuovo: true });

  const zitte = new Set(c.membri.filter((x) => x.silenziata).map((x) => x.userId));
  const breve = inBreve(m);
  // non si aspetta: chi scrive non deve guardare la rotella per il telefono degli altri
  void Promise.all(
    persone
      .filter((p) => p.id !== me.id && !zitte.has(p.id) && !haDavanti(p.id, c.id))
      .map((p) => {
        const chi = m.autore ? personaChat(m.autore, conPermessi(p)).nome : '';
        return avvisaChat(p.id, {
          titolo: c.tipo === 'PRIVATA' ? chi : titolo(c, null),
          testo: c.tipo === 'PRIVATA' ? breve : `${chi}: ${breve}`,
          url: `/chat/${c.id}`,
          tag: `chat-${c.id}`,
        });
      }),
  ).catch((e) => console.error('[chat]', e));

  return vistoMessaggio(m, me);
}

/**
 * Un documento. Nella chat di un'attività è dell'attività: sta fra i suoi
 * allegati, e il messaggio lo indica. Alle squadre ospiti non si vede finché
 * chi la tiene in mano non mette la spunta.
 */
export async function mandaDocumento(
  c: ChatConRegole,
  me: Io,
  f: FileSalvato,
  base: Pick<Prisma.MessaggioChatUncheckedCreateInput, 'rispostaAId' | 'testo' | 'inoltrato'>,
) {
  if (!c.eventoId) return mandaMessaggio(c, me, { ...base, ...f, tipo: 'DOCUMENTO' });
  const ultimi = await prisma.allegatoEvento.aggregate({
    where: { eventId: c.eventoId },
    _max: { ordine: true },
  });
  const allegato = await prisma.allegatoEvento.create({
    data: {
      eventId: c.eventoId,
      titolo: f.fileName.replace(/\.[^.]+$/, '').slice(0, 120) || 'Documento',
      pubblico: false,
      ordine: (ultimi._max.ordine ?? -1) + 1,
      caricatoDaId: me.id,
      ...f,
    },
  });
  revalidatePath(`/calendario/${c.eventoId}`);
  const { fileName, fileSize, mimeType } = f;
  return mandaMessaggio(c, me, {
    ...base,
    tipo: 'DOCUMENTO',
    fileName,
    fileSize,
    mimeType,
    allegatoId: allegato.id,
  });
}

/** Dove stanno i documenti di una chat. */
export const cartellaDocumenti = (c: { eventoId: string | null }) => (c.eventoId ? 'allegati' : 'chat');

/**
 * Lo stesso messaggio in un'altra chat. I file si copiano: togliendolo da una,
 * nell'altra resta. I sondaggi no: votano quelli della chat in cui sono nati.
 */
export async function inoltra(id: string, c: ChatConRegole, me: Io) {
  const m = await prisma.messaggioChat.findUnique({ where: { id }, include: { allegato: true } });
  if (!m || m.eliminatoIl || m.tipo === 'SONDAGGIO' || m.tipo === 'SISTEMA') return null;
  const base = { testo: m.testo, inoltrato: true };
  if (m.tipo === 'DOCUMENTO' || m.tipo === 'FOTO' || m.tipo === 'VOCALE') {
    const da = m.allegato ?? m;
    if (!da.filePath) return null;
    const documento = m.tipo === 'DOCUMENTO';
    const f = {
      filePath: await copiaAllegato(da.filePath, documento ? cartellaDocumenti(c) : 'chat'),
      fileName: da.fileName ?? 'file',
      mimeType: da.mimeType ?? 'application/octet-stream',
      fileSize: da.fileSize ?? 0,
    };
    if (documento) return mandaDocumento(c, me, f, base);
    const { larghezza, altezza, durata } = m;
    return mandaMessaggio(c, me, { ...base, ...f, tipo: m.tipo, larghezza, altezza, durata });
  }
  const { tipo, gifUrl, larghezza, altezza, lat, lng, eventoId } = m;
  return mandaMessaggio(c, me, { ...base, tipo, gifUrl, larghezza, altezza, lat, lng, eventoId });
}

/**
 * Toglie un messaggio: resta il posto, «Messaggio eliminato», ma quello che
 * c'era dentro se ne va davvero — testo, file, reazioni, e il sondaggio se era
 * nato qui. Un documento mandato nella chat di un'attività esce anche dai suoi
 * allegati, se ci era arrivato da questo messaggio.
 */
export async function eliminaMessaggio(id: string) {
  const m = await prisma.messaggioChat.findUnique({
    where: { id },
    include: {
      allegato: { select: { id: true, filePath: true, eventId: true } },
      sondaggio: { select: { id: true, chatId: true, copertinaPath: true } },
    },
  });
  if (!m || m.eliminatoIl) return;
  await prisma.$transaction([
    prisma.reazioneChat.deleteMany({ where: { messaggioId: id } }),
    prisma.chat.updateMany({ where: { fissatoId: id }, data: { fissatoId: null } }),
    prisma.messaggioChat.update({
      where: { id },
      data: {
        eliminatoIl: new Date(),
        testo: null,
        filePath: null,
        fileName: null,
        mimeType: null,
        fileSize: null,
        gifUrl: null,
        durata: null,
        allegatoId: null,
        sondaggioId: null,
        eventoId: null,
        lat: null,
        lng: null,
      },
    }),
    ...(m.allegato ? [prisma.allegatoEvento.delete({ where: { id: m.allegato.id } })] : []),
    ...(m.sondaggio?.chatId ? [prisma.sondaggio.delete({ where: { id: m.sondaggio.id } })] : []),
  ]);
  if (m.filePath) await eliminaAllegato(m.filePath);
  if (m.sondaggio?.chatId && m.sondaggio.copertinaPath) await eliminaAllegato(m.sondaggio.copertinaPath);
  if (m.allegato) {
    await eliminaAllegato(m.allegato.filePath);
    revalidatePath(`/calendario/${m.allegato.eventId}`);
  }
}

/** Via dal disco i file di queste chat, o di questa persona: prima di cancellare le righe. */
export async function togliFileChat(where: Prisma.MessaggioChatWhereInput) {
  const righe = await prisma.messaggioChat.findMany({
    where: { AND: [where, { filePath: { not: null } }] },
    select: { filePath: true },
  });
  for (const r of righe) if (r.filePath) await eliminaAllegato(r.filePath);
  const copertine = await prisma.sondaggio.findMany({
    where: { chatId: { not: null }, copertinaPath: { not: null }, messaggiChat: { some: where } },
    select: { copertinaPath: true },
  });
  for (const s of copertine) if (s.copertinaPath) await eliminaAllegato(s.copertinaPath);
}

// --------------------------------------------------------------------- file

const regole = (formati: Record<string, string>, mega: number, spiegazione: string): RegoleFile => ({
  estensioni: Object.keys(formati),
  tipoDa: (e) => formati[e] ?? 'application/octet-stream',
  estensioneDa: (t) => Object.entries(formati).find(([, v]) => v === t.split(';')[0])?.[0] ?? null,
  maxBytes: mega * 1024 * 1024,
  spiegazione,
});

export const REGOLE_FOTO_CHAT = regole(
  {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  },
  15,
  'La foto dev’essere JPG, PNG, WEBP o GIF.',
);

export const REGOLE_VOCALE = regole(
  { '.m4a': 'audio/mp4', '.webm': 'audio/webm', '.ogg': 'audio/ogg' },
  15,
  'Questo telefono registra in un formato che non si può mandare.',
);

/** Niente HTML: qui allega chiunque, e una pagina è codice servito dal nostro indirizzo. */
export const REGOLE_DOCUMENTO_CHAT = regole(
  {
    '.pdf': 'application/pdf',
    '.md': 'text/markdown; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.zip': 'application/zip',
    // mappe e tracce (ATAK, Google Earth, GPS): sono XML o archivi, e si danno
    // solo da scaricare, mai da aprire nel browser
    '.dpk': 'application/octet-stream',
    '.kml': 'application/octet-stream',
    '.kmz': 'application/octet-stream',
    '.gpx': 'application/octet-stream',
  },
  20,
  'Si allegano PDF, testo, Word, Excel, PowerPoint, ZIP e mappe (KML, KMZ, GPX). Le foto si mandano come foto.',
);
