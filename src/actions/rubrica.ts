'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { bool, str, type StatoForm } from '@/lib/form';
import { emailValida, etichettaVoce, rubricaConUsi, type VoceRubrica } from '@/lib/rubrica';
import { diffondiProfilo } from '@/lib/federazione-coda';

const NEGATO = 'Non hai i permessi per gestire la rubrica.';

const gestore = async () => puo(await requireUser(), 'squadra.rubrica');

/** Le pagine che mostrano un indirizzo sono tante: si rileggono tutte. */
async function aggiorna(profilo = false) {
  revalidatePath('/', 'layout');
  // l'email della squadra la vedono anche le squadre collegate
  if (profilo) await diffondiProfilo().catch(() => null);
}

/**
 * Un indirizzo nuovo, dalla rubrica o al volo da un modulo che lo usa. Chi
 * compila quei moduli lo può aggiungere; cambiarlo e toglierlo no. Se c'è già,
 * si restituisce quello: non se ne fa un doppione.
 */
export async function aggiungiIndirizzo(
  nome: string,
  email: string,
): Promise<{ errore: string } | { voce: VoceRubrica; cera: boolean }> {
  const me = await requireUser();
  if (
    !puo(me, 'squadra.rubrica') &&
    !puo(me, 'squadra.configura') &&
    !puo(me, 'certificati.gestisci') &&
    !puo(me, 'nuovi.iscrizioni') &&
    !puo(me, 'safeguarding.gestisci') &&
    !puo(me, 'sistema.posta')
  )
    return { errore: NEGATO };
  const e = String(email).trim().toLowerCase();
  if (!emailValida(e) || e.length > 200) return { errore: 'Scrivi un indirizzo email intero.' };
  const select = { id: true, nome: true, email: true } as const;
  const gia = await prisma.indirizzoRubrica.findUnique({ where: { email: e }, select });
  if (gia) return { voce: gia, cera: true };
  const voce = await prisma.indirizzoRubrica.create({
    data: { nome: String(nome).trim().slice(0, 100), email: e },
    select,
  });
  return { voce, cera: false };
}

/** Dalla rubrica: una voce nuova, o quella con la matita. */
export async function salvaIndirizzo(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: NEGATO };
  const id = str(fd, 'id');
  const nome = str(fd, 'nome').slice(0, 100);
  const email = str(fd, 'email').toLowerCase();

  if (!id) {
    const esito = await aggiungiIndirizzo(nome, email);
    if ('errore' in esito) return esito;
    if (esito.cera) return { errore: `C’è già in rubrica: ${etichettaVoce(esito.voce)}.` };
    await aggiorna();
    return { ok: 'Indirizzo aggiunto.' };
  }

  if (!emailValida(email) || email.length > 200)
    return { errore: 'Scrivi un indirizzo email intero.' };
  const voce = await prisma.indirizzoRubrica.findUnique({
    where: { id },
    include: {
      squadra: { select: { id: true } },
      certificati: { select: { id: true } },
      inoltriA: { select: { id: true } },
      inoltriCc: { select: { id: true } },
      inoltriCcn: { select: { id: true } },
    },
  });
  if (!voce) return { errore: 'Indirizzo non trovato: ricarica la pagina.' };

  const vecchi = email === voce.email ? voce.precedenti : [...voce.precedenti, voce.email];
  const altra = await prisma.indirizzoRubrica.findUnique({ where: { email } });
  let resta = id;
  if (altra && altra.id !== id) {
    if (!bool(fd, 'unisci'))
      return {
        errore: `${email} è già in rubrica${altra.nome ? ` come «${altra.nome}»` : ''}. Per usarlo anche dove c’era ${voce.email}, spunta «Unisci le due voci».`,
      };
    // tutto quello che puntava a questa voce passa all'altra, e questa sparisce
    resta = altra.id;
    await prisma.$transaction([
      prisma.miaSquadra.updateMany({ where: { emailId: id }, data: { emailId: resta } }),
      prisma.safeguarding.updateMany({
        where: { responsabileEmailId: id },
        data: { responsabileEmailId: resta },
      }),
      prisma.casellaPosta.updateMany({ where: { mittenteId: id }, data: { mittenteId: resta } }),
      prisma.indirizzoRubrica.update({
        where: { id: resta },
        data: {
          nome: nome || altra.nome,
          precedenti: [...new Set([...altra.precedenti, ...vecchi])].filter((x) => x !== email),
          certificati: { connect: voce.certificati },
          inoltriA: { connect: voce.inoltriA },
          inoltriCc: { connect: voce.inoltriCc },
          inoltriCcn: { connect: voce.inoltriCcn },
        },
      }),
      prisma.indirizzoRubrica.delete({ where: { id } }),
    ]);
  } else {
    await prisma.indirizzoRubrica.update({
      where: { id },
      data: { nome, email, precedenti: [...new Set(vecchi)].filter((x) => x !== email) },
    });
  }
  await aggiorna(voce.squadra.length > 0 && email !== voce.email);

  if (email === voce.email) return { ok: 'Indirizzo salvato.' };
  const ora = (await rubricaConUsi()).find((v) => v.id === resta);
  const usi = ora?.usi.length ?? 0;
  const aMano = ora?.aMano.filter((l) => l.indirizzo !== email).length ?? 0;
  return {
    ok:
      `Indirizzo cambiato${usi ? ` in ${usi === 1 ? 'un posto' : `${usi} posti`}` : ''}.` +
      (aMano
        ? ` Il vecchio è ancora scritto a mano in ${aMano === 1 ? 'un altro posto' : `altri ${aMano} posti`}: li trovi sotto la voce.`
        : ''),
  };
}

/** Si toglie solo un indirizzo che non usa nessuno: se no una regola resterebbe senza. */
export async function eliminaIndirizzo(_p: StatoForm, fd: FormData): Promise<StatoForm> {
  if (!(await gestore())) return { errore: NEGATO };
  const id = str(fd, 'id');
  const voce = (await rubricaConUsi()).find((v) => v.id === id);
  if (!voce) return { errore: 'Indirizzo non trovato: ricarica la pagina.' };
  if (voce.usi.length)
    return {
      errore: `È ancora usato: ${voce.usi.map((u) => u.dove).join(', ')}. Toglilo prima da lì, o cambialo con la matita.`,
    };
  await prisma.indirizzoRubrica.delete({ where: { id } });
  await aggiorna();
  return { ok: 'Indirizzo tolto dalla rubrica.' };
}
