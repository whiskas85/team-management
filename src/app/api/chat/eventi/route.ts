import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, rispondi } from '@/lib/chat-rotte';
import { fmtDateTime } from '@/lib/format';
import { filtroVisibilita } from '@/lib/query';

export const dynamic = 'force-dynamic';

/** Le attività che si possono mandare in chat: quelle in programma che chi chiede vede. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const adesso = new Date();
  const eventi = await prisma.event.findMany({
    where: {
      AND: [
        filtroVisibilita(me.stato, false, me.id),
        { status: { notIn: ['CREATA', 'INVITATA', 'ANNULLATA', 'CONCLUSA'] } },
        { OR: [{ inizio: { gte: adesso } }, { fine: { gte: adesso } }] },
      ],
    },
    orderBy: { inizio: 'asc' },
    take: 50,
    select: { id: true, titolo: true, inizio: true },
  });
  return rispondi({
    eventi: eventi.map((e) => ({ id: e.id, titolo: e.titolo, quando: fmtDateTime(e.inizio) })),
  });
}
