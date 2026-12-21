import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { prisma } from '@/lib/db';
import { percorsoAssoluto } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/**
 * Il modello SVG di un biglietto, come testo: il browser ci mette i valori e
 * lo disegna come immagine. Con la sandbox nelle intestazioni, chi lo aprisse
 * da solo non fa girare niente.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });
  if (!puo(me, 'biglietti.usa') && !puo(me, 'biglietti.gestisci'))
    return new NextResponse('Non permesso', { status: 403 });
  const { id } = await params;
  const b = await prisma.bigliettoAuguri.findUnique({ where: { id } });
  // uno spento lo vede solo chi lo prepara
  if (!b || (!b.attivo && !puo(me, 'biglietti.gestisci')))
    return new NextResponse('Biglietto non trovato', { status: 404 });
  try {
    const testo = await readFile(percorsoAssoluto(b.modelloPath), 'utf8');
    return new NextResponse(testo, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse('Modello non disponibile', { status: 404 });
  }
}
