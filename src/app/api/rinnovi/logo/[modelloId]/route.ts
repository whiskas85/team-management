import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { percorsoAssoluto } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/** Il logo dell'intestazione di un modello, per vederlo nella sua pagina. */
export async function GET(_req: Request, ctx: { params: Promise<{ modelloId: string }> }) {
  const me = await getCurrentUser();
  if (!me || !puo(me, 'nuovi.iscrizioni'))
    return new NextResponse('Accesso negato', { status: 403 });
  const { modelloId } = await ctx.params;
  const m = await prisma.modelloIscrizione.findUnique({ where: { id: modelloId } });
  if (!m?.logoPath) return new NextResponse('Non trovato', { status: 404 });
  const buffer = await readFile(percorsoAssoluto(m.logoPath));
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': m.logoPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
      'Cache-Control': 'private, no-store',
    },
  });
}
