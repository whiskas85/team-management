'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { bool, data, enumVal, str, type StatoForm } from '@/lib/form';
import { nomeCompleto } from '@/lib/format';
import { indirizzoPubblico, inviaEmail } from '@/lib/posta';
import { componiCorpo, riempi } from '@/lib/email-corpo';
import { stileDellaSquadra } from '@/lib/email-stile';
import { linkPubblici } from '@/lib/email-certificati';
import { marchio } from '@/lib/mia-squadra';
import {
  REGOLE_MODULO,
  destinatari,
  leggiSafeguarding,
  type Destinatari,
} from '@/lib/safeguarding';
import { eliminaAllegato, salvaAllegato } from '@/lib/storage';

async function gestore() {
  const me = await requireUser();
  return puo(me, 'safeguarding.gestisci') ? me : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Il modello e il Responsabile: quello che legge chiunque nella pagina. */
export async function salvaSafeguarding(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await gestore();
  if (!me) return { errore: 'Non hai i permessi.' };
  const responsabileEmail = str(fd, 'responsabileEmail');
  if (responsabileEmail && !EMAIL.test(responsabileEmail))
    return { errore: `L'email del Responsabile non sembra giusta: «${responsabileEmail}».` };
  // il modulo di segnalazione: uno nuovo prende il posto del vecchio
  const prima = await leggiSafeguarding();
  let modulo: { moduloPath: string | null; moduloNome: string | null } | null = null;
  const file = fd.get('modulo');
  if (file instanceof File && file.size > 0) {
    try {
      const f = await salvaAllegato(file, 'safeguarding', REGOLE_MODULO);
      modulo = { moduloPath: f.filePath, moduloNome: f.fileName };
    } catch (e) {
      return { errore: (e as Error).message };
    }
  } else if (bool(fd, 'togliModulo')) modulo = { moduloPath: null, moduloNome: null };
  const valori = {
    ...(modulo ?? {}),
    responsabileNome: str(fd, 'responsabileNome'),
    responsabileEmail,
    responsabileTelefono: str(fd, 'responsabileTelefono'),
    modello: str(fd, 'modello'),
    adottatoIl: data(fd, 'adottatoIl'),
    aggiornatoDa: nomeCompleto(me),
  };
  await prisma.safeguarding.upsert({
    where: { id: 'unico' },
    create: { id: 'unico', ...valori },
    update: valori,
  });
  if (modulo && prima?.moduloPath) await eliminaAllegato(prima.moduloPath);
  revalidatePath('/safeguarding');
  return { ok: 'Salvato.' };
}

/**
 * Manda a tutti (o a chi è in squadra) l'email col link al modello e i
 * contatti del Responsabile. Parte subito e lavora dopo la risposta: l'esito
 * si legge negli invii della pagina.
 */
export async function inviaSafeguarding(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await gestore();
  if (!me) return { errore: 'Non hai i permessi.' };
  const oggetto = str(fd, 'oggetto');
  const testo = str(fd, 'testo');
  const a = enumVal(fd, 'a', ['SQUADRA', 'TUTTI'] as const, 'SQUADRA') as Destinatari;
  if (!oggetto) return { errore: "Scrivi l'oggetto dell'email." };
  if (!testo) return { errore: "Scrivi il testo dell'email." };
  const sg = await leggiSafeguarding();
  if (!sg?.modello.trim()) return { errore: 'Prima scrivi il modello: è quello che si manda.' };
  if (!sg.responsabileNome || !sg.responsabileEmail)
    return { errore: 'Prima scrivi nome ed email del Responsabile.' };
  const chi = await destinatari(a);
  if (!chi.length) return { errore: 'Non c’è nessuno a cui mandarla.' };

  // il testo scritto diventa la proposta della prossima volta
  await prisma.safeguarding.update({
    where: { id: 'unico' },
    data: { emailOggetto: oggetto, emailTesto: testo },
  });
  const [{ nome: squadra }, base, stile, { logoUrl }] = await Promise.all([
    marchio(),
    indirizzoPubblico(),
    stileDellaSquadra().catch(() => null),
    linkPubblici(),
  ]);
  const invio = await prisma.invioSafeguarding.create({
    data: { da: nomeCompleto(me), oggetto: riempi(oggetto, { squadra }), a, totale: chi.length },
  });
  const comuni = {
    squadra,
    responsabile: sg.responsabileNome,
    emailResponsabile: sg.responsabileEmail,
    telefonoResponsabile: sg.responsabileTelefono || '—',
    link: base ? `${base}/login?dopo=/safeguarding` : '',
    logoUrl,
  };
  after(async () => {
    let partite = 0;
    const errori: string[] = [];
    for (const u of chi) {
      const valori = { ...comuni, nome: u.nome };
      const corpo = componiCorpo('MARKDOWN', testo, valori, stile);
      const esito = await inviaEmail({
        a: u.email,
        oggetto: riempi(oggetto, valori),
        testo: corpo.testo,
        html: corpo.html,
      }).catch((e: Error) => ({ errore: e.message }));
      if (esito.errore) errori.push(`${u.email}: ${esito.errore}`);
      else partite++;
      // un po' di respiro al server di posta: non è una corsa
      await new Promise((r) => setTimeout(r, 300));
    }
    await prisma.invioSafeguarding.update({
      where: { id: invio.id },
      data: {
        partite,
        fallite: errori.length,
        errori: errori.join('\n').slice(0, 5000),
        finitoIl: new Date(),
      },
    });
  });
  revalidatePath('/safeguarding');
  return {
    ok: `Partita: ${chi.length} email in invio. L'esito lo trovi qui sotto, negli invii.`,
  };
}
