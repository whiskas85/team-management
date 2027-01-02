'use server';

import { revalidatePath } from 'next/cache';
import { rispondiPassaggio, rispondiRichiesta } from '@/actions/macchine';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { provaAvviso } from '@/lib/push';
import { registraVoto } from '@/lib/sondaggi';
import { str, type StatoForm } from '@/lib/form';

/**
 * «Le notifiche mi arrivano?»
 *
 * Una domanda che senza questo pulsante non ha risposta: si resta ad aspettare
 * che succeda qualcosa di vero — una registrazione, un'attività — per
 * scoprire che non funzionava. Qui si prova subito, e se non funziona si legge
 * il motivo invece del silenzio.
 */
export async function provaNotifiche(_prev: StatoForm, _fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const esito = await provaAvviso(me.id);

  if (esito.dispositivi === 0) {
    return {
      errore:
        'Nessun dispositivo iscritto: attiva le notifiche qui sopra, e falle anche dal telefono — sono due iscrizioni diverse.',
    };
  }

  if (esito.arrivati === 0) {
    return { errore: `Non è arrivata a nessuno dei ${esito.dispositivi}: ${esito.motivo}.` };
  }

  return {
    ok:
      esito.arrivati === esito.dispositivi
        ? `Mandata a ${esito.arrivati} ${esito.arrivati === 1 ? 'dispositivo' : 'dispositivi'}: dovrebbe comparire adesso.`
        : `Arrivata a ${esito.arrivati} dispositivi su ${esito.dispositivi}. Sugli altri: ${esito.motivo}.`,
  };
}

/**
 * Una risposta data dalle scritte sotto a una notifica (`lib/notifiche-azioni`).
 *
 * Passa dalle stesse funzioni delle pagine: stesse regole, stessi avvisi agli
 * altri. La notifica la chiude il gestionale, quando vede che è fatta.
 */
export async function rispondiNotifica(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (me.vistoDa) return { errore: 'Con «Vedi come» si guarda e basta.' };
  const n = await prisma.notifica.findFirst({
    where: { id: str(fd, 'id'), userId: me.id, chiusaIl: null },
  });
  if (!n) return { errore: 'Questa notifica non aspetta più: ricarica la pagina.' };
  const azione = str(fd, 'azione');
  const id = n.cosa.slice(n.cosa.indexOf('-') + 1);

  let esito: StatoForm = { errore: 'Da qui non si può fare: apri la notifica.' };
  if (n.cosa.startsWith('sondaggio-')) {
    const voto = await registraVoto(me, id, [azione]);
    esito = voto.ok ? { ok: 'Risposta registrata.' } : { errore: voto.errore };
    revalidatePath('/sondaggi');
    revalidatePath(`/sondaggi/${id}`);
  } else if (n.cosa.startsWith('viaggio-') && (azione === 'accetta' || azione === 'rifiuta')) {
    const m = await prisma.macchina.findUnique({
      where: { id },
      select: {
        autistaId: true,
        passeggeri: { where: { stato: 'RICHIESTO' }, select: { userId: true } },
      },
    });
    const dati = new FormData();
    dati.set('id', id);
    dati.set('accetta', azione === 'accetta' ? '1' : '0');
    if (m?.autistaId === me.id) {
      // nel frattempo può aver chiesto anche un altro: non si sceglie a caso
      if (m.passeggeri.length !== 1)
        return { errore: 'Le richieste sono cambiate: apri il viaggio e rispondi da lì.' };
      dati.set('userId', m.passeggeri[0].userId);
      esito = await rispondiRichiesta({}, dati);
    } else {
      esito = await rispondiPassaggio({}, dati);
    }
  }
  revalidatePath('/notifiche');
  return esito;
}
