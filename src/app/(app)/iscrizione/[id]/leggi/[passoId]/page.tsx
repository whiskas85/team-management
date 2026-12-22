import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { Intestazione } from '@/components/ui';
import { Icona } from '@/components/Icona';
import { BottoneModale } from '@/components/Modale';
import { FirmaDito } from '@/components/FirmaDito';
import { LettorePdf } from '@/components/LettorePdf';

export const dynamic = 'force-dynamic';

/**
 * Il documento da firmare, letto dentro l'app: le pagine una sotto l'altra e,
 * in fondo sempre in vista, «Firma». Firmato, si torna all'iscrizione. Aprire
 * il PDF a parte, sul telefono, faceva chiudere l'app tornando indietro.
 */
export default async function LeggiDocumentoPage({
  params,
}: {
  params: Promise<{ id: string; passoId: string }>;
}) {
  const me = await requireUser();
  const { id, passoId } = await params;
  const pr = await prisma.praticaIscrizione.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      stato: true,
      modelloId: true,
      risposte: { where: { passoId }, select: { filePath: true } },
    },
  });
  if (!pr || pr.userId !== me.id) notFound();
  const passo = await prisma.passoIscrizione.findFirst({
    where: { id: passoId, modelloId: pr.modelloId, tipo: 'FIRMA' },
    select: { id: true, titolo: true },
  });
  if (!passo) notFound();
  const torna = `/iscrizione/${pr.id}?p=${passo.id}`;
  // già firmato o pratica chiusa: qui non c'è più niente da fare. È lo stesso
  // indirizzo a cui porta `FirmaDito`: chi arriva prima, si finisce lì
  if (pr.risposte[0]?.filePath) redirect(`/iscrizione/${pr.id}?firmato=${passo.id}`);
  if (pr.stato !== 'ACCETTATA') redirect(torna);
  const u = await prisma.user.findUnique({
    where: { id: me.id },
    select: { nome: true, cognome: true },
  });

  return (
    <div className="mx-auto max-w-3xl">
      <Intestazione titolo={passo.titolo} sottotitolo="Leggilo fino in fondo, poi firma" />
      <LettorePdf src={`/api/rinnovi/${pr.id}/${passo.id}`} chiave={`${pr.id}-${passo.id}`} />
      <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-40 mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line rounded-lg bg-surface px-2 py-3 md:bottom-0">
        <Link href={torna} className="btn-ghost">
          Torna all&apos;iscrizione
        </Link>
        <BottoneModale
          etichetta="Firma"
          icona="modifica"
          titolo={passo.titolo}
          className="btn-primary"
        >
          <FirmaDito
            praticaId={pr.id}
            passoId={passo.id}
            chi={`${u?.nome ?? ''} ${u?.cognome ?? ''}`.trim()}
          />
        </BottoneModale>
      </div>
    </div>
  );
}
