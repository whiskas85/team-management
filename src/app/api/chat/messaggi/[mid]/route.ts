import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { rispondiEvento } from '@/actions/eventi';
import { prisma } from '@/lib/db';
import { entra, errore, rispondi } from '@/lib/chat-rotte';
import { amministra, chatMia, chiusa, dilloAllaChat, eliminaMessaggio, inBreve, inoltra } from '@/lib/chat';
import { EMOJI_CHAT, MAX_INOLTRI, MAX_SCELTI, MAX_TESTO_CHAT } from '@/lib/chat-tipi';
import { comeChiamare } from '@/lib/format';
import { registraVoto } from '@/lib/sondaggi';
import { avvisaChiusuraSondaggio } from '@/lib/sondaggi-chiusura';

/** Quello che si fa su un messaggio: reagire, votare, cambiarlo, toglierlo, segnalarlo. */
export async function POST(req: Request, ctx: { params: Promise<{ mid: string }> }) {
  const { mid } = await ctx.params;
  const m = await prisma.messaggioChat.findUnique({
    where: { id: mid },
    include: {
      autore: { select: { nome: true, cognome: true, callsign: true } },
      sondaggio: { select: { id: true, domanda: true, chatId: true, creatoDaId: true } },
    },
  });
  if (!m) return errore('Messaggio non trovato', 404);
  const e = await entra(m.chatId);
  if (e instanceof NextResponse) return e;
  const { me, chat } = e;
  if (m.eliminatoIl || m.tipo === 'SISTEMA') return errore('Questo messaggio non c’è più.');

  const d = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const mio = m.autoreId === me.id;
  const comando = amministra(chat, me);
  const cambiato = () => dilloAllaChat(chat, { tipo: 'messaggio', chatId: chat.id, id: m.id });

  // segnalare si può sempre, anche in una chat che non accetta più messaggi
  if (d?.azione === 'segnala') {
    if (mio) return errore('È un tuo messaggio: se non ti convince più, cancellalo.');
    const motivo = typeof d.motivo === 'string' ? d.motivo.trim().slice(0, 500) || null : null;
    const gia = await prisma.segnalazione.findFirst({
      where: { segnalatoreId: me.id, messaggioChatId: m.id },
      select: { id: true },
    });
    if (gia) return rispondi({ ok: 'L’avevi già segnalato: lo vede un moderatore.' });
    await prisma.segnalazione.create({
      data: {
        messaggioChatId: m.id,
        segnalatoreId: me.id,
        testo: m.testo && m.tipo !== 'TESTO' ? `${inBreve({ ...m, testo: null })} ${m.testo}` : (m.testo ?? inBreve(m)),
        autore: m.autore
          ? comeChiamare(m.autore, { incarico: false, diSquadra: true }).nome
          : 'Account eliminato',
        motivo,
      },
    });
    revalidatePath('/admin/segnalazioni');
    return rispondi({ ok: 'Segnalato. Un moderatore vede solo questo messaggio, non la chat.' });
  }

  if (d?.azione === 'elimina') {
    if (!mio && !comando) return errore('I messaggi degli altri li toglie chi amministra la chat.', 403);
    await eliminaMessaggio(m.id);
    await cambiato();
    if (chat.fissatoId === m.id) await dilloAllaChat(chat, { tipo: 'chat', chatId: chat.id });
    return rispondi({ ok: true });
  }

  // da una chat che si legge soltanto si inoltra lo stesso: conta dove va
  if (d?.azione === 'inoltra') {
    // più d'uno insieme: gli altri stanno in `anche`, e arrivano in ordine
    const ids = [
      ...new Set([m.id, ...(Array.isArray(d.anche) ? d.anche : []).filter((x): x is string => typeof x === 'string')]),
    ];
    if (ids.length > MAX_SCELTI) return errore(`Al massimo ${MAX_SCELTI} messaggi per volta.`);
    const scelti = await prisma.messaggioChat.findMany({
      where: { id: { in: ids }, chatId: chat.id },
      orderBy: [{ creatoIl: 'asc' }, { id: 'asc' }],
      select: { id: true, tipo: true, eliminatoIl: true },
    });
    if (scelti.length < ids.length || scelti.some((x) => x.eliminatoIl || x.tipo === 'SISTEMA'))
      return errore('Uno di questi messaggi non c’è più.');
    if (scelti.some((x) => x.tipo === 'SONDAGGIO')) return errore('I sondaggi restano nella loro chat.');
    const verso = [
      ...new Set((Array.isArray(d.chat) ? d.chat : []).filter((x): x is string => typeof x === 'string')),
    ];
    if (verso.length === 0) return errore('Scegli dove inoltrarlo.');
    if (verso.length > MAX_INOLTRI) return errore(`Al massimo ${MAX_INOLTRI} chat per volta.`);
    const mete = [];
    // prima si guardano tutte, poi si manda: o arriva dappertutto, o da nessuna parte
    for (const id of verso) {
      const meta = await chatMia(id, me);
      if (!meta) return errore('Una di queste chat non c’è più.', 404);
      const perche = await chiusa(meta, me);
      if (perche) return errore(perche, 403);
      mete.push(meta);
    }
    for (const meta of mete)
      for (const x of scelti)
        if (!(await inoltra(x.id, meta, me))) return errore('Questo messaggio non si può inoltrare.');
    const quanti = scelti.length === 1 ? 'Inoltrato' : `${scelti.length} messaggi inoltrati`;
    return rispondi({ ok: mete.length === 1 ? `${quanti}.` : `${quanti} in ${mete.length} chat.` });
  }

  // anche la risposta a un'attività vale in una chat ferma: è dell'attività
  if (d?.azione === 'disponibilita') {
    if (!m.eventoId) return errore('Questa attività non c’è più.');
    if (!['PRESENTE', 'FORSE', 'ASSENTE', 'NESSUNA'].includes(String(d.stato))) return errore('Risposta non valida.');
    const fd = new FormData();
    fd.set('eventId', m.eventoId);
    fd.set('status', String(d.stato));
    // le regole sono quelle della scheda: certificato, iscrizione, adesioni chiuse
    const esito = await rispondiEvento({}, fd);
    if (esito.errore) return errore(esito.errore);
    await cambiato();
    return rispondi({ ok: esito.ok ?? true });
  }

  const no = await chiusa(chat, me);
  if (no) return errore(no, 403);

  switch (d?.azione) {
    case 'reagisci': {
      const emoji = EMOJI_CHAT.find((x) => x === d.emoji);
      if (!emoji) return errore('Questa faccina non c’è.');
      const dove = { messaggioId_userId: { messaggioId: m.id, userId: me.id } };
      const gia = await prisma.reazioneChat.findUnique({ where: dove });
      if (gia?.emoji === emoji) await prisma.reazioneChat.deleteMany({ where: { messaggioId: m.id, userId: me.id } });
      else
        await prisma.reazioneChat.upsert({
          where: dove,
          create: { messaggioId: m.id, userId: me.id, emoji },
          update: { emoji },
        });
      break;
    }
    case 'modifica': {
      if (!mio) return errore('Si cambiano solo i propri messaggi.', 403);
      if (m.tipo !== 'TESTO' && m.tipo !== 'FOTO' && m.tipo !== 'DOCUMENTO')
        return errore('Questo messaggio non si cambia.');
      const testo = typeof d.testo === 'string' ? d.testo.trim() : '';
      if (!testo && m.tipo === 'TESTO') return errore('Il messaggio è vuoto: per toglierlo, eliminalo.');
      if (testo.length > MAX_TESTO_CHAT)
        return errore(`Troppo lungo: al massimo ${MAX_TESTO_CHAT} caratteri.`);
      if (testo !== (m.testo ?? ''))
        await prisma.messaggioChat.update({
          where: { id: m.id },
          data: { testo: testo || null, modificatoIl: new Date() },
        });
      break;
    }
    case 'fissa': {
      // nelle private tutti e due, altrove chi amministra
      if (chat.tipo !== 'PRIVATA' && !comando) return errore('In cima li mette chi amministra la chat.', 403);
      await prisma.chat.update({
        where: { id: chat.id },
        data: { fissatoId: chat.fissatoId === m.id ? null : m.id },
      });
      await dilloAllaChat(chat, { tipo: 'chat', chatId: chat.id });
      return rispondi({ ok: true });
    }
    case 'vota': {
      if (!m.sondaggio) return errore('Questo sondaggio non c’è più.');
      const scelte = Array.isArray(d.scelte) ? d.scelte.filter((x): x is string => typeof x === 'string') : [];
      const esito = await registraVoto(me, m.sondaggio.id, scelte, true);
      if (!esito.ok) return errore(esito.errore);
      return rispondi({ ok: true });
    }
    case 'chiudi': {
      if (!m.sondaggio?.chatId) return errore('Questo si chiude dalla pagina dei sondaggi.');
      if (m.sondaggio.creatoDaId !== me.id && !comando) return errore('Lo chiude chi l’ha fatto.', 403);
      await prisma.sondaggio.update({ where: { id: m.sondaggio.id }, data: { chiusoIl: new Date() } });
      await avvisaChiusuraSondaggio(m.sondaggio.id);
      revalidatePath('/sondaggi');
      return rispondi({ ok: true });
    }
    default:
      return errore('Non so cosa farne.');
  }
  await cambiato();
  return rispondi({ ok: true });
}
