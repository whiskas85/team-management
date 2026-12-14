import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { percorsoAssoluto } from '@/lib/storage';
import { nomeFileFirmato } from '@/lib/rinnovi';
import { pdfDelPasso } from '@/lib/rinnovi-documento';

export const dynamic = 'force-dynamic';

/**
 * Un documento di una pratica: senza parametri il PDF compilato coi dati, da
 * stampare e firmare a mano; con `?firmato=1` quello firmato (col dito o
 * caricato). Lo vede la persona della pratica e chi gestisce le iscrizioni.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ praticaId: string; passoId: string }> },
) {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });
  const { praticaId, passoId } = await ctx.params;
  const pr = await prisma.praticaIscrizione.findUnique({
    where: { id: praticaId },
    include: {
      stagione: { select: { nome: true } },
      user: { select: { nome: true, cognome: true } },
      risposte: { where: { passoId } },
    },
  });
  if (!pr) return new NextResponse('Non trovato', { status: 404 });
  if (pr.userId !== me.id && !puo(me, 'nuovi.iscrizioni'))
    return new NextResponse('Accesso negato', { status: 403 });
  const passo = await prisma.passoIscrizione.findFirst({
    where: { id: passoId, modelloId: pr.modelloId, tipo: 'FIRMA' },
  });
  if (!passo) return new NextResponse('Non trovato', { status: 404 });

  const firmato = new URL(req.url).searchParams.get('firmato') === '1';
  const nome = nomeFileFirmato(pr.user, passo.titolo);
  try {
    if (firmato) {
      const r = pr.risposte[0];
      if (!r?.filePath) return new NextResponse('Non ancora firmato', { status: 404 });
      const buffer = await readFile(percorsoAssoluto(r.filePath));
      const est =
        r.fileTipo === 'application/pdf' ? '.pdf' : r.fileTipo === 'image/png' ? '.png' : '.jpg';
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          'Content-Type': r.fileTipo ?? 'application/pdf',
          'Content-Disposition': `inline; filename="${encodeURIComponent(nome.replace(/\.pdf$/, est))}"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }
    const bytes = await pdfDelPasso(pr, passo);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${encodeURIComponent(nome)}"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return new NextResponse('Documento non disponibile', { status: 500 });
  }
}
