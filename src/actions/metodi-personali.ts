'use server';

import { cassaIncassiDi, SELEZIONE_INCASSI } from '@/lib/casse';
import { leggiMetodo } from '@/lib/metodi-tipi';
import { puo } from '@/lib/permessi';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { str, strOpt, type StatoForm } from '@/lib/form';

/**
 * I metodi con cui una persona si fa pagare. Li scrive lei dal suo profilo;
 * l'admin può correggerli per lei. Nessun altro: è il suo conto.
 */
async function puoToccare(me: { id: string; permessi: readonly string[] }, userId: string) {
  return me.id === userId || puo(me, 'persone.metodi_altrui');
}

function aggiorna() {
  revalidatePath('/profilo');
  revalidatePath('/admin/cassa');
}

export async function salvaMetodoPersonale(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');
  const esistente = id ? await prisma.metodoPersonale.findUnique({ where: { id } }) : null;
  if (id && !esistente) return { errore: 'Metodo non trovato.' };
  const userId = esistente?.userId ?? (strOpt(fd, 'userId') || me.id);
  if (!(await puoToccare(me, userId))) return { errore: 'Puoi cambiare solo i tuoi metodi.' };

  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Scrivi il nome del metodo (es. Bonifico, PayPal, Satispay).' };
  const letto = leggiMetodo(fd);
  if ('errore' in letto) return letto;
  const dati = letto.dati;
  // vuoto non serve a chi deve pagare: almeno un dato ci vuole
  if (dati.tipo !== 'CONTANTI' && !dati.iban && !dati.link && !dati.istruzioni) {
    return { errore: 'Scrivi come pagarti: l’IBAN, il link PayPal o Satispay, il numero…' };
  }

  if (esistente) {
    await prisma.metodoPersonale.update({ where: { id }, data: { nome, ...dati } });
    aggiorna();
    return { ok: 'Metodo aggiornato.' };
  }
  // riceve in una sua cassa: il metodo nuovo va lì, l'elenco è uno solo
  // (ci si arriva da «Condividi» del telefono)
  const chi =
    userId === me.id
      ? await prisma.user.findUnique({ where: { id: me.id }, select: SELEZIONE_INCASSI })
      : null;
  const cassa = chi && cassaIncassiDi(chi);
  if (cassa) {
    const fondo = await prisma.metodoPagamento.aggregate({
      where: { cassaId: cassa.id },
      _max: { ordine: true },
    });
    await prisma.metodoPagamento.create({
      data: {
        cassaId: cassa.id,
        nome,
        ...dati,
        selfService: true,
        ordine: (fondo._max.ordine ?? -1) + 1,
      },
    });
    revalidatePath('/cassa');
    aggiorna();
    return { ok: 'Metodo aggiunto alla cassa in cui ricevi.' };
  }

  const ultimo = await prisma.metodoPersonale.aggregate({
    where: { userId },
    _max: { ordine: true },
  });
  await prisma.metodoPersonale.create({
    data: { userId, nome, ...dati, ordine: (ultimo._max.ordine ?? -1) + 1 },
  });
  aggiorna();
  return { ok: 'Metodo aggiunto: chi ti paga dalla cassa lo trova già pronto.' };
}

export async function eliminaMetodoPersonale(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const m = await prisma.metodoPersonale.findUnique({ where: { id: str(fd, 'id') } });
  if (!m) return { errore: 'Metodo non trovato.' };
  if (!(await puoToccare(me, m.userId))) return { errore: 'Puoi togliere solo i tuoi metodi.' };
  await prisma.metodoPersonale.delete({ where: { id: m.id } });
  aggiorna();
  return { ok: 'Metodo tolto.' };
}
