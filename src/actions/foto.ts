'use server';

import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { creaMiniatura } from '@/lib/miniature';
import path from 'path';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { UPLOAD_DIR, eliminaAllegato } from '@/lib/storage';

const MAX_BYTE = 1_500_000; // il ritaglio arriva già ridotto: 1,5 MB bastano

type Campo = 'fotoPath' | 'copertinaPath';

/**
 * Salva un'immagine del profilo. Arriva già ritagliata dal browser, in base64:
 * qui si controlla soltanto che sia davvero un'immagine e si scrive nel volume
 * degli allegati, fuori da `public/`.
 */
async function salvaImmagine(dati: string | null, campo: Campo): Promise<{ errore?: string }> {
  const me = await requireUser();
  const utente = await prisma.user.findUniqueOrThrow({
    where: { id: me.id },
    select: { fotoPath: true, copertinaPath: true },
  });
  const vecchia = utente[campo];

  let nuova: string | null = null;
  if (dati !== null) {
    const intestazione = String(dati).match(/^data:image\/(jpeg|png|webp);base64,/);
    if (!intestazione) return { errore: 'Formato non riconosciuto: serve un’immagine.' };

    const buffer = Buffer.from(dati.slice(intestazione[0].length), 'base64');
    if (buffer.length === 0) return { errore: 'Immagine vuota.' };
    if (buffer.length > MAX_BYTE) {
      return { errore: 'Immagine troppo grande: riprova con meno zoom.' };
    }

    const cartella = path.join(UPLOAD_DIR, 'foto');
    await mkdir(cartella, { recursive: true });
    const nome = `${randomUUID()}.jpg`;
    await writeFile(path.join(cartella, nome), buffer);
    nuova = path.posix.join('foto', nome);
  }

  await prisma.user.update({ where: { id: me.id }, data: { [campo]: nuova } });
  // la vecchia non serve più: la togliamo per non riempire il disco
  if (vecchia) await eliminaAllegato(vecchia);
  // la copia piccola per avatar ed elenchi, subito
  if (nuova && campo === 'fotoPath') await creaMiniatura(nuova);

  revalidatePath('/profilo');
  revalidatePath('/admin/operatori');
  return {};
}

/** La foto del profilo; niente dati = si toglie. */
export async function salvaFotoProfilo(dati: string | null) {
  return salvaImmagine(dati, 'fotoPath');
}

/** La copertina del profilo; niente dati = si toglie. */
export async function salvaCopertina(dati: string | null) {
  return salvaImmagine(dati, 'copertinaPath');
}
