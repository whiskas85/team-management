import { NextResponse } from 'next/server';
import { schedaChat } from '@/lib/chat';
import { chiChatta, errore, rispondi } from '@/lib/chat-rotte';

export const dynamic = 'force-dynamic';

/** La scheda di una persona, aperta da una chat. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const persona = await schedaChat((await ctx.params).id, me);
  return persona ? rispondi({ persona }) : errore('Persona non trovata.', 404);
}
