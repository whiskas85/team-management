import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';
import { perChatNuovi, personaChat, sceglibili } from '@/lib/chat';
import { isNuovo, vedeAttivitaSquadra } from '@/lib/domain';

export const dynamic = 'force-dynamic';

/**
 * Con chi si può parlare: per una chat nuova, e per aggiungere qualcuno a
 * `?chat=`. I nuovi ci sono solo per chi li può vedere, e nella loro chat si
 * aggiunge solo chi li può vedere.
 */
export async function GET(req: Request) {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  if (!vedeAttivitaSquadra(me.stato)) return errore('Le chat nuove le apre la squadra.', 403);
  const id = new URL(req.url).searchParams.get('chat');
  const chat = id ? await prisma.chat.findUnique({ where: { id }, select: { tipo: true } }) : null;
  const persone = await prisma.user.findMany({
    where: {
      AND: [sceglibili(me), ...(chat?.tipo === 'NUOVI' ? [perChatNuovi] : [])],
      // alla chat dei nuovi, da fuori, ci si aggiunge anche da soli
      ...(chat ? {} : { id: { not: me.id } }),
    },
    orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
    select: { id: true, nome: true, cognome: true, callsign: true, fotoPath: true, stato: true },
  });
  return rispondi({
    persone: persone.map((p) => ({
      ...personaChat(p, me),
      // si trova anche per nome e cognome, non solo per callsign
      cerca: `${p.nome} ${p.cognome} ${p.callsign ?? ''}`,
      nota: p.callsign ? `${p.nome} ${p.cognome}` : null,
      nuovo: isNuovo(p.stato),
    })),
  });
}
