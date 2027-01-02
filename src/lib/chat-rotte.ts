import { NextResponse } from 'next/server';
import { getCurrentUser, type SessionUser } from './auth';
import { chatMia, chatta, type ChatConRegole } from './chat';

/** Le porte d'ingresso delle rotte della chat: chi sei, e se ci sei dentro. */

export const errore = (testo: string, status = 400) =>
  NextResponse.json({ errore: testo }, { status, headers: { 'Cache-Control': 'no-store' } });

export const rispondi = (dati: unknown) =>
  NextResponse.json(dati, { headers: { 'Cache-Control': 'private, no-store' } });

/** Chi chiede, se può usare le chat. Con «Vedi come» non passa nessuno. */
export async function chiChatta(): Promise<SessionUser | NextResponse> {
  const me = await getCurrentUser();
  if (!me) return errore('Non autenticato', 401);
  if (!chatta(me)) return errore('Le chat qui non si vedono.', 403);
  return me;
}

/** La chat chiesta. A chi non c'è dentro si risponde come se non esistesse. */
export async function entra(
  id: string,
): Promise<{ me: SessionUser; chat: ChatConRegole } | NextResponse> {
  const me = await chiChatta();
  if (me instanceof NextResponse) return me;
  const chat = await chatMia(id, me);
  return chat ? { me, chat } : errore('Questa chat non c’è, o non ne fai più parte.', 404);
}
