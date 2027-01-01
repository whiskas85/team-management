import { NextResponse } from 'next/server';
import { controlla } from '@/lib/online';

export const dynamic = 'force-dynamic';

/**
 * Satispay avvisa che un pagamento è cambiato. L'avviso non dice com'è andata,
 * e chiunque potrebbe mandarlo: fa solo partire la domanda a Satispay.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    await controlla(id);
  } catch (e) {
    console.error('[pagamenti online]', id, (e as Error).message);
    // con un errore Satispay riprova; e comunque c'è il giro dei lavori
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
