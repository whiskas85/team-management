'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { bool, str, type StatoForm } from '@/lib/form';
import { CHIAVI_EFFETTO, DURATA_MAX, DURATA_MIN, REGOLE_LOGO_FESTA } from '@/lib/feste';
import { eliminaAllegato, salvaAllegato } from '@/lib/storage';

async function gestore() {
  const me = await requireUser();
  return puo(me, 'squadra.feste') ? me : null;
}

/** «2026-12-08» → il giorno, a mezzanotte UTC: come lo salva una colonna DATE. */
function giorno(fd: FormData, k: string) {
  const m = str(fd, k).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function aggiorna() {
  // il logo e l'effetto stanno nell'intestazione di ogni pagina
  revalidatePath('/', 'layout');
}

/** Crea o modifica un effetto, col suo logo delle feste. */
export async function salvaEffetto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const id = str(fd, 'id');
  const nome = str(fd, 'nome');
  const tipo = str(fd, 'tipo');
  const dal = giorno(fd, 'dal');
  const al = giorno(fd, 'al');
  const durata = Number(str(fd, 'durata'));
  const ogniAnno = bool(fd, 'ogniAnno');
  if (!nome) return { errore: 'Dai un nome all’effetto: «Natale», «Pasqua»…' };
  if (!CHIAVI_EFFETTO.includes(tipo as never)) return { errore: 'Scegli l’effetto.' };
  if (!dal || !al) return { errore: 'Scegli il primo e l’ultimo giorno.' };
  // con «ogni anno» un periodo può scavalcare l'anno (31 dicembre – 6 gennaio)
  if (al < dal) return { errore: 'L’ultimo giorno viene prima del primo.' };
  if (!Number.isInteger(durata) || durata < DURATA_MIN || durata > DURATA_MAX)
    return { errore: `La durata va da ${DURATA_MIN} a ${DURATA_MAX} secondi.` };

  const prima = id ? await prisma.effettoFesta.findUnique({ where: { id } }) : null;
  if (id && !prima) return { errore: 'Questo effetto non c’è più.' };
  let logoPath: string | null | undefined;
  const file = fd.get('logo');
  if (file instanceof File && file.size > 0) {
    try {
      logoPath = (await salvaAllegato(file, 'feste', REGOLE_LOGO_FESTA)).filePath;
    } catch (e) {
      return { errore: (e as Error).message };
    }
  } else if (bool(fd, 'togliLogo')) logoPath = null;

  const valori = {
    nome,
    tipo,
    dal,
    al,
    ogniAnno,
    durata,
    attivo: bool(fd, 'attivo'),
    ...(logoPath !== undefined ? { logoPath } : {}),
  };
  if (prima) await prisma.effettoFesta.update({ where: { id: prima.id }, data: valori });
  else await prisma.effettoFesta.create({ data: valori });
  if (logoPath !== undefined && prima?.logoPath) await eliminaAllegato(prima.logoPath);
  aggiorna();
  return { ok: prima ? 'Effetto salvato.' : 'Effetto aggiunto.' };
}

/** Acceso o spento, con un tocco. */
export async function accendiEffetto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const id = str(fd, 'id');
  const attivo = str(fd, 'attivo') === '1';
  const e = await prisma.effettoFesta.update({ where: { id }, data: { attivo } }).catch(() => null);
  if (!e) return { errore: 'Questo effetto non c’è più.' };
  aggiorna();
  return { ok: attivo ? `«${e.nome}» acceso.` : `«${e.nome}» spento.` };
}

export async function eliminaEffetto(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: 'Non hai i permessi.' };
  const e = await prisma.effettoFesta.delete({ where: { id: str(fd, 'id') } }).catch(() => null);
  if (!e) return { errore: 'Questo effetto non c’è più.' };
  if (e.logoPath) await eliminaAllegato(e.logoPath);
  aggiorna();
  return { ok: `«${e.nome}» eliminato.` };
}
