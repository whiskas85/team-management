import { puo } from './permessi';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { CAMPI_METODO } from './metodi-tipi';

/**
 * Le casse: quella del club e le altre.
 *
 * Non tutti i soldi delle attività sono del club. Un corso lo tiene Mario, e i
 * soldi del corso sono suoi: farli passare dalla segreteria per poi girarglieli
 * è lavoro doppio, e mescola conti che non sono della squadra. Per questo un
 * pagamento può stare in un'altra cassa, che ha i suoi metodi di pagamento e le
 * sue persone abilitate.
 *
 * La cassa del club non è una riga del database: è un pagamento *senza* cassa.
 * Tutto quello che c'era prima resta del club senza toccarlo, e ogni vista del
 * club — Cassa, Pagamenti, statistiche, pallini — si scrive «dove la cassa è
 * vuota».
 */

/** Le casse che questa persona gestisce: le trova nel menu, e vede solo quelle. */
export function casseGestite(userId: string) {
  return prisma.cassa.findMany({
    where: { gestori: { some: { id: userId } } },
    orderBy: [{ attiva: 'desc' }, { nome: 'asc' }],
    select: { id: true, nome: true, attiva: true },
  });
}

/**
 * Può mettere mano ai pagamenti di questa cassa?
 *
 * Quelli del club li gestiscono admin e segreteria, come sempre. Quelli di
 * un'altra cassa solo chi ne è gestore — nemmeno l'admin, per ora: sono i soldi
 * di un altro. La lista dei gestori è il posto dove un giorno aggiungerlo, se
 * servirà, senza toccare questa regola.
 */
export async function puoGestireCassa(
  me: { id: string; permessi: readonly string[] },
  cassaId: string | null,
): Promise<boolean> {
  if (!cassaId) return puo(me, 'pagamenti.gestisci');
  const gestita = await prisma.cassa.count({
    where: { id: cassaId, gestori: { some: { id: me.id } } },
  });
  return gestita > 0;
}

/** Chiusa per il gestionale: pagata, o gestita fuori. */
export const quotaChiusa = (status: string) => status === 'PAGATO' || status === 'NON_GESTITO';

/**
 * Ha chiuso tutto quello che deve per questa attività?
 *
 * Un'attività può avere più quote — il campo al club, l'istruttore a Mario — e
 * il posto in formazione si conferma quando sono saldate **tutte**: pagare il
 * club e non il corso non basta a scendere in campo. I rimborsi sono movimenti
 * a sé e non contano. Chi non ha nessuna quota non ha niente da chiudere.
 */
export async function quoteTutteSaldate(eventId: string, userId: string): Promise<boolean> {
  const quote = await prisma.payment.findMany({
    // un'annullata non si deve più: non tiene aperto il posto
    where: { eventId, userId, tipo: { not: 'RIMBORSO' }, status: { not: 'ANNULLATO' } },
    select: { status: true },
  });
  return quote.every((q) => quotaChiusa(q.status));
}

/** Il nome della cassa di partenza, quella del club. */
export const CASSA_CLUB = 'Cassa del club';


// ------------------------------------------------------ dove una persona riceve

/** Quello che serve per sapere come pagare una persona (`comePagare`). */
export const SELEZIONE_INCASSI = {
  id: true,
  metodiPersonali: {
    orderBy: [{ ordine: 'asc' }, { createdAt: 'asc' }],
    select: CAMPI_METODO,
  },
  cassaIncassi: {
    select: {
      id: true,
      attiva: true,
      gestori: { select: { id: true } },
      metodi: {
        // un account business collegato paga solo le quote: qui servono un
        // link o un IBAN
        where: { attivo: true, business: false },
        orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
        select: CAMPI_METODO,
      },
    },
  },
} satisfies Prisma.UserSelect;

type ConIncassi = Prisma.UserGetPayload<{ select: typeof SELEZIONE_INCASSI }>;

/**
 * La cassa in cui riceve, se vale ancora: accesa, e ancora sua da gestire. Chi
 * non la tiene più non ci deve trovare dentro i propri soldi.
 */
export const cassaIncassiDi = (u: Pick<ConIncassi, 'id' | 'cassaIncassi'>) =>
  u.cassaIncassi?.attiva && u.cassaIncassi.gestori.some((g) => g.id === u.id)
    ? u.cassaIncassi
    : null;

/** I metodi con cui pagarla: quelli della sua cassa, o i suoi. */
export function comePagare(u: ConIncassi) {
  const dellaCassa = cassaIncassiDi(u)?.metodi ?? [];
  return dellaCassa.length > 0 ? dellaCassa : u.metodiPersonali;
}
