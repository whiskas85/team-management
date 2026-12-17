import { readFile } from 'fs/promises';
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { percorsoAssoluto } from '@/lib/storage';
import { TIPO_MODULO, leggiSafeguarding } from '@/lib/safeguarding';

export const dynamic = 'force-dynamic';

/**
 * Il modulo di segnalazione caricato nella pagina Safeguarding: lo scarica
 * chiunque abbia un account, come legge il modello.
 */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });
  const sg = await leggiSafeguarding();
  if (!sg?.moduloPath) return new NextResponse('Nessun modulo caricato', { status: 404 });
  try {
    const buffer = await readFile(percorsoAssoluto(sg.moduloPath));
    const nome = sg.moduloNome || 'modulo-di-segnalazione.pdf';
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': TIPO_MODULO(nome),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse('Modulo non disponibile', { status: 404 });
  }
}
