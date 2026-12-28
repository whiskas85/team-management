import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { miaCasella, scaricaAllegato } from '@/lib/posta-casella';

export const dynamic = 'force-dynamic';

/**
 * Un allegato di un'email. Si scarica e basta, mai aperto nella pagina: viene
 * da fuori, e un HTML o un SVG aperto da qui girerebbe con la sessione di chi
 * legge.
 */
export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });
  if (me.vistoDa || !puo(me, 'posta.usa')) return new NextResponse('Non permesso', { status: 403 });
  const q = new URL(req.url).searchParams;
  const uid = Number(q.get('u'));
  const parte = q.get('p') ?? '';
  const casella = q.get('c') ? await miaCasella(me.id, q.get('c')) : null;
  if (!casella || !Number.isInteger(uid) || uid < 1 || !/^\d+(\.\d+)*$/.test(parte))
    return new NextResponse('Non trovato', { status: 404 });
  try {
    const a = await scaricaAllegato(casella, q.get('f') || 'INBOX', uid, parte);
    if (!a) return new NextResponse('Non trovato', { status: 404 });
    return new NextResponse(new Uint8Array(a.contenuto), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new NextResponse('Il server di posta non risponde: riprova.', { status: 502 });
  }
}
