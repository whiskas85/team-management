'use server';

import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { puoGestireCassa } from '@/lib/casse';
import { controlla, inizia } from '@/lib/online';
import { ErroreServizio } from '@/lib/online/tipi';

/** `vai`: la pagina di PayPal o Satispay dove si paga. */
export type EsitoAvvio = { vai?: string; errore?: string; ok?: string };

const spiega = (e: unknown): EsitoAvvio => {
  if (e instanceof ErroreServizio) return { errore: e.message };
  console.error('[pagamenti online]', e);
  return { errore: 'Non è stato possibile iniziare il pagamento. Riprova fra poco.' };
};

/** «Paga con PayPal»: la propria quota, per quello che resta da pagare. */
export async function pagaOnline(paymentId: string, metodoId: string): Promise<EsitoAvvio> {
  const me = await requireUser();
  const q = await prisma.payment.findUnique({ where: { id: String(paymentId) } });
  if (!q || q.userId !== me.id || q.tipo === 'RIMBORSO') return { errore: 'Quota non trovata.' };
  if (q.status !== 'DA_PAGARE' && q.status !== 'PARZIALE') {
    return { errore: 'Questa quota non è più da pagare.' };
  }
  if (q.dichiaratoIl) {
    return { errore: 'Hai già segnalato di averla pagata: ritira la segnalazione, se non è così.' };
  }
  const m = await prisma.metodoPagamento.findUnique({ where: { id: String(metodoId) } });
  if (!m || !m.attivo || !m.selfService || !m.business || m.prova || m.cassaId !== q.cassaId) {
    return { errore: 'Con questo metodo non si può pagare adesso. Ricarica la pagina.' };
  }
  const importo = Math.round((Number(q.importo) - Number(q.pagato)) * 100) / 100;

  try {
    // un tentativo lasciato a metà si riprende o si chiude: due richieste
    // aperte insieme si potrebbero pagare tutte e due
    const prima = await prisma.pagamentoOnline.findMany({
      where: { paymentId: q.id, stato: { in: ['APERTO', 'IN_ATTESA'] }, esternoId: { not: null } },
      orderBy: { creatoIl: 'desc' },
    });
    for (const p of prima) {
      const riprendi =
        p.stato === 'APERTO' &&
        p.metodoId === m.id &&
        Number(p.importo) === importo &&
        Date.now() - p.creatoIl.getTime() < 45 * 60_000;
      const s = await controlla(p.id, { rinuncia: !riprendi });
      if (s === 'PAGATO') return { ok: 'Risulta già pagata: la quota si è aggiornata.' };
      if (s === 'IN_ATTESA') {
        return { errore: 'Il pagamento c’è già e PayPal lo sta verificando: si aggiorna da solo.' };
      }
      if (s === 'APERTO') {
        if (riprendi && p.indirizzo) return { vai: p.indirizzo };
        return { errore: 'C’è un altro pagamento in corso per questa quota. Riprova fra poco.' };
      }
    }
    return {
      vai: await inizia({
        metodoId: m.id,
        userId: me.id,
        cassaId: q.cassaId,
        paymentId: q.id,
        importo,
        descrizione: q.descrizione,
      }),
    };
  } catch (e) {
    return spiega(e);
  }
}

/** Un pagamento finto da 1 €, con le chiavi di prova: lo fa chi configura. */
export async function provaCollegamento(metodoId: string): Promise<EsitoAvvio> {
  const me = await requireUser();
  const m = await prisma.metodoPagamento.findUnique({ where: { id: String(metodoId) } });
  const puoi =
    m &&
    (m.cassaId
      ? puo(me, 'casse.metodi') || (await puoGestireCassa(me, m.cassaId))
      : puo(me, 'metodi.club'));
  if (!puoi) return { errore: 'Non puoi gestire questo metodo.' };
  if (!m.business || !m.prova)
    return { errore: 'Il metodo non è collegato all’ambiente di prova.' };
  try {
    return {
      vai: await inizia({
        metodoId: m.id,
        userId: me.id,
        cassaId: m.cassaId,
        paymentId: null,
        importo: 1,
        descrizione: 'Prova del collegamento',
      }),
    };
  } catch (e) {
    return spiega(e);
  }
}
