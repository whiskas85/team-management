'use server';

import { Prisma } from '@prisma/client';
import { leggiAspetto, type Aspetto } from '@/lib/aspetto-chat';
import { prisma } from '@/lib/db';
import { getCurrentUser, requireUser, type SessionUser } from '@/lib/auth';
import {
  amministra,
  chatConRegole,
  chatMia,
  chatta,
  creaGruppi,
  dilloAllaChat,
  membriDi,
  messaggioDiSistema,
  nomePerTutti as nomeDi,
  perChatNuovi,
  sceglibili,
  scriveInPrivato,
  togliFileChat,
  type ChatConRegole,
} from '@/lib/chat';
import { dillo } from '@/lib/chat-vivo';
import { vedeAttivitaSquadra } from '@/lib/domain';
import { str, type StatoForm } from '@/lib/form';
import { cercaGif } from '@/lib/gif';
import { puo } from '@/lib/permessi';
import { cifra } from '@/lib/segreti';

/** Le chat e chi c'è dentro: aprirne una, fare un gruppo, aggiungere, togliere. */

export type EsitoChat = { id?: string; ok?: true; errore?: string };

const NON_SI_PUO = { errore: 'Questo lo fa chi amministra la chat.' };
const PERSONA = {
  id: true,
  nome: true,
  cognome: true,
  callsign: true,
  fotoPath: true,
  stato: true,
} as const;

async function io(): Promise<SessionUser | null> {
  const me = await getCurrentUser();
  return me && chatta(me) ? me : null;
}

/** Chi, fra questi, può mettere in una chat chi chiede: i nuovi solo se li può vedere. */
const persone = (me: SessionUser, ids: unknown) =>
  prisma.user.findMany({
    where: {
      id: { in: Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [] },
      ...sceglibili(me),
    },
    select: PERSONA,
  });

/** La chat che si può gestire: una in cui comando, o quelle di squadra anche da fuori. */
async function gestibile(id: string, me: SessionUser): Promise<ChatConRegole | null> {
  const c = await chatMia(id, me);
  if (c) return amministra(c, me) ? c : null;
  const fuori = await chatConRegole(id);
  return fuori && (fuori.tipo === 'ROSA' || fuori.tipo === 'NUOVI') && amministra(fuori, me)
    ? fuori
    : null;
}

export async function apriPrivata(userId: string): Promise<EsitoChat> {
  const me = await io();
  if (!me) return { errore: 'Accesso scaduto: rientra.' };
  const [a, b] = [me.id, String(userId)].sort();
  const chiave = `coppia-${a}-${b}`;
  const gia = await prisma.chat.findUnique({
    where: { chiave },
    select: { id: true, creataDaId: true, _count: { select: { messaggi: true } } },
  });
  // una che va avanti la riapre chi c'è dentro; cominciarne una no
  if (gia && gia._count.messaggi > 0) return { id: gia.id };
  if (!scriveInPrivato(me)) return { errore: 'Puoi rispondere a chi ti scrive, non cominciare tu.' };
  const [altro] = await persone(me, [userId]);
  if (!altro || altro.id === me.id) return { errore: 'Persona non trovata.' };
  const c = await prisma.chat.upsert({
    where: { chiave },
    create: {
      tipo: 'PRIVATA',
      chiave,
      creataDaId: me.id,
      membri: { create: [me.id, altro.id].map((userId) => ({ userId, aMano: true })) },
    },
    // vuota, aperta dall'altro e mai usata: adesso la vede anche chi la riapre
    update: { creataDaId: me.id },
  });
  return { id: c.id };
}

export async function creaGruppo(nome: string, ids: string[]): Promise<EsitoChat> {
  const me = await io();
  if (!me) return { errore: 'Accesso scaduto: rientra.' };
  if (!creaGruppi(me)) return { errore: 'I gruppi li crea chi è in squadra.' };
  const pulito = String(nome ?? '').trim().slice(0, 60);
  if (!pulito) return { errore: 'Dai un nome al gruppo.' };
  const chi = (await persone(me, ids)).filter((p) => p.id !== me.id);
  if (chi.length === 0) return { errore: 'Scegli almeno una persona.' };
  const c = await prisma.chat.create({
    data: {
      tipo: 'GRUPPO',
      nome: pulito,
      creataDaId: me.id,
      membri: {
        create: [
          { userId: me.id, aMano: true, admin: true },
          ...chi.map((p) => ({ userId: p.id, aMano: true })),
        ],
      },
    },
  });
  const intera = await chatConRegole(c.id);
  if (intera)
    await messaggioDiSistema(intera, `${nomeDi({ ...me, fotoPath: null })} ha creato il gruppo`);
  return { id: c.id };
}

export async function rinominaGruppo(id: string, nome: string): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await gestibile(id, me));
  if (!me || !c || c.tipo !== 'GRUPPO') return NON_SI_PUO;
  const pulito = String(nome ?? '').trim().slice(0, 60);
  if (!pulito) return { errore: 'Dai un nome al gruppo.' };
  if (pulito !== c.nome) {
    await prisma.chat.update({ where: { id }, data: { nome: pulito } });
    await messaggioDiSistema(c, `Il gruppo ora si chiama «${pulito}»`);
  }
  return { ok: true };
}

export async function aggiungiPersone(id: string, ids: string[]): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await gestibile(id, me));
  if (!me || !c || c.tipo === 'PRIVATA') return NON_SI_PUO;
  const dentro = new Set(await membriDi(c));
  const scelte = (await persone(me, ids)).filter((p) => !dentro.has(p.id));
  if (scelte.length === 0) return { errore: 'Scegli almeno una persona.' };
  const nuove =
    c.tipo === 'NUOVI'
      ? await prisma.user.findMany({
          where: { AND: [{ id: { in: scelte.map((p) => p.id) } }, perChatNuovi] },
          select: PERSONA,
        })
      : scelte;
  if (nuove.length < scelte.length)
    return { errore: 'Nella chat dei nuovi entra solo chi ha il permesso di vederli.' };
  await prisma.$transaction(
    nuove.map((p) =>
      prisma.membroChat.upsert({
        where: { chatId_userId: { chatId: id, userId: p.id } },
        create: { chatId: id, userId: p.id, aMano: true },
        update: { aMano: true },
      }),
    ),
  );
  const intera = await chatConRegole(id);
  if (intera) {
    const chi = nuove.map(nomeDi);
    const elenco =
      chi.length > 1 ? `${chi.slice(0, -1).join(', ')} e ${chi[chi.length - 1]}` : chi[0];
    await messaggioDiSistema(intera, `${nomeDi({ ...me, fotoPath: null })} ha aggiunto ${elenco}`);
  }
  return { ok: true };
}

export async function togliPersona(id: string, userId: string): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await gestibile(id, me));
  if (!me || !c || c.tipo === 'PRIVATA') return NON_SI_PUO;
  if (userId === me.id && c.tipo === 'GRUPPO') return esciDalGruppo(id);
  if (!c.membri.some((m) => m.userId === userId && m.aMano))
    return { errore: 'È dentro per regola, non perché ce l’ha messo qualcuno: da qui non si toglie.' };
  const p = await prisma.user.findUnique({ where: { id: userId }, select: PERSONA });
  await prisma.membroChat.delete({ where: { chatId_userId: { chatId: id, userId } } });
  const intera = await chatConRegole(id);
  if (intera && p)
    await messaggioDiSistema(intera, `${nomeDi({ ...me, fotoPath: null })} ha tolto ${nomeDi(p)}`);
  dillo([userId], { tipo: 'chat', chatId: id });
  return { ok: true };
}

export async function cambiaAdmin(id: string, userId: string, admin: boolean): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await gestibile(id, me));
  if (!me || !c || c.tipo !== 'GRUPPO') return NON_SI_PUO;
  const p = await prisma.user.findUnique({ where: { id: userId }, select: { stato: true } });
  if (!p || !c.membri.some((m) => m.userId === userId && m.aMano)) return { errore: 'Non è nel gruppo.' };
  if (admin && !vedeAttivitaSquadra(p.stato)) return { errore: 'Un gruppo lo amministra chi è in squadra.' };
  if (!admin && !c.membri.some((m) => m.admin && m.userId !== userId))
    return { errore: 'Almeno uno deve amministrare il gruppo.' };
  await prisma.membroChat.update({
    where: { chatId_userId: { chatId: id, userId } },
    data: { admin: admin === true },
  });
  await dilloAllaChat(c, { tipo: 'chat', chatId: id });
  return { ok: true };
}

export async function esciDalGruppo(id: string): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await chatMia(id, me));
  if (!me || !c || c.tipo !== 'GRUPPO') return { errore: 'Da questa chat non si esce.' };
  await prisma.membroChat.delete({ where: { chatId_userId: { chatId: id, userId: me.id } } });
  const resto = await prisma.membroChat.findMany({
    where: { chatId: id },
    orderBy: { entratoIl: 'asc' },
    include: { utente: { select: { stato: true } } },
  });
  if (resto.length === 0) {
    await togliFileChat({ chatId: id });
    await prisma.chat.delete({ where: { id } });
  } else {
    // un gruppo senza nessuno che lo tiene non si gestisce più: passa al più anziano
    const erede = resto.find((m) => vedeAttivitaSquadra(m.utente.stato));
    if (!resto.some((m) => m.admin) && erede)
      await prisma.membroChat.update({
        where: { chatId_userId: { chatId: id, userId: erede.userId } },
        data: { admin: true },
      });
    const intera = await chatConRegole(id);
    if (intera) await messaggioDiSistema(intera, `${nomeDi({ ...me, fotoPath: null })} è uscito dal gruppo`);
  }
  dillo([me.id], { tipo: 'chat', chatId: id });
  return { ok: true };
}

export async function eliminaGruppo(id: string): Promise<EsitoChat> {
  const me = await io();
  const c = me && (await gestibile(id, me));
  if (!me || !c || c.tipo !== 'GRUPPO') return NON_SI_PUO;
  const dentro = await membriDi(c);
  await togliFileChat({ chatId: id });
  await prisma.chat.delete({ where: { id } });
  dillo(dentro, { tipo: 'chat', chatId: id });
  return { ok: true };
}

// ----------------------------------------------------------------- aspetto

/** Sfondo e tema, per me: di una chat sola, o di tutte (`id` nullo). Nullo, si torna com'era. */
export async function salvaAspettoChat(id: string | null, scelto: unknown): Promise<EsitoChat> {
  const me = await io();
  if (!me) return { errore: 'Accesso scaduto: rientra.' };
  const a = leggiAspetto(scelto);
  if (scelto !== null && !a) return { errore: 'Questo sfondo non c’è.' };
  const valore = a ?? Prisma.DbNull;
  if (id === null) await prisma.user.update({ where: { id: me.id }, data: { aspettoChat: valore } });
  else {
    if (!(await chatMia(String(id), me))) return { errore: 'Questa chat non c’è, o non ne fai più parte.' };
    await prisma.membroChat.upsert({
      where: { chatId_userId: { chatId: id, userId: me.id } },
      create: { chatId: id, userId: me.id, aspetto: valore },
      update: { aspetto: valore },
    });
  }
  return { ok: true };
}

/** Quello di tutte le chat, per cambiarlo dall'elenco. */
export async function aspettoDiTutte(): Promise<Aspetto | null> {
  const me = await io();
  const u = me && (await prisma.user.findUnique({ where: { id: me.id }, select: { aspettoChat: true } }));
  return leggiAspetto(u?.aspettoChat);
}

// --------------------------------------------------------------------- GIF

export async function salvaChiaveGif(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'chat.gif')) return { errore: 'La chiave di GIPHY la mette l’admin.' };
  const chiave = str(fd, 'chiave');
  if (!chiave) return { errore: 'Incolla la chiave di GIPHY.' };
  // si prova prima di salvarla: una chiave sbagliata sembrerebbe a posto
  const prova = await cercaGif('ciao', 0, chiave);
  if ('errore' in prova) return { errore: prova.errore };
  const dati = { chiaveCifrata: cifra(chiave), salvataDa: me.id, salvataIl: new Date() };
  await prisma.chiaveGif.upsert({
    where: { id: 'giphy' },
    create: { id: 'giphy', ...dati },
    update: dati,
  });
  return { ok: 'Chiave provata e salvata: le GIF sono accese.' };
}

export async function togliChiaveGif(_prev: StatoForm, _fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'chat.gif')) return { errore: 'Lo fa l’admin.' };
  await prisma.chiaveGif.deleteMany({});
  return { ok: 'GIF spente: quelle già mandate si vedono ancora.' };
}
