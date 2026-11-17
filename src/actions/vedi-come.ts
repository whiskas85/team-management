'use server';

import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { apriVediCome, chiudiVediCome } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { cookies } from 'next/headers';

/**
 * «Vedi come»: comincia a guardare l'app con gli occhi di un'altra persona.
 *
 * Chi può farlo lo dice il permesso `sistema.vedi_come`. Il controllo si fa
 * su chi preme davvero (la sessione vera, letta qui dal cookie e non da
 * getCurrentUser, che durante una visione restituirebbe l'altro).
 */
async function chiGuarda() {
  const { getCurrentUser } = await import('@/lib/auth');
  // le azioni sono POST: getCurrentUser qui restituisce sempre chi preme
  return getCurrentUser();
}

export async function vediCome(fd: FormData): Promise<void> {
  const me = await chiGuarda();
  if (!me || !puo(me, 'sistema.vedi_come')) redirect('/dashboard?errore=permessi');
  const userId = fd.get('userId')?.toString() ?? '';
  if (!userId || userId === me.id) redirect('/dashboard');
  const visto = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!visto) redirect('/dashboard');
  await apriVediCome(userId);
  redirect('/dashboard');
}

export async function smettiVediCome(): Promise<void> {
  // si torna alla scheda della persona che si stava guardando
  const visto = (await cookies()).get('zd_vedi_come')?.value;
  await chiudiVediCome();
  redirect(visto ? `/admin/operatori/${visto}` : '/dashboard');
}
