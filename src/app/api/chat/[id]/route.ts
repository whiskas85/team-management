import { NextResponse } from 'next/server';
import path from 'path';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { entra, errore, rispondi } from '@/lib/chat-rotte';
import {
  chiusa,
  intestaChat,
  leggiMessaggi,
  mandaMessaggio,
  REGOLE_DOCUMENTO_CHAT,
  REGOLE_FOTO_CHAT,
  REGOLE_VOCALE,
} from '@/lib/chat';
import { MAX_TESTO_CHAT } from '@/lib/chat-tipi';
import { gifAmmessa } from '@/lib/gif';
import { puoFareSondaggi } from '@/lib/sondaggi';
import { percorsoAssoluto, salvaAllegato } from '@/lib/storage';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Una chat: chi c'è e gli ultimi messaggi. `prima`, `solo` e `fino` per i pezzi. */
export async function GET(req: Request, ctx: Ctx) {
  const e = await entra((await ctx.params).id);
  if (e instanceof NextResponse) return e;
  const q = new URL(req.url).searchParams;
  const solo = q.get('solo');
  const prima = q.get('prima');
  const pagina = await leggiMessaggi(e.chat, e.me, { solo, prima, fino: q.get('fino') });
  // chi chiede un pezzo in più l'intestazione ce l'ha già
  if (solo || prima) return rispondi(pagina);
  return rispondi({ chat: await intestaChat(e.chat, e.me), ...pagina });
}

/** Manda un messaggio: testo, GIF e sondaggi in JSON, i file in un modulo. */
export async function POST(req: Request, ctx: Ctx) {
  const e = await entra((await ctx.params).id);
  if (e instanceof NextResponse) return e;
  const { me, chat } = e;
  const no = await chiusa(chat, me);
  if (no) return errore(no, 403);

  const rispostaA = async (id: unknown) =>
    typeof id === 'string' && id
      ? ((
          await prisma.messaggioChat.findFirst({
            where: { id, chatId: chat.id, tipo: { not: 'SISTEMA' } },
            select: { id: true },
          })
        )?.id ?? null)
      : null;

  if (req.headers.get('content-type')?.startsWith('multipart/')) {
    const fd = await req.formData().catch(() => null);
    const file = fd?.get('file');
    if (!fd || !(file instanceof File)) return errore('Il file non è arrivato.');
    const tipo = fd.get('tipo');
    const testo = fd.get('testo')?.toString().trim().slice(0, MAX_TESTO_CHAT) || null;
    const base = { rispostaAId: await rispostaA(fd.get('rispostaA')) };
    try {
      if (tipo === 'FOTO') {
        const f = await salvaAllegato(file, 'chat', REGOLE_FOTO_CHAT);
        // le misure, per tenere il posto della foto mentre arriva
        const { default: sharp } = await import('sharp');
        const m = await sharp(percorsoAssoluto(f.filePath))
          .metadata()
          .catch(() => null);
        if (!m?.width) {
          const { eliminaAllegato } = await import('@/lib/storage');
          await eliminaAllegato(f.filePath);
          return errore('Questa foto non si riesce a leggere.');
        }
        const girata = (m.orientation ?? 1) >= 5;
        return rispondi({
          messaggio: await mandaMessaggio(chat, me, {
            ...base,
            ...f,
            tipo: 'FOTO',
            testo,
            larghezza: girata ? m.height : m.width,
            altezza: girata ? m.width : m.height,
          }),
        });
      }
      if (tipo === 'VOCALE') {
        const f = await salvaAllegato(file, 'chat', REGOLE_VOCALE);
        const durata = Math.round(Number(fd.get('durata')));
        return rispondi({
          messaggio: await mandaMessaggio(chat, me, {
            ...base,
            ...f,
            tipo: 'VOCALE',
            durata: durata > 0 ? Math.min(durata, 3600) : null,
          }),
        });
      }
      if (tipo === 'DOCUMENTO') {
        if (!chat.eventoId) {
          const f = await salvaAllegato(file, 'chat', REGOLE_DOCUMENTO_CHAT);
          return rispondi({
            messaggio: await mandaMessaggio(chat, me, { ...base, ...f, tipo: 'DOCUMENTO', testo }),
          });
        }
        // nella chat di un'attività il documento è dell'attività: sta fra i
        // suoi allegati, e il messaggio lo indica. Alle squadre ospiti non si
        // vede finché chi la tiene in mano non mette la spunta
        const f = await salvaAllegato(file, 'allegati', REGOLE_DOCUMENTO_CHAT);
        const ultimi = await prisma.allegatoEvento.aggregate({
          where: { eventId: chat.eventoId },
          _max: { ordine: true },
        });
        const allegato = await prisma.allegatoEvento.create({
          data: {
            eventId: chat.eventoId,
            titolo: path.parse(f.fileName).name.slice(0, 120) || 'Documento',
            pubblico: false,
            ordine: (ultimi._max.ordine ?? -1) + 1,
            caricatoDaId: me.id,
            ...f,
          },
        });
        revalidatePath(`/calendario/${chat.eventoId}`);
        return rispondi({
          messaggio: await mandaMessaggio(chat, me, {
            ...base,
            tipo: 'DOCUMENTO',
            testo,
            fileName: f.fileName,
            fileSize: f.fileSize,
            mimeType: f.mimeType,
            allegatoId: allegato.id,
          }),
        });
      }
    } catch (x) {
      return errore(x instanceof Error ? x.message : 'Il file non è arrivato.');
    }
    return errore('Non so cosa farne.');
  }

  const d = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!d) return errore('Messaggio illeggibile.');
  const base = { rispostaAId: await rispostaA(d.rispostaA) };

  if (d.tipo === 'TESTO') {
    const testo = typeof d.testo === 'string' ? d.testo.trim() : '';
    if (!testo) return errore('Il messaggio è vuoto.');
    if (testo.length > MAX_TESTO_CHAT)
      return errore(`Troppo lungo: al massimo ${MAX_TESTO_CHAT} caratteri.`);
    return rispondi({ messaggio: await mandaMessaggio(chat, me, { ...base, tipo: 'TESTO', testo }) });
  }

  if (d.tipo === 'GIF') {
    if (!gifAmmessa(d.url)) return errore('Questa GIF non si può mandare.');
    return rispondi({
      messaggio: await mandaMessaggio(chat, me, {
        ...base,
        tipo: 'GIF',
        gifUrl: d.url,
        larghezza: Math.min(2000, Math.max(1, Math.round(Number(d.larghezza)) || 200)),
        altezza: Math.min(2000, Math.max(1, Math.round(Number(d.altezza)) || 200)),
      }),
    });
  }

  if (d.tipo === 'SONDAGGIO') {
    if (typeof d.sondaggioId === 'string') {
      // uno della squadra, che esiste già: lo pubblica chi i sondaggi li fa
      if (!puoFareSondaggi(me)) return errore('I sondaggi della squadra li pubblica chi li fa.', 403);
      const s = await prisma.sondaggio.findFirst({
        where: { id: d.sondaggioId, chatId: null, segnalazioneId: null },
        select: { id: true },
      });
      if (!s) return errore('Sondaggio non trovato.', 404);
      return rispondi({
        messaggio: await mandaMessaggio(chat, me, { ...base, tipo: 'SONDAGGIO', sondaggioId: s.id }),
      });
    }
    const domanda = typeof d.domanda === 'string' ? d.domanda.trim().slice(0, 300) : '';
    const opzioni = [
      ...new Set(
        (Array.isArray(d.opzioni) ? d.opzioni : [])
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim().slice(0, 120))
          .filter(Boolean),
      ),
    ];
    if (!domanda) return errore('Scrivi la domanda.');
    if (opzioni.length < 2) return errore('Servono almeno due risposte diverse.');
    if (opzioni.length > 12) return errore('Al massimo dodici risposte.');
    const s = await prisma.sondaggio.create({
      data: {
        domanda,
        chatId: chat.id,
        creatoDaId: me.id,
        sceltaMultipla: d.multipla === true,
        segreto: d.segreto === true,
        opzioni: { create: opzioni.map((testo, ordine) => ({ testo, ordine })) },
      },
    });
    return rispondi({
      messaggio: await mandaMessaggio(chat, me, { ...base, tipo: 'SONDAGGIO', sondaggioId: s.id }),
    });
  }
  return errore('Non so cosa farne.');
}
