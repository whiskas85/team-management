'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { bool, str, type StatoForm } from '@/lib/form';
import { MAX_MODELLO } from '@/lib/biglietti';
import { registraBiglietto, salvaModello } from '@/lib/biglietti-server';
import { eliminaAllegato } from '@/lib/storage';

async function gestore() {
  const me = await requireUser();
  return puo(me, 'biglietti.gestisci') ? me : null;
}

function aggiorna() {
  revalidatePath('/biglietti');
}

async function testoDel(fd: FormData) {
  const file = fd.get('modello');
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_MODELLO) throw new Error('Il modello è troppo grande: al massimo 8 MB.');
  return file.text();
}

export async function creaBiglietto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi per creare i biglietti.' };
  try {
    const svg = await testoDel(fd);
    if (!svg) return { errore: 'Carica il file del modello (SVG).' };
    const b = await registraBiglietto(str(fd, 'nome'), svg, false);
    const campi = (b.campi as unknown[]).length;
    return {
      ok: `Biglietto caricato, ancora spento: ${
        campi === 0
          ? 'è generico, senza campi'
          : `${campi} ${campi === 1 ? 'campo' : 'campi'} da compilare`
      }. Provalo con «Personalizza» e poi accendilo.`,
    };
  } catch (e) {
    return { errore: (e as Error).message };
  }
}

/** Il nome e, se ne arriva uno, un modello nuovo al posto del vecchio. */
export async function salvaBiglietto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi per modificare i biglietti.' };
  const id = str(fd, 'id');
  const prima = id ? await prisma.bigliettoAuguri.findUnique({ where: { id } }) : null;
  if (!prima) return { errore: 'Questo biglietto non c’è più.' };
  try {
    const svg = await testoDel(fd);
    const modello = svg ? await salvaModello(svg) : null;
    // il giorno della festa scelto qui vale più di quello scritto nel modello:
    // Pasqua e Carnevale cambiano ogni anno
    const festa = str(fd, 'festa').match(/^\d{4}-(\d{2})-(\d{2})$/);
    await prisma.bigliettoAuguri.update({
      where: { id },
      data: {
        nome: (str(fd, 'nome') || prima.nome).slice(0, 60),
        ...(modello ?? {}),
        ...(festa ? { meseFesta: Number(festa[1]), giornoFesta: Number(festa[2]) } : {}),
      },
    });
    if (modello) await eliminaAllegato(prima.modelloPath);
  } catch (e) {
    return { errore: (e as Error).message };
  }
  aggiorna();
  return { ok: 'Biglietto salvato.' };
}

/** Acceso: lo vedono tutti quelli che possono usare i biglietti. */
export async function accendiBiglietto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const attivo = bool(fd, 'attivo');
  const b = await prisma.bigliettoAuguri
    .update({ where: { id: str(fd, 'id') }, data: { attivo } })
    .catch(() => null);
  if (!b) return { errore: 'Questo biglietto non c’è più.' };
  aggiorna();
  return { ok: attivo ? `«${b.nome}» acceso: ora lo vedono tutti.` : `«${b.nome}» spento.` };
}

export async function eliminaBiglietto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const b = await prisma.bigliettoAuguri.delete({ where: { id: str(fd, 'id') } }).catch(() => null);
  if (!b) return { errore: 'Questo biglietto non c’è più.' };
  await eliminaAllegato(b.modelloPath);
  aggiorna();
  return { ok: `«${b.nome}» eliminato.` };
}
