import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { percorsoAssoluto } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/** Il PDF caricato come modello di un passo: per chi gestisce le iscrizioni. */
export async function GET(_req: Request, ctx: { params: Promise<{ passoId: string }> }) {
  const me = await getCurrentUser();
  if (!me || !puo(me, 'nuovi.iscrizioni'))
    return new NextResponse('Accesso negato', { status: 403 });
  const { passoId } = await ctx.params;
  const p = await prisma.passoIscrizione.findUnique({ where: { id: passoId } });
  if (!p?.pdfPath) return new NextResponse('Non trovato', { status: 404 });
  const buffer = await readFile(percorsoAssoluto(p.pdfPath));
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${encodeURIComponent(p.pdfNome ?? 'modello.pdf')}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
