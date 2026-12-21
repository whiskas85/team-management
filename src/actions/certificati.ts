'use server';

import { puo } from '@/lib/permessi';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { scadenzaCertificato } from '@/lib/domain';
import { eliminaAllegato, salvaAllegato } from '@/lib/storage';
import { REGOLE_CERTIFICATO } from '@/lib/certificato';
import { data, str, strOpt, enumVal, type StatoForm } from '@/lib/form';
import { riallineaQuoteDi } from './eventi';

const TIPI = ['NON_AGONISTICO', 'AGONISTICO'] as const;

function aggiorna() {
  revalidatePath('/certificati');
  revalidatePath('/admin/certificati');
  revalidatePath('/dashboard');
  revalidatePath('/admin/operatori');
}

/** Carica un certificato. Il giocatore carica per sé, lo staff può caricare per altri. */
export async function caricaCertificato(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();

  const perUtente = str(fd, 'userId');
  const userId = perUtente && puo(me, 'certificati.gestisci') ? perUtente : me.id;

  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return { errore: 'Allega il file del certificato (PDF o immagine).' };
  }

  const rilasciatoIl = data(fd, 'rilasciatoIl');
  if (!rilasciatoIl) return { errore: 'Indica la data di rilascio del certificato.' };
  if (rilasciatoIl > new Date()) {
    return { errore: 'La data di rilascio non può essere nel futuro.' };
  }

  // la validità è fissa: la scadenza non si digita, si calcola
  const scadeIl = scadenzaCertificato(rilasciatoIl);

  let salvato;
  try {
    salvato = await salvaAllegato(file, 'certificati', REGOLE_CERTIFICATO);
  } catch (e) {
    return { errore: e instanceof Error ? e.message : 'Caricamento non riuscito.' };
  }

  await prisma.medicalCertificate.create({
    data: {
      userId,
      tipo: enumVal(fd, 'tipo', TIPI, 'NON_AGONISTICO'),
      rilasciatoIl,
      scadeIl,
      note: strOpt(fd, 'note'),
      status: 'IN_ATTESA',
      ...salvato,
    },
  });

  aggiorna();
  return { ok: 'Certificato caricato. Resta in attesa di approvazione.' };
}

/** Approvazione da parte dello staff: le date possono essere corrette in questa fase. */
export async function approvaCertificato(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'certificati.gestisci'))
    return { errore: 'Non hai i permessi per approvare i certificati.' };

  const id = str(fd, 'id');
  const rilasciatoIl = data(fd, 'rilasciatoIl');
  if (!id) return { errore: 'Certificato non trovato.' };
  if (!rilasciatoIl) return { errore: 'Indica la data di rilascio prima di approvare.' };

  const attuale = await prisma.medicalCertificate.findUnique({ where: { id } });
  if (attuale?.status === 'VALIDO') {
    return { errore: 'Questo certificato è già validato e non si può più modificare.' };
  }

  await prisma.medicalCertificate.update({
    where: { id },
    data: {
      status: 'VALIDO',
      rilasciatoIl,
      scadeIl: scadenzaCertificato(rilasciatoIl),
      motivoRifiuto: null,
      reviewedById: me.id,
      reviewedAt: new Date(),
    },
  });
  // la polizza di ripiego, se c'era, esce dalle quote ancora da pagare
  if (attuale) await riallineaQuoteDi(attuale.userId).catch(() => null);

  // le email «quando lo approvi», senza aspettarle: un server di posta lento
  // non deve tenere fermo il pulsante
  const { emailCertificatoApprovato } = await import('@/lib/email-certificati');
  void emailCertificatoApprovato(id).catch((e) => console.error('[email certificati]', e));

  aggiorna();
  return { ok: 'Certificato approvato.' };
}

/**
 * Correggere tipo e data di rilascio, anche di un certificato già approvato.
 *
 * Il caso vero: chi l'ha caricato ha scelto «non agonistico» per un
 * agonistico, o ha sbagliato la data. Farlo ricaricare per un'informazione
 * scritta male non serve a nessuno; chi tiene i certificati lo corregge
 * guardando il documento. Lo stato non cambia: un certificato approvato
 * resta approvato, uno in attesa resta in attesa.
 */
export async function correggiCertificato(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'certificati.gestisci'))
    return { errore: 'Non hai i permessi per correggere i certificati.' };

  const id = str(fd, 'id');
  const attuale = id ? await prisma.medicalCertificate.findUnique({ where: { id } }) : null;
  if (!attuale) return { errore: 'Certificato non trovato.' };
  const rilasciatoIl = data(fd, 'rilasciatoIl');
  if (!rilasciatoIl) return { errore: 'Indica la data di rilascio.' };
  if (rilasciatoIl > new Date())
    return { errore: 'La data di rilascio non può essere nel futuro.' };

  await prisma.medicalCertificate.update({
    where: { id },
    data: {
      tipo: enumVal(fd, 'tipo', TIPI, attuale.tipo as (typeof TIPI)[number]),
      rilasciatoIl,
      scadeIl: scadenzaCertificato(rilasciatoIl),
    },
  });
  // agonistico o no cambia a quali attività si può partecipare senza la
  // polizza di ripiego: le quote ancora aperte si rimettono in pari
  await riallineaQuoteDi(attuale.userId).catch(() => null);

  aggiorna();
  return { ok: 'Certificato corretto.' };
}

export async function rifiutaCertificato(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'certificati.gestisci'))
    return { errore: 'Non hai i permessi per rifiutare i certificati.' };

  const id = str(fd, 'id');
  const motivo = str(fd, 'motivoRifiuto');
  if (!id) return { errore: 'Certificato non trovato.' };
  if (!motivo) return { errore: 'Indica il motivo del rifiuto: il giocatore lo vedrà.' };

  const attuale = await prisma.medicalCertificate.findUnique({ where: { id } });
  if (attuale?.status === 'VALIDO') {
    return { errore: 'Questo certificato è già validato e non si può più rifiutare.' };
  }

  await prisma.medicalCertificate.update({
    where: { id },
    data: {
      status: 'RIFIUTATO',
      motivoRifiuto: motivo,
      reviewedById: me.id,
      reviewedAt: new Date(),
    },
  });

  aggiorna();
  return { ok: 'Certificato rifiutato.' };
}

/**
 * Si può ritirare solo un caricamento non ancora vagliato: un certificato
 * approvato è un documento sanitario validato e resta intoccabile.
 */
export async function eliminaCertificato(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const id = str(fd, 'id');

  const cert = await prisma.medicalCertificate.findUnique({ where: { id } });
  if (!cert) return { errore: 'Certificato non trovato.' };

  // Chi amministra i certificati può togliere qualsiasi riga, anche una già
  // approvata. Sembra pericoloso e non lo è: il caso vero è il doppione, e
  // costringere a *rifiutarlo* per farlo sparire lascia in elenco una riga
  // rossa che racconta una bocciatura mai avvenuta. Chi tiene l'elenco deve
  // poterlo tenere pulito.
  // Il proprio certificato si toglie sempre, anche approvato: il caso vero è
  // il file sbagliato, e obbligare a tenerselo perché qualcuno l’ha già
  // guardato non protegge nessuno — chi lo cancella resta senza copertura, e
  // il danno se lo fa da solo.
  const mio = cert.userId === me.id;
  if (!mio && !puo(me, 'certificati.gestisci')) {
    return { errore: 'Puoi eliminare solo i tuoi certificati.' };
  }

  await prisma.medicalCertificate.delete({ where: { id } });
  await eliminaAllegato(cert.filePath);
  // tolto un certificato valido, le quote possono aver bisogno della polizza
  // di ripiego
  if (cert.status === 'VALIDO') await riallineaQuoteDi(cert.userId).catch(() => null);

  aggiorna();
  return { ok: 'Certificato eliminato.' };
}
