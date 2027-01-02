import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { entra, rispondi } from '@/lib/chat-rotte';
import { linkDocumento, personaChat } from '@/lib/chat';
import type { DocumentoChat, FotoChat } from '@/lib/chat-tipi';

export const dynamic = 'force-dynamic';

const CHI = {
  id: true,
  nome: true,
  cognome: true,
  callsign: true,
  fotoPath: true,
  stato: true,
} as const;

/**
 * Le foto e i documenti della chat. In quella di un'attività sono gli allegati
 * dell'attività: quelli che c'erano già e quelli mandati da qui, che sono gli
 * stessi.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const e = await entra((await ctx.params).id);
  if (e instanceof NextResponse) return e;
  const { me, chat } = e;

  const foto: FotoChat[] = (
    await prisma.messaggioChat.findMany({
      where: { chatId: chat.id, tipo: 'FOTO', eliminatoIl: null, filePath: { not: null } },
      orderBy: { creatoIl: 'desc' },
      take: 60,
      select: { id: true },
    })
  ).map((m) => ({ id: m.id, url: `/api/chat/file/${m.id}` }));

  if (chat.eventoId) {
    const allegati = await prisma.allegatoEvento.findMany({
      where: { eventId: chat.eventoId },
      orderBy: [{ ordine: 'asc' }, { creatoIl: 'asc' }],
      include: { caricatoDa: { select: CHI } },
    });
    return rispondi({
      foto,
      documenti: allegati.map(
        (a): DocumentoChat => ({
          id: a.id,
          titolo: a.titolo,
          href: linkDocumento(`/api/allegati/${a.id}`, a.fileName, a.titolo),
          peso: a.fileSize,
          quando: a.creatoIl.toISOString(),
          chi: a.caricatoDa ? personaChat(a.caricatoDa, me).nome : null,
          evento: true,
        }),
      ),
    });
  }

  const messaggi = await prisma.messaggioChat.findMany({
    where: { chatId: chat.id, tipo: 'DOCUMENTO', eliminatoIl: null, filePath: { not: null } },
    orderBy: { creatoIl: 'desc' },
    include: { autore: { select: CHI } },
  });
  return rispondi({
    foto,
    documenti: messaggi.map(
      (m): DocumentoChat => ({
        id: m.id,
        titolo: m.fileName ?? 'Documento',
        href: linkDocumento(`/api/chat/file/${m.id}`, m.fileName ?? ''),
        peso: m.fileSize ?? 0,
        quando: m.creatoIl.toISOString(),
        chi: m.autore ? personaChat(m.autore, me).nome : null,
        evento: false,
      }),
    ),
  });
}
