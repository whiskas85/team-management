import { NextResponse } from 'next/server';
import { chiChatta, rispondi } from '@/lib/chat-rotte';
import { chatDaLeggere } from '@/lib/chat';

export const dynamic = 'force-dynamic';

/** In quante chat c'è qualcosa da leggere. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  return rispondi({ n: await chatDaLeggere(me) });
}
