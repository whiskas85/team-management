import { NextResponse } from 'next/server';
import { chiChatta } from '@/lib/chat-rotte';
import { ascolta } from '@/lib/chat-vivo';

export const dynamic = 'force-dynamic';

/**
 * Il filo su cui arrivano le novità delle chat (Server-Sent Events). Niente
 * contenuti, solo «guarda lì»: si veda lib/chat-vivo.
 */
export async function GET(req: Request) {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;

  const testo = new TextEncoder();
  let chiudi = () => {};
  const flusso = new ReadableStream<Uint8Array>({
    start(c) {
      const manda = (s: string) => {
        try {
          c.enqueue(testo.encode(s));
        } catch {
          chiudi();
        }
      };
      const smetti = ascolta(me.id, (n) => manda(`data: ${JSON.stringify(n)}\n\n`));
      // un battito ogni venti secondi: senza, un proxy taglia il filo che tace
      const battito = setInterval(() => manda(': \n\n'), 20_000);
      let chiuso = false;
      chiudi = () => {
        if (chiuso) return;
        chiuso = true;
        clearInterval(battito);
        smetti();
        try {
          c.close();
        } catch {
          /* già chiuso dall'altra parte */
        }
      };
      req.signal.addEventListener('abort', () => chiudi());
      manda('retry: 3000\n\n');
    },
    cancel() {
      chiudi();
    },
  });

  return new NextResponse(flusso, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      // no-transform e X-Accel-Buffering: chi sta in mezzo non deve trattenere niente
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
