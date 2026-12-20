import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { percorsoAssoluto } from '@/lib/storage';
import { tipoLogoFesta } from '@/lib/feste';

export const dynamic = 'force-dynamic';

/**
 * Il logo delle feste: pubblico come quello della squadra, di cui prende il
 * posto nell'intestazione nel periodo della festa.
 */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const e = id ? await prisma.effettoFesta.findUnique({ where: { id } }) : null;
  if (!e?.logoPath) return new NextResponse('Nessun logo', { status: 404 });
  try {
    const buffer = await readFile(percorsoAssoluto(e.logoPath));
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': tipoLogoFesta(e.logoPath),
        // l'indirizzo cambia quando cambia il logo (?v=): si può tenere a lungo
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse('Logo non disponibile', { status: 404 });
  }
}
