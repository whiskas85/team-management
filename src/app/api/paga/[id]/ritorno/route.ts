import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { controlla } from '@/lib/online';
import { indirizzoPubblico } from '@/lib/posta';

export const dynamic = 'force-dynamic';

/**
 * Chi paga torna qui da PayPal o Satispay.
 *
 * Non serve essere dentro: dal telefono il ritorno può aprirsi in un browser
 * diverso dall'app. E non si crede all'indirizzo: com'è andata lo si chiede a
 * loro. Chi arriva qui senza aver pagato non ottiene niente.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await prisma.pagamentoOnline.findUnique({
    where: { id },
    select: { prova: true, cassaId: true },
  });
  const base = (await indirizzoPubblico()) || new URL(req.url).origin;
  if (!p) return NextResponse.redirect(`${base}/pagamenti`, 303);

  const rinuncia = new URL(req.url).searchParams.has('annulla');
  let esito: string;
  try {
    const s = await controlla(id, { rinuncia });
    esito = s === 'PAGATO' ? (p.prova ? 'prova' : 'fatto') : s === 'ANNULLATO' ? 'no' : 'attesa';
  } catch (e) {
    console.error('[pagamenti online]', id, (e as Error).message);
    esito = 'attesa';
  }
  const dove = !p.prova
    ? '/pagamenti?'
    : p.cassaId
      ? `/cassa?cassa=${p.cassaId}&`
      : '/admin/metodi?';
  return NextResponse.redirect(`${base}${dove}online=${esito}`, 303);
}
