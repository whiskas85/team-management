'use server';

import { redirect } from 'next/navigation';
import { inDemo } from '@/lib/ambiente';
import { scriviOspite, segnalaVisita } from '@/lib/demo-visite';
import type { StatoForm } from '@/lib/form';

const campo = (fd: FormData, k: string, max: number) =>
  String(fd.get(k) ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max);

/**
 * Chi prova la demo si presenta prima di entrare: nome, cognome, telefono,
 * email e, se vuole, la sua squadra. Restano nel suo browser (lib/demo-visite)
 * e arrivano a chi vende il gestionale, per poterlo ricontattare.
 */
export async function presentatiDemo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!inDemo) return { errore: 'Si usa solo nel portale demo.' };
  const nome = campo(fd, 'nome', 60);
  const cognome = campo(fd, 'cognome', 60);
  const telefono = campo(fd, 'telefono', 30);
  const email = campo(fd, 'email', 120).toLowerCase();
  const squadra = campo(fd, 'squadra', 80) || null;
  if (!nome || !cognome) return { errore: 'Scrivi nome e cognome.' };
  if (telefono.replace(/\D/g, '').length < 6) return { errore: 'Il telefono non sembra completo.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { errore: 'L’email non sembra giusta.' };
  // facoltativo: si entra anche senza, e chi riceve i dati sa che non deve
  // chiamarlo
  const contattabile = fd.get('consenso') === 'si';

  const ospite = { nome, cognome, telefono, email, squadra, contattabile };
  await scriviOspite(ospite);
  await segnalaVisita('PRESENTATO', undefined, ospite);
  redirect('/login');
}

/** «Non sei tu?»: si torna al modulo, per presentarsi con un altro nome. */
export async function cambiaOspiteDemo(): Promise<void> {
  if (!inDemo) return;
  await scriviOspite(null);
  redirect('/login');
}
