import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, rispondi } from '@/lib/chat-rotte';
import { loRiguarda, puoFareSondaggi } from '@/lib/sondaggi';

export const dynamic = 'force-dynamic';

/** I sondaggi aperti del gestionale che chi chiede può vedere: quelli che si possono mandare in chat. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const aperti = await prisma.sondaggio.findMany({
    where: {
      chatId: null,
      chiusoIl: null,
      OR: [{ scadeIl: null }, { scadeIl: { gt: new Date() } }],
    },
    orderBy: { creatoIl: 'desc' },
    select: {
      id: true,
      domanda: true,
      destinatari: true,
      creatoDaId: true,
      voti: { distinct: ['userId'], select: { userId: true } },
    },
  });
  return rispondi({
    sondaggi: aperti
      .filter((s) => loRiguarda(s.destinatari, me.stato) || s.creatoDaId === me.id || puoFareSondaggi(me))
      .map((s) => ({ id: s.id, domanda: s.domanda, risposte: s.voti.length })),
  });
}
