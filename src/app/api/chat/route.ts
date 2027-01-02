import { NextResponse } from 'next/server';
import { chiChatta, rispondi } from '@/lib/chat-rotte';
import { assicuraChat, elencoChat } from '@/lib/chat';

export const dynamic = 'force-dynamic';

/** L'elenco delle mie chat. */
export async function GET() {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  await assicuraChat(me);
  return rispondi({ chat: await elencoChat(me) });
}
