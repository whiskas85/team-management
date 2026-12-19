'use server';

import { staGuardando } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { filtroVisibilita } from '@/lib/query';
import type { StatoForm } from '@/lib/form';

/**
 * Registra che questa persona ha aperto quell'attività.
 *
 * Da qui si spegne il pallino delle novità: un'attività è nuova finché non la
 * si è aperta, e "aperta" vuol dire da te — se la guarda un altro, a te resta
 * segnalata.
 */
export async function segnaEventoLetto(eventId: string): Promise<void> {
  // guardando l'app come un altro non si segna niente: né a lui né a sé
  if (await staGuardando()) return;
  const me = await requireUser();

  const esiste = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!esiste) return;

  await prisma.letturaEvento.upsert({
    where: { eventId_userId: { eventId, userId: me.id } },
    create: { eventId, userId: me.id },
    update: { lettoIl: new Date() },
  });

  // il contatore vive nel menu, che è disegnato dal guscio: senza questo il
  // pallino resterebbe acceso fino al primo cambio pagina
  revalidatePath('/calendario', 'layout');
  revalidatePath('/dashboard');
}

/**
 * Tutte le attività nuove per me, segnate come lette in un colpo: quelle che
 * vedo, rilasciate, ancora da fare e mai aperte (la scheda «Nuove»).
 */
export async function segnaNuoveLette(_p: StatoForm, _fd: FormData): Promise<StatoForm> {
  if (await staGuardando()) return { errore: 'Stai guardando l’app come un altro: non si segna niente.' };
  const me = await requireUser();
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const nuove = await prisma.event.findMany({
    where: {
      AND: [
        filtroVisibilita(me.stato, puo(me, 'calendario.bozze'), me.id),
        {
          status: 'RILASCIATA',
          inizio: { gte: oggi },
          origineNascosta: false,
          letture: { none: { userId: me.id } },
        },
      ],
    },
    select: { id: true },
  });
  if (nuove.length) {
    await prisma.letturaEvento.createMany({
      data: nuove.map((e) => ({ eventId: e.id, userId: me.id })),
      skipDuplicates: true,
    });
  }
  revalidatePath('/calendario', 'layout');
  revalidatePath('/dashboard');
  return { ok: nuove.length === 1 ? 'Segnata come letta.' : `${nuove.length} attività segnate come lette.` };
}

/**
 * Registra che questo lettore ha aperto quella scheda.
 *
 * La lettura è per persona, non globale: se una registrazione la apre un
 * admin, gli altri devono comunque vedersela ancora segnalata.
 */
export async function segnaProfiloLetto(profiloId: string): Promise<void> {
  // guardando l'app come un altro non si segna niente: né a lui né a sé
  if (await staGuardando()) return;
  const me = await requireUser();
  if (!puo(me, 'persone.vedi') || profiloId === me.id) return;

  const esiste = await prisma.user.findUnique({ where: { id: profiloId }, select: { id: true } });
  if (!esiste) return;

  await prisma.letturaProfilo.upsert({
    where: { profiloId_lettoreId: { profiloId, lettoreId: me.id } },
    create: { profiloId, lettoreId: me.id },
    update: { lettoIl: new Date() },
  });

  revalidatePath('/admin/nuovi');
  revalidatePath('/dashboard');
}

/**
 * Registra che questa persona ha letto quei debriefing.
 *
 * Arrivano insieme perché nella pagina che li raccoglie si leggono insieme: il
 * testo è tutto lì, e uno che l'ha scorsa li ha visti davvero. Nella scheda di
 * un'attività invece ne arriva uno solo, che è quello che si sta guardando.
 */
export async function segnaDebriefingLetti(ids: string[]): Promise<void> {
  // guardando l'app come un altro non si segna niente: né a lui né a sé
  if (await staGuardando()) return;
  const me = await requireUser();
  if (ids.length === 0) return;

  const esistenti = await prisma.debriefing.findMany({
    where: { id: { in: ids }, pubblicato: true },
    select: { id: true },
  });

  await prisma.$transaction(
    esistenti.map((d) =>
      prisma.letturaDebriefing.upsert({
        where: { debriefingId_userId: { debriefingId: d.id, userId: me.id } },
        create: { debriefingId: d.id, userId: me.id },
        update: { lettoIl: new Date() },
      }),
    ),
  );

  // il contatore vive nel menu, disegnato dal guscio: senza questo il pallino
  // resterebbe acceso fino al primo cambio pagina
  revalidatePath('/debriefing', 'layout');
}

/**
 * Miei pagamenti è stata vista: quello che c'era non è più nuovo. La chiama la
 * pagina quando la si lascia, così le righe nuove restano in evidenza mentre
 * la si guarda.
 */
export async function segnaPagamentiVisti(): Promise<void> {
  // guardando l'app come un altro non si segna niente: né a lui né a sé
  if (await staGuardando()) return;
  const me = await requireUser();
  await prisma.user.update({ where: { id: me.id }, data: { pagamentiVistiIl: new Date() } });
  revalidatePath('/', 'layout');
}
