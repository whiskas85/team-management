'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { cifra } from '@/lib/segreti';
import { intOpt, str, type StatoForm } from '@/lib/form';
import { chiamaGoogle } from '@/lib/google-posti';

/**
 * La chiave di Google per la ricerca dei posti: si mette (provandola subito
 * con una ricerca vera), si cambia il limite del mese, si toglie.
 */

const MASSIMO = 5000; // le ricerche che Google regala ogni mese

export async function salvaChiaveMappe(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.mappe')) return { errore: 'La chiave di Google la mette l’admin.' };
  const limite = intOpt(fd, 'limiteMese') ?? 4500;
  if (limite < 0 || limite > MASSIMO)
    return { errore: `Il limite va da 0 a ${MASSIMO}: oltre, Google fa pagare.` };

  const prima = await prisma.chiaveMappe.findUnique({ where: { id: 'google' } });
  const chiave = str(fd, 'chiave').trim();
  if (!chiave && !prima) return { errore: 'Incolla la chiave di Google.' };

  // la chiave nuova si prova con una ricerca vera: salvata ma rifiutata da
  // Google sarebbe peggio di niente, perché sembrerebbe a posto
  let errore: string | null = null;
  if (chiave) {
    const prova = await chiamaGoogle(chiave, 'Piazza Castello Torino', { lat: 45.07, lng: 7.68 });
    errore = prova.errore ?? null;
    if (errore) return { errore: `Google non accetta la chiave: ${errore}` };
  }

  const mese = new Date().toISOString().slice(0, 7);
  await prisma.chiaveMappe.upsert({
    where: { id: 'google' },
    create: {
      chiaveCifrata: cifra(chiave),
      limiteMese: limite,
      mese,
      ricercheMese: 1, // la prova conta
      salvataDa: me.id,
      provatoIl: new Date(),
    },
    update: {
      limiteMese: limite,
      ...(chiave
        ? {
            chiaveCifrata: cifra(chiave),
            salvataDa: me.id,
            salvataIl: new Date(),
            provatoIl: new Date(),
            erroreProva: null,
            ricercheMese: prima?.mese === mese ? { increment: 1 } : 1,
            mese,
          }
        : {}),
    },
  });
  revalidatePath('/admin/mappe');
  return {
    ok: chiave
      ? 'Chiave provata e salvata: «Cerca» ora trova i posti con Google.'
      : 'Limite salvato.',
  };
}

export async function togliChiaveMappe(_prev: StatoForm, _fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'sistema.mappe')) return { errore: 'Lo fa l’admin.' };
  await prisma.chiaveMappe.deleteMany({ where: { id: 'google' } });
  revalidatePath('/admin/mappe');
  return { ok: 'Chiave tolta: si cerca solo su OpenStreetMap.' };
}
