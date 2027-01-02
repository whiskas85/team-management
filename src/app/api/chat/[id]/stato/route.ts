import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { entra, errore, rispondi } from '@/lib/chat-rotte';
import { dilloAllaChat, lettoriDi, partecipo, nomePerTutti } from '@/lib/chat';
import { dillo, segnaDavanti } from '@/lib/chat-vivo';

/**
 * Le cose piccole che succedono stando in una chat: ce l'ho davanti, ho letto
 * fin qui, sto scrivendo, silenziala.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const e = await entra((await ctx.params).id);
  if (e instanceof NextResponse) return e;
  const { me, chat } = e;
  const d = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!d) return errore('Richiesta illeggibile.');

  if (d.davanti !== undefined) segnaDavanti(me.id, chat.id, !!d.davanti);

  const dove = { chatId_userId: { chatId: chat.id, userId: me.id } };

  if (typeof d.letto === 'string') {
    const chiesto = new Date(d.letto).getTime();
    const mia = chat.membri.find((m) => m.userId === me.id);
    if (Number.isFinite(chiesto)) {
      // mai indietro, e mai nel futuro
      const fino = new Date(Math.min(chiesto, Date.now()));
      if (!mia?.lettoIl || fino > mia.lettoIl) {
        await prisma.membroChat.upsert({
          where: dove,
          create: { chatId: chat.id, userId: me.id, lettoIl: fino },
          update: { lettoIl: fino },
        });
        await dilloAllaChat(chat, {
          tipo: 'letto',
          chatId: chat.id,
          userId: me.id,
          fino: fino.toISOString(),
        });
      }
    }
  }

  if (d.scrive === 'scrive' || d.scrive === 'registra') {
    dillo(
      (await lettoriDi(chat)).filter((id) => id !== me.id),
      {
        tipo: 'scrive',
        chatId: chat.id,
        userId: me.id,
        nome: nomePerTutti({ ...me, fotoPath: null }),
        cosa: d.scrive,
      },
    );
  }

  if (typeof d.silenziata === 'boolean') {
    // in una aperta a cui non si partecipa si chiedono, non si tolgono
    const scelta = (await partecipo(chat.id, me))
      ? { silenziata: d.silenziata }
      : { segue: !d.silenziata, silenziata: false };
    await prisma.membroChat.upsert({
      where: dove,
      create: { chatId: chat.id, userId: me.id, ...scelta },
      update: scelta,
    });
    dillo([me.id], { tipo: 'chat', chatId: chat.id });
  }
  return rispondi({ ok: true });
}
