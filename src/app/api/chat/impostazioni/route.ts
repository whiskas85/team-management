import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';
import { assicuraChat, chatConRegole, intestaChat } from '@/lib/chat';
import { puo } from '@/lib/permessi';
import { vedeAttivitaSquadra } from '@/lib/domain';

export const dynamic = 'force-dynamic';

/**
 * Chi c'è nelle chat della rosa e dei nuovi, per chi le tiene in ordine: può
 * non esserci dentro, e allora vede i nomi ma non i messaggi. Quella dei nuovi
 * solo se può vedere i nuovi.
 */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const squadra = vedeAttivitaSquadra(me.stato) && puo(me, 'chat.squadra');
  const gif = puo(me, 'chat.gif');
  if (!squadra && !gif) return errore('Non si può.', 403);

  let chat: { id: string; nome: string; membri: unknown[] }[] = [];
  if (squadra) {
    await assicuraChat(me);
    const righe = await prisma.chat.findMany({
      where: {
        OR: [
          ...(puo(me, 'nuovi.vedi') ? [{ tipo: 'NUOVI' as const }] : []),
          { tipo: 'ROSA', stagione: { corrente: true } },
        ],
      },
      select: { id: true },
      orderBy: { tipo: 'desc' },
    });
    chat = (
      await Promise.all(
        righe.map(async ({ id }) => {
          const c = await chatConRegole(id);
          // solo nome e persone: niente messaggio in cima, che è contenuto
          const i = c && (await intestaChat(c, me));
          return i ? { id: i.id, nome: i.nome, membri: i.membri } : null;
        }),
      )
    ).filter((x) => x !== null);
  }
  return rispondi({ squadra, chat, gif: gif ? { accesa: (await prisma.chiaveGif.count()) > 0 } : null });
}
