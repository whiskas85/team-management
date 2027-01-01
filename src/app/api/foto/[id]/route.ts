import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { percorsoAssoluto } from '@/lib/storage';
import { leggiMiniatura, rispostaMiniatura } from '@/lib/miniature';

/**
 * Foto profilo. Sta fuori da `public/` come gli altri allegati: la vede solo
 * chi ha fatto l'accesso, non il primo che indovina l'indirizzo.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });

  const { id } = await ctx.params;
  const utente = await prisma.user.findUnique({
    where: { id },
    select: { fotoPath: true, copertinaPath: true },
  });
  const cerca = new URL(req.url).searchParams;
  // ?copertina: la fascia larga del profilo, invece della faccia
  const copertina = cerca.has('copertina');
  const file = copertina ? utente?.copertinaPath : utente?.fotoPath;
  // «niente foto» si ricorda per qualche minuto: gli avatar la provano anche
  // dove non sanno se c'è (components/Persona), e senza cache il browser la
  // richiederebbe a ogni pagina
  if (!file) {
    return new NextResponse('Nessuna foto', {
      status: 404,
      headers: { 'Cache-Control': 'private, max-age=300' },
    });
  }

  // ?mini=1: la copia piccola, per avatar ed elenchi
  if (!copertina && cerca.has('mini')) {
    const mini = await leggiMiniatura(file);
    if (mini) return rispostaMiniatura(mini);
  }

  try {
    const buffer = await readFile(percorsoAssoluto(file));
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, max-age=60',
      },
    });
  } catch {
    return new NextResponse('File non disponibile', { status: 404 });
  }
}
