import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';

/**
 * «L'ho letta»: chiude gli avvisi aperti da chi li ha ricevuti.
 *
 * Solo i propri, e solo quelli da leggere: una cosa da fare non si chiude
 * aprendola, la chiude il gestionale quando è fatta.
 */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me || me.vistoDa) return NextResponse.json({ ok: false }, { status: 403 });

  const corpo = (await req.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(corpo?.ids)
    ? corpo.ids.filter((i): i is string => typeof i === 'string').slice(0, 200)
    : [];
  const { count } = await prisma.notifica.updateMany({
    where: { id: { in: ids }, userId: me.id, viva: false, chiusaIl: null },
    data: { chiave: null, chiusaIl: new Date(), esito: 'Letta' },
  });
  return NextResponse.json({ ok: true, chiuse: count });
}
