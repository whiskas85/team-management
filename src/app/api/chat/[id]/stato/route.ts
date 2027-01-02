import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { entra, errore, rispondi } from '@/lib/chat-rotte';
import { dilloAllaChat, membriDi, personaChat } from '@/lib/chat';
import { SILENZI } from '@/lib/chat-tipi';
import { dillo, segnaDavanti } from '@/lib/chat-vivo';

/**
 * Le cose piccole che succedono stando in una chat: ce l'ho davanti, ho letto
 * fin qui, sto scrivendo, silenziala (per quanto, o `false` per riaccenderla).
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const e = await entra((await ctx.params).id);
  if (e instanceof NextResponse) return e;
  const { me, chat } = e;
  const d = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!d) return errore('Richiesta illeggibile.');

  if (d.davanti !== undefined) segnaDavanti(me.id, d.davanti ? chat.id : null);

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
      (await membriDi(chat)).filter((id) => id !== me.id),
      {
        tipo: 'scrive',
        chatId: chat.id,
        userId: me.id,
        nome: personaChat({ ...me, fotoPath: null }).nome,
        cosa: d.scrive,
      },
    );
  }

  const silenzio = SILENZI.find((s) => s.chiave === d.silenziata);
  if (silenzio || d.silenziata === false) {
    const dati = {
      silenziata: !!silenzio,
      silenziataFino: silenzio?.ore ? new Date(Date.now() + silenzio.ore * 3_600_000) : null,
    };
    await prisma.membroChat.upsert({
      where: dove,
      create: { chatId: chat.id, userId: me.id, ...dati },
      update: dati,
    });
    dillo([me.id], { tipo: 'chat', chatId: chat.id });
  }
  return rispondi({ ok: true });
}
