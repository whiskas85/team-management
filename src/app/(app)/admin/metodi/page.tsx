import { redirect } from 'next/navigation';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { CASSA_CLUB } from '@/lib/casse';
import { Intestazione } from '@/components/ui';
import { EsitoOnline } from '@/components/EsitoOnline';
import { MetodiCassa } from '@/components/MetodiCassa';

/**
 * I metodi del club, per chi li decide ma non tiene la cassa.
 *
 * Il posto dei metodi è in cima alla loro cassa, quella del club compresa: chi
 * può aprirla finisce lì. Questa pagina resta per chi ha solo `metodi.club`.
 */
export default async function MetodiPage({
  searchParams,
}: {
  searchParams: Promise<{ online?: string }>;
}) {
  const me = await requirePermesso('metodi.club');
  const { online } = await searchParams;
  if (puo(me, 'pagamenti.gestisci')) redirect(`/admin/cassa${online ? `?online=${encodeURIComponent(online)}` : ''}`);

  const metodi = await prisma.metodoPagamento.findMany({
    where: { cassaId: null },
    orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
  });

  return (
    <>
      <Intestazione
        titolo="Metodi di pagamento"
        sottotitolo="Con cosa si pagano le quote del club"
      />
      <EsitoOnline esito={online} />
      <div className="card">
        <MetodiCassa cassa={{ id: null, nome: CASSA_CLUB }} metodi={metodi} />
      </div>
    </>
  );
}
