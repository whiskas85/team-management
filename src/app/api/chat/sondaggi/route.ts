import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';
import { puoFareSondaggi } from '@/lib/sondaggi';

export const dynamic = 'force-dynamic';

/** I sondaggi della squadra ancora aperti: quelli che si possono pubblicare in una chat. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  if (!puoFareSondaggi(me)) return errore('Non si può.', 403);
  return rispondi({
    sondaggi: await prisma.sondaggio.findMany({
      where: {
        chatId: null,
        segnalazioneId: null,
        chiusoIl: null,
        OR: [{ scadeIl: null }, { scadeIl: { gt: new Date() } }],
      },
      orderBy: { creatoIl: 'desc' },
      take: 50,
      select: { id: true, domanda: true },
    }),
  });
}
