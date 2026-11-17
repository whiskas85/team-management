'use server';

import { puo } from '@/lib/permessi';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { bool, enumVal, num, str, strOpt, type StatoForm } from '@/lib/form';

const TIPI = ['BOSCHIVO', 'URBANO', 'CQB', 'INDOOR', 'MISTO'] as const;

/** Di chi è il campo, dalla scelta del modulo. */
function proprieta(scelta: string): { nostro: boolean; squadraId: string | null } {
  if (scelta === '') return { nostro: true, squadraId: null };
  if (scelta === 'terzi') return { nostro: false, squadraId: null };
  return { nostro: false, squadraId: scelta };
}

export async function salvaCampo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'squadra.campi')) return { errore: 'Solo l’admin può gestire i campi.' };

  const id = str(fd, 'id');
  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Il nome del campo è obbligatorio.' };

  const valori = {
    nome,
    tipo: enumVal(fd, 'tipo', TIPI, 'BOSCHIVO'),
    indirizzo: strOpt(fd, 'indirizzo'),
    citta: strOpt(fd, 'citta'),
    provincia: strOpt(fd, 'provincia'),
    lat: num(fd, 'lat'),
    lng: num(fd, 'lng'),
    // il modulo di un campo nostro (La mia squadra, primo accesso) non ha
    // gestore e contatti: quello che non arriva resta com'era, non si cancella
    referente: fd.has('referente') ? strOpt(fd, 'referente') : undefined,
    telefono: fd.has('telefono') ? strOpt(fd, 'telefono') : undefined,
    sito: fd.has('sito') ? strOpt(fd, 'sito') : undefined,
    costo: fd.has('costo') ? num(fd, 'costo') : undefined,
    note: strOpt(fd, 'note'),
    attivo: bool(fd, 'attivo'),
    // di chi è: «» nostro, «terzi» di nessuna squadra, altrimenti la squadra
    ...(fd.has('squadraId') ? proprieta(str(fd, 'squadraId')) : {}),
  };

  if (id) {
    await prisma.field.update({ where: { id }, data: valori });
  } else {
    await prisma.field.create({ data: valori });
  }

  revalidatePath('/admin/campi');
  revalidatePath('/admin/squadre', 'layout');
  revalidatePath('/admin/squadra');
  revalidatePath('/calendario');
  return { ok: id ? 'Campo aggiornato.' : 'Campo aggiunto.' };
}

export async function eliminaCampo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'squadra.campi')) return { errore: 'Solo l’admin può eliminare i campi.' };

  const id = str(fd, 'id');
  const usato = await prisma.event.count({ where: { fieldId: id } });
  if (usato > 0) {
    // il campo è legato allo storico: lo archiviamo invece di cancellarlo
    await prisma.field.update({ where: { id }, data: { attivo: false } });
    revalidatePath('/admin/campi');
    return { ok: `Campo usato in ${usato} eventi: archiviato anziché eliminato.` };
  }

  await prisma.field.delete({ where: { id } });
  revalidatePath('/admin/campi');
  redirect('/admin/campi');
}
