import { NextResponse } from 'next/server';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';
import { cercaGif } from '@/lib/gif';

export const dynamic = 'force-dynamic';

/** Cerca una GIF. Senza parole, quelle del momento. */
export async function GET(req: Request) {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const q = new URL(req.url).searchParams;
  const esito = await cercaGif(
    (q.get('q') ?? '').trim().slice(0, 50),
    Math.min(Math.max(Number(q.get('da')) || 0, 0), 400),
  );
  return 'errore' in esito ? errore(esito.errore, 502) : rispondi(esito);
}
