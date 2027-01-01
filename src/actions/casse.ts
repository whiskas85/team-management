'use server';

import { puo } from '@/lib/permessi';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { str, type StatoForm } from '@/lib/form';
import { vedeAttivitaSquadra } from '@/lib/domain';
import { puoGestireCassa } from '@/lib/casse';

function aggiorna() {
  revalidatePath('/admin/casse');
  revalidatePath('/admin/pagamenti');
  revalidatePath('/cassa');
  revalidatePath('/pagamenti');
  revalidatePath('/profilo');
  revalidatePath('/admin/cassa');
}

/** Configura questa cassa: chi le configura tutte, o chi se l'è creata. */
async function puoConfigurare(me: { id: string; permessi: readonly string[] }, id: string) {
  if (puo(me, 'casse.gestisci')) return true;
  if (!id) return false;
  return (await prisma.cassa.count({ where: { id, titolareId: me.id } })) > 0;
}

/**
 * La cassa personale: ognuno se la crea dal suo profilo, e la gestisce da sé.
 *
 * Una a testa. È una cassa privata come le altre — metodi, quote, entrate e
 * uscite, crediti — con chi la crea già abilitato a gestirla.
 */
export async function creaCassaPersonale(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'casse.propria') || !vedeAttivitaSquadra(me.stato)) {
    return { errore: 'Il tuo ruolo non permette di creare una cassa personale.' };
  }
  const nome = str(fd, 'nome').slice(0, 80);
  if (!nome) return { errore: 'Dai un nome alla tua cassa.' };
  if (await prisma.cassa.count({ where: { titolareId: me.id } })) {
    return { errore: 'Hai già la tua cassa: la trovi nel menu.' };
  }
  if (await prisma.cassa.count({ where: { nome } })) {
    return { errore: `Esiste già una cassa chiamata «${nome}»: scegli un altro nome.` };
  }
  const nuova = await prisma.cassa.create({
    data: { nome, titolareId: me.id, gestori: { connect: { id: me.id } } },
  });
  await portaMetodi(me.id, nuova.id);
  // chi non aveva ancora scelto riceve qui: se l'è creata per i suoi soldi
  const scelta = await prisma.user.updateMany({
    where: { id: me.id, cassaIncassiId: null },
    data: { cassaIncassiId: nuova.id },
  });
  aggiorna();
  return {
    ok: scelta.count
      ? 'Cassa creata: da adesso ricevi qui anche i soldi che la squadra ti deve.'
      : 'Cassa creata.',
  };
}

/** I metodi della persona in una cassa che non ne ha: non si riscrivono due volte. */
async function portaMetodi(userId: string, cassaId: string) {
  if (await prisma.metodoPagamento.count({ where: { cassaId } })) return 0;
  const miei = await prisma.metodoPersonale.findMany({
    where: { userId },
    orderBy: [{ ordine: 'asc' }, { createdAt: 'asc' }],
  });
  await prisma.metodoPagamento.createMany({
    data: miei.map((m, ordine) => ({
      cassaId,
      ordine,
      nome: m.nome,
      tipo: m.tipo,
      intestatario: m.intestatario,
      iban: m.iban,
      link: m.link,
      istruzioni: m.istruzioni,
      selfService: true,
    })),
  });
  return miei.length;
}

/**
 * Dove ricevo i soldi che la squadra mi deve: in una cassa che gestisco, o
 * direttamente a me (vuota).
 */
export async function scegliCassaIncassi(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const cassaId = str(fd, 'cassaId') || null;
  if (!cassaId) {
    await prisma.user.update({ where: { id: me.id }, data: { cassaIncassiId: null } });
    aggiorna();
    return { ok: 'I soldi arrivano direttamente a te, con i tuoi metodi.' };
  }
  const cassa = await prisma.cassa.findUnique({ where: { id: cassaId } });
  if (!cassa || !(await puoGestireCassa(me, cassaId))) {
    return { errore: 'Puoi scegliere solo una cassa che gestisci.' };
  }
  if (!cassa.attiva) return { errore: 'Questa cassa è spenta: riaccendila, prima.' };
  const portati = await portaMetodi(me.id, cassaId);
  await prisma.user.update({ where: { id: me.id }, data: { cassaIncassiId: cassaId } });
  aggiorna();
  return {
    ok: portati
      ? `Ricevi in «${cassa.nome}»: ci ho portato i tuoi metodi.`
      : `Ricevi in «${cassa.nome}», con i suoi metodi.`,
  };
}

/**
 * Crea o rinomina una cassa.
 *
 * Le casse le configurano admin e segreteria; quella personale anche chi se
 * l'è creata (`creaCassaPersonale`), che la rinomina e la spegne da sé.
 */
export async function salvaCassa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');
  if (!(await puoConfigurare(me, id))) {
    return { errore: 'Le casse le configurano admin e segreteria.' };
  }

  const nome = str(fd, 'nome');
  if (!nome) return { errore: 'Dai un nome alla cassa, es. «Corso K9 — Mario Rossi».' };

  const omonima = await prisma.cassa.findUnique({ where: { nome } });
  if (omonima && omonima.id !== id) {
    return { errore: `Esiste già una cassa chiamata «${nome}».` };
  }

  if (id) {
    await prisma.cassa.update({
      where: { id },
      data: { nome, attiva: fd.get('attiva') !== null },
    });
    aggiorna();
    return { ok: 'Cassa aggiornata.' };
  }

  await prisma.cassa.create({ data: { nome } });
  aggiorna();
  return {
    ok: 'Cassa creata: adesso abilita chi la gestisce e aggiungi i suoi metodi di pagamento.',
  };
}

/**
 * Toglie una cassa, se non è mai servita.
 *
 * Una cassa con dei pagamenti dentro non si cancella: sparirebbe il filo fra
 * chi ha pagato e dove sono finiti i soldi. Si spegne, e chi la gestisce
 * continua a vedere quello che c'era.
 */
export async function eliminaCassa(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');
  if (!(await puoConfigurare(me, id))) {
    return { errore: 'Le casse le configurano admin e segreteria.' };
  }

  // anche una voce del tariffario la tiene in vita: cancellandola, la voce non
  // saprebbe più a chi mandare i soldi
  // i movimenti scritti a mano contano come i pagamenti: sono la sua storia
  const [pagamenti, movimenti, voci] = await Promise.all([
    prisma.payment.count({ where: { cassaId: id } }),
    prisma.movimentoCassa.count({ where: { cassaId: id } }),
    prisma.tariffa.count({ where: { cassaId: id } }),
  ]);
  const usata = pagamenti + movimenti;
  if (usata === 0 && voci > 0) {
    await prisma.cassa.update({ where: { id }, data: { attiva: false } });
    aggiorna();
    return {
      ok: `La cassa ha ${voci === 1 ? 'una voce' : `${voci} voci`} nel tariffario: spenta invece che eliminata.`,
    };
  }
  if (usata > 0) {
    await prisma.cassa.update({ where: { id }, data: { attiva: false } });
    aggiorna();
    return {
      ok: `La cassa ha ${usata === 1 ? 'un pagamento o movimento' : `${usata} pagamenti e movimenti`}: spenta invece che eliminata, così restano leggibili.`,
    };
  }

  await prisma.cassa.delete({ where: { id } });
  aggiorna();
  return { ok: 'Cassa eliminata.' };
}

/** Abilita una persona a gestire una cassa: da quel momento la trova nel suo menu. */
export async function abilitaGestore(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'casse.gestisci')) {
    return { errore: 'Chi gestisce le casse lo decidono admin e segreteria.' };
  }

  const cassaId = str(fd, 'cassaId');
  const userId = str(fd, 'userId');
  if (!userId) return { errore: 'Scegli chi abilitare.' };

  const persona = await prisma.user.findUnique({
    where: { id: userId },
    select: { nome: true, cognome: true, stato: true },
  });
  if (!persona || persona.stato === 'DISABILITATO') return { errore: 'Persona non trovata.' };

  await prisma.cassa.update({
    where: { id: cassaId },
    data: { gestori: { connect: { id: userId } } },
  });
  aggiorna();
  return { ok: `${persona.nome} ${persona.cognome} gestisce questa cassa: la trova nel suo menu.` };
}

/**
 * Toglie a una persona la gestione di una cassa.
 *
 * I pagamenti restano dove sono: cambia solo chi li può vedere e confermare.
 */
export async function togliGestore(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'casse.gestisci')) {
    return { errore: 'Chi gestisce le casse lo decidono admin e segreteria.' };
  }

  await prisma.cassa.update({
    where: { id: str(fd, 'cassaId') },
    data: { gestori: { disconnect: { id: str(fd, 'userId') } } },
  });
  aggiorna();
  return { ok: 'Non gestisce più questa cassa.' };
}
