import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';
import { personaChat } from '@/lib/chat';
import { isNuovo, vedeAttivitaSquadra } from '@/lib/domain';

export const dynamic = 'force-dynamic';

/** Con chi si può parlare: per una chat nuova, e per aggiungere qualcuno. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  if (!vedeAttivitaSquadra(me.stato)) return errore('Le chat nuove le apre la squadra.', 403);
  const persone = await prisma.user.findMany({
    where: { id: { not: me.id }, stato: { notIn: ['REGISTRATO', 'RIFIUTATO', 'DISABILITATO'] } },
    select: { id: true, nome: true, cognome: true, callsign: true, fotoPath: true, stato: true },
  });
  return rispondi({
    persone: persone
      .map((p) => ({
        ...personaChat(p),
        // si trova anche per nome e cognome, che però nell'elenco non si leggono
        cerca: `${p.nome} ${p.cognome} ${p.callsign ?? ''}`,
        nota: isNuovo(p.stato) ? 'Nuovo' : null,
      }))
      // in ordine di quello che si legge: per cognome sembrerebbe a caso
      .sort((a, b) => a.nome.localeCompare(b.nome, 'it')),
  });
}
