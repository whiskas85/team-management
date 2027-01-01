import { randomUUID } from 'crypto';
import { prisma } from './db';
import type { Avviso } from './push';

/**
 * Gli avvisi che non si salvano uno per uno: la pagina Notifiche li conta già
 * insieme («Pagamenti · 3 in attesa»), e tenerli anche singoli li mostrerebbe
 * due volte — e resterebbero lì dopo che un altro ha già risposto.
 */
const GIA_CONTATI = /^(incasso-|contatto-|registrazioni$|posta-(?!errore-))/;

/**
 * Tiene un avviso nella pagina Notifiche di queste persone, che il push ce
 * l'abbiano o no. Uno con lo stesso tag ancora aperto si aggiorna invece di
 * raddoppiare, come fa il telefono.
 *
 * Non si lamenta mai: se non si riesce a salvarlo, quello che si stava facendo
 * è andato a buon fine lo stesso.
 */
export async function salvaNotifiche(userIds: string[], avviso: Avviso): Promise<void> {
  if (avviso.tag && GIA_CONTATI.test(avviso.tag)) return;
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;

  const chiave = avviso.tag ?? `avviso-${randomUUID()}`;
  const dati = { titolo: avviso.titolo, testo: avviso.testo, url: avviso.url };
  try {
    await prisma.notifica.updateMany({
      where: { userId: { in: ids }, chiave },
      data: { ...dati, viva: false, arrivataIl: new Date() },
    });
    await prisma.notifica.createMany({
      data: ids.map((userId) => ({ userId, chiave, cosa: chiave, ...dati })),
      skipDuplicates: true,
    });
  } catch (e) {
    console.error('[notifiche]', e);
  }
}

/** Dopo un anno lo storico si dimentica: serve a ricordare, non ad archiviare. */
export async function dimenticaNotificheVecchie() {
  const unAnnoFa = new Date();
  unAnnoFa.setFullYear(unAnnoFa.getFullYear() - 1);
  const { count } = await prisma.notifica.deleteMany({ where: { chiusaIl: { lt: unAnnoFa } } });
  return { tolte: count };
}
