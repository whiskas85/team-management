import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { indirizzoVedibile } from '@/lib/vedi';
import { Visore } from '@/components/Visore';

export const dynamic = 'force-dynamic';

/**
 * Il visore degli allegati, dentro l'app: «Indietro» riporta dov'eri. Chi può
 * vedere il file lo decide, come sempre, l'indirizzo del file stesso.
 */
export default async function VediPage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string; t?: string }>;
}) {
  await requireUser();
  const { u, t } = await searchParams;
  if (!indirizzoVedibile(u)) notFound();
  return <Visore indirizzo={u} titolo={(t || 'Allegato').slice(0, 200)} />;
}
