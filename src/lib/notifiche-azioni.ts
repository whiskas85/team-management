import type { Notifica } from '@prisma/client';
import { prisma } from './db';
import { casaDi } from './macchine';
import { perChiPaga } from './metodi-tipi';

/**
 * Quello che si può fare di una notifica senza passare dalla sua pagina: le
 * scritte sotto, come sul telefono.
 *
 * Una scritta c'è solo se fa qualcosa **in più** del tocco sulla riga: o apre
 * già il modulo giusto («Carica certificato», «Paga»), o risponde da sola
 * («Accetta», «Sì»). Se porterebbe nello stesso posto della riga, non si mette.
 */
export type AzioneNotifica =
  | { testo: string; href: string }
  /** Si fa da qui: la chiave torna a `rispondiNotifica`, che ricontrolla tutto. */
  | { testo: string; chiave: string; conferma?: string };

const idDi = (n: { cosa: string }) => n.cosa.slice(n.cosa.indexOf('-') + 1);

export async function azioniNotifiche(
  userId: string,
  notifiche: Notifica[],
): Promise<Map<string, AzioneNotifica[]>> {
  const aperte = notifiche.filter((n) => n.daFare && !n.chiusaIl);
  const di = (prefisso: string) => aperte.filter((n) => n.cosa.startsWith(prefisso));
  const azioni = new Map<string, AzioneNotifica[]>();

  for (const n of di('certificato-'))
    azioni.set(n.id, [{ testo: 'Carica certificato', href: '/certificati?apri=certificato' }]);

  const quote = di('quota-');
  const sondaggi = di('sondaggio-');
  const viaggi = di('viaggio-');
  const [pagamenti, metodi, crediti, domande, macchine, io] = await Promise.all([
    quote.length
      ? prisma.payment.findMany({
          where: { id: { in: quote.map(idDi) }, userId, tipo: { not: 'RIMBORSO' } },
          select: { id: true, cassaId: true },
        })
      : [],
    quote.length
      ? prisma.metodoPagamento.findMany({ where: perChiPaga, select: { cassaId: true } })
      : [],
    quote.length
      ? prisma.movimentoCredito.groupBy({
          by: ['cassaId'],
          where: { userId },
          _sum: { importo: true },
        })
      : [],
    // solo le risposte che si danno senza guardare altro, come sul telefono:
    // su una data conta cosa hanno detto gli altri, e quello sta nella pagina
    sondaggi.length
      ? prisma.sondaggio.findMany({
          where: { id: { in: sondaggi.map(idDi) }, tipo: { in: ['PRESENZE', 'DECISIONE'] } },
          select: {
            id: true,
            opzioni: { orderBy: { ordine: 'asc' }, select: { id: true, testo: true } },
          },
        })
      : [],
    viaggi.length
      ? prisma.macchina.findMany({
          where: { id: { in: viaggi.map(idDi) } },
          select: {
            id: true,
            modo: true,
            autistaId: true,
            passeggeri: {
              where: { stato: { in: ['INVITATO', 'RICHIESTO'] } },
              select: { userId: true, stato: true },
            },
          },
        })
      : [],
    viaggi.length
      ? prisma.user.findUnique({
          where: { id: userId },
          select: { consensoIndirizzoIl: true, indirizzo: true, cap: true, citta: true },
        })
      : null,
  ]);
  // «passo a prenderti»: si accetta da qui solo se l'autista può già sapere dove
  const casaNota = !!io?.consensoIndirizzoIl && !!casaDi(io);

  for (const n of quote) {
    const p = pagamenti.find((x) => x.id === idDi(n));
    if (!p) continue;
    // senza un metodo né credito il «Paga» non c'è: si salda di persona
    const siPaga =
      metodi.some((m) => m.cassaId === p.cassaId) ||
      crediti.some((c) => c.cassaId === p.cassaId && Number(c._sum.importo) > 0);
    if (siPaga) azioni.set(n.id, [{ testo: 'Paga', href: `/pagamenti?apri=quota-${p.id}` }]);
  }

  for (const n of sondaggi) {
    const s = domande.find((x) => x.id === idDi(n));
    if (s)
      azioni.set(
        n.id,
        s.opzioni.slice(0, 3).map((o) => ({ testo: o.testo, chiave: o.id })),
      );
  }

  for (const n of viaggi) {
    const m = macchine.find((x) => x.id === idDi(n));
    if (!m) continue;
    const invitato = m.passeggeri.some((p) => p.userId === userId && p.stato === 'INVITATO');
    const chiedono = m.passeggeri.filter((p) => p.stato === 'RICHIESTO');
    // in due a chiedere, «Accetta» non direbbe chi: si sceglie nella pagina
    const unaRichiesta = m.autistaId === userId && chiedono.length === 1;
    if (!invitato && !unaRichiesta) continue;
    if (invitato && m.modo === 'PRENDO' && !casaNota) continue;
    azioni.set(n.id, [
      { testo: 'Accetta', chiave: 'accetta' },
      { testo: 'Rifiuta', chiave: 'rifiuta', conferma: 'Rifiutare il passaggio?' },
    ]);
  }
  return azioni;
}
