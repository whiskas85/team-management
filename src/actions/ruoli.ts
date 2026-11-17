'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { str, strOpt, type StatoForm } from '@/lib/form';
import {
  AZIONI,
  FABBRICA,
  RUOLI_FABBRICA,
  azione,
  chiaveValida,
  presetDi,
  puo,
  type RuoloFabbrica,
} from '@/lib/permessi';

/**
 * I ruoli si creano, si modificano, si eliminano, e quelli di fabbrica si
 * riportano alle impostazioni di partenza. Ogni modifica resta nel registro:
 * chi, quando, cosa.
 *
 * Due regole fisse:
 * - **l'Admin non si tocca**: può sempre tutto, così nessuno chiude fuori la
 *   squadra per sbaglio;
 * - **i ruoli di fabbrica non si eliminano**: si cambiano e si ripristinano.
 */

const TONI = ['ok', 'warn', 'danger', 'info', 'neutro'];

async function chiPuo() {
  const me = await requireUser();
  return puo(me, 'sistema.ruoli') ? me : null;
}

function aggiorna() {
  revalidatePath('/admin/ruoli', 'layout');
  revalidatePath('/', 'layout');
}

/** Le differenze fra due elenchi di permessi, in parole: per il registro. */
function differenze(prima: string[], dopo: string[]) {
  const nome = (k: string) => {
    const [base, ambito] = k.split(':');
    const t = azione(base)?.titolo ?? base;
    return ambito ? `${t} (solo le sue)` : t;
  };
  const aggiunte = dopo.filter((k) => !prima.includes(k)).map(nome);
  const tolte = prima.filter((k) => !dopo.includes(k)).map(nome);
  return [
    aggiunte.length ? `+ ${aggiunte.join(', ')}` : '',
    tolte.length ? `− ${tolte.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

async function registra(ruolo: { id: string | null; nome: string }, chiId: string, cosa: string) {
  await prisma.modificaRuolo.create({
    data: { ruoloId: ruolo.id, nomeRuolo: ruolo.nome, chiId, cosa },
  });
}

/** I permessi spuntati nel modulo, ripuliti: solo chiavi del catalogo. */
function leggiPermessi(fd: FormData) {
  const scelti = new Set(
    fd
      .getAll('permessi')
      .map((v) => v.toString())
      .filter(chiaveValida),
  );
  // «su tutto» e «solo le sue» insieme: vale il più largo
  for (const k of [...scelti]) {
    if (k.endsWith(':proprie') && scelti.has(k.split(':')[0])) scelti.delete(k);
  }
  return [...scelti].sort();
}

export async function creaRuolo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await chiPuo();
  if (!me) return { errore: 'Non puoi gestire i ruoli.' };
  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Dai un nome al ruolo.' };
  if (await prisma.ruolo.findUnique({ where: { nome } })) {
    return { errore: `Esiste già un ruolo «${nome}».` };
  }
  // si parte da zero o da una copia: duplicare è il modo più veloce per fare
  // «Segreteria, ma senza la cassa»
  const daId = strOpt(fd, 'daRuoloId');
  const da = daId ? await prisma.ruolo.findUnique({ where: { id: daId } }) : null;
  const permessi = da
    ? da.chiave === 'ADMIN'
      ? AZIONI.filter((a) => !a.attributo).map((a) => a.chiave)
      : da.permessi
    : [];
  const ultimo = await prisma.ruolo.aggregate({ _max: { ordine: true } });
  const nuovo = await prisma.ruolo.create({
    data: {
      nome,
      descrizione: strOpt(fd, 'descrizione'),
      tono: da?.tono ?? 'neutro',
      permessi,
      ordine: (ultimo._max.ordine ?? 0) + 1,
    },
  });
  await registra(nuovo, me.id, da ? `Creato come copia di «${da.nome}»` : 'Creato');
  aggiorna();
  redirect(`/admin/ruoli/${nuovo.id}`);
}

export async function salvaRuolo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await chiPuo();
  if (!me) return { errore: 'Non puoi gestire i ruoli.' };
  const r = await prisma.ruolo.findUnique({ where: { id: str(fd, 'id') } });
  if (!r) return { errore: 'Ruolo non trovato.' };
  if (r.chiave === 'ADMIN') return { errore: 'L’Admin può sempre tutto: non si modifica.' };

  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Il nome non può restare vuoto.' };
  if (nome !== r.nome && (await prisma.ruolo.findUnique({ where: { nome } }))) {
    return { errore: `Esiste già un ruolo «${nome}».` };
  }
  const tono = TONI.includes(str(fd, 'tono')) ? str(fd, 'tono') : r.tono;
  const permessi = leggiPermessi(fd);

  // Chi non è Admin non dà a un ruolo poteri che non ha: altrimenti
  // basterebbe dare un ruolo a sé stessi per salire.
  const sonoAdmin = me.ruoli.some((x) => x.chiave === 'ADMIN');
  if (!sonoAdmin) {
    const miei = new Set(me.permessi);
    const oltre = permessi.filter((k) => !r.permessi.includes(k) && !miei.has(k));
    if (oltre.length) {
      return { errore: 'Stai dando poteri che tu non hai: queste caselle le spunta un Admin.' };
    }
  }

  await prisma.ruolo.update({
    where: { id: r.id },
    data: { nome, descrizione: strOpt(fd, 'descrizione'), tono, permessi },
  });
  const cosa = [
    nome !== r.nome ? `Nome: «${r.nome}» → «${nome}»` : '',
    differenze(r.permessi, permessi),
  ]
    .filter(Boolean)
    .join(' · ');
  if (cosa) await registra({ id: r.id, nome }, me.id, cosa);
  aggiorna();
  return { ok: cosa ? 'Ruolo salvato.' : 'Niente da salvare: era già così.' };
}

export async function ripristinaRuolo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await chiPuo();
  if (!me) return { errore: 'Non puoi gestire i ruoli.' };
  const r = await prisma.ruolo.findUnique({ where: { id: str(fd, 'id') } });
  if (!r?.chiave || !(RUOLI_FABBRICA as readonly string[]).includes(r.chiave)) {
    return { errore: 'Solo i ruoli di fabbrica si ripristinano.' };
  }
  const chiave = r.chiave as RuoloFabbrica;
  const f = FABBRICA[chiave];
  const permessi = presetDi(chiave);
  // il nome di fabbrica, se nel frattempo nessun altro ruolo l'ha preso
  const nomeLibero = !(await prisma.ruolo.findFirst({
    where: { nome: f.nome, id: { not: r.id } },
  }));
  await prisma.ruolo.update({
    where: { id: r.id },
    data: {
      permessi,
      tono: f.tono,
      descrizione: f.descrizione,
      ...(nomeLibero ? { nome: f.nome } : {}),
    },
  });
  await registra(
    r,
    me.id,
    `Riportato alle impostazioni di fabbrica${differenze(r.permessi, permessi) ? ` · ${differenze(r.permessi, permessi)}` : ''}`,
  );
  aggiorna();
  return { ok: 'Ripristinato com’era all’inizio.' };
}

export async function eliminaRuolo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await chiPuo();
  if (!me) return { errore: 'Non puoi gestire i ruoli.' };
  const r = await prisma.ruolo.findUnique({
    where: { id: str(fd, 'id') },
    include: { _count: { select: { persone: true } } },
  });
  if (!r) return { errore: 'Ruolo non trovato.' };
  if (r.chiave) {
    return { errore: 'I ruoli di fabbrica non si eliminano: si modificano o si ripristinano.' };
  }
  await registra(
    { id: null, nome: r.nome },
    me.id,
    `Eliminato${r._count.persone ? ` (lo avevano ${r._count.persone} persone)` : ''}`,
  );
  await prisma.ruolo.delete({ where: { id: r.id } });
  aggiorna();
  redirect('/admin/ruoli');
}
