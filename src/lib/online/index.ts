import { revalidatePath } from 'next/cache';
import type { TipoMetodo } from '@prisma/client';
import { prisma } from '../db';
import { decifra } from '../segreti';
import { quoteTutteSaldate } from '../casse';
import { fmtEuro, nomeCompleto } from '../format';
import { marchio } from '../mia-squadra';
import { indirizzoPubblico } from '../posta';
import { avvisaPersona } from '../avvisi';
import { chiIncassa } from '../avviso-pagamento';
import { calcolaTrattenuta } from '../trattenuta';
import { ErroreServizio, type Chiavi, type Situazione } from './tipi';
import { guardaPaypal, iniziaPaypal } from './paypal';
import { guardaSatispay, iniziaSatispay, ritiraSatispay } from './satispay';

/**
 * I pagamenti fatti su PayPal o Satispay con l'account business.
 *
 * Tre modi di sapere com'è andata, e tutti passano da `controlla`: chi paga che
 * torna dal loro sito, l'avviso di Satispay, e il giro dei lavori ogni pochi
 * minuti per chi ha chiuso il telefono a metà. Nessuno dei tre viene creduto
 * sulla parola: si chiede sempre a loro, con le nostre chiavi.
 *
 * Regola sopra tutte: **un pagamento riuscito si registra sempre, e una volta
 * sola.** Se la quota intanto è stata saldata in altro modo, diventa credito.
 */
const centesimi = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const serveChiavi = (t: TipoMetodo) => t === 'PAYPAL' || t === 'SATISPAY';

const INCLUDI = {
  metodo: { include: { collegamento: true } },
  payment: { select: { id: true, status: true, importo: true, pagato: true } },
} as const;

const leggiOnline = (id: string) =>
  prisma.pagamentoOnline.findUnique({ where: { id }, include: INCLUDI });
type Online = NonNullable<Awaited<ReturnType<typeof leggiOnline>>>;

function chiaviDi(p: Pick<Online, 'metodo' | 'prova'>): Chiavi {
  const c = p.metodo?.collegamento;
  // cambiato ambiente a metà: con le chiavi di adesso non si saprebbe niente
  if (!c || p.metodo!.prova !== p.prova) {
    throw new ErroreServizio('Il metodo di pagamento non è più collegato.', 'CHIAVI');
  }
  return { prova: p.prova, chiaveId: c.chiaveId, segreto: decifra(c.segreto) };
}

const residuo = (p: { importo: unknown; pagato: unknown }) =>
  centesimi(Number(p.importo) - Number(p.pagato));
const aperta = (s: string) => s === 'DA_PAGARE' || s === 'PARZIALE';

/** Inizia un pagamento e dice dove andare a farlo. */
export async function inizia(q: {
  metodoId: string;
  userId: string;
  cassaId: string | null;
  paymentId: string | null;
  importo: number;
  descrizione: string;
}): Promise<string> {
  const base = await indirizzoPubblico();
  if (!base) throw new ErroreServizio('Il gestionale non sa il proprio indirizzo pubblico.');
  const metodo = await prisma.metodoPagamento.findUniqueOrThrow({
    where: { id: q.metodoId },
    include: { collegamento: true },
  });
  const chiavi = chiaviDi({ metodo, prova: metodo.prova });

  // prima la nostra riga, poi la chiamata: se si rompe a metà resta la traccia
  const p = await prisma.pagamentoOnline.create({
    data: {
      metodoId: q.metodoId,
      userId: q.userId,
      cassaId: q.cassaId,
      paymentId: q.paymentId,
      prova: metodo.prova,
      importo: q.importo,
    },
  });
  const qui = `${base}/api/paga/${p.id}`;
  try {
    const richiesta = {
      id: p.id,
      importo: q.importo,
      descrizione: q.descrizione,
      squadra: (await marchio()).nome,
      ritorno: `${qui}/ritorno`,
      annulla: `${qui}/ritorno?annulla=1`,
      avviso: `${qui}/avviso`,
    };
    const fatto =
      metodo.tipo === 'PAYPAL'
        ? await iniziaPaypal(chiavi, richiesta)
        : await iniziaSatispay(chiavi, richiesta);
    await prisma.pagamentoOnline.update({ where: { id: p.id }, data: fatto });
    return fatto.indirizzo;
  } catch (e) {
    await annulla(p.id, (e as Error).message);
    throw e;
  }
}

const annulla = (id: string, motivo: string) =>
  prisma.pagamentoOnline.updateMany({
    where: { id, stato: { in: ['APERTO', 'IN_ATTESA'] } },
    data: { stato: 'ANNULLATO', motivo: motivo.slice(0, 300), chiusoIl: new Date() },
  });

/**
 * Chiede com'è andata e mette in pari il gestionale.
 *
 * `rinuncia`: chi paga è tornato indietro, o ricomincia con un altro metodo.
 */
export async function controlla(
  id: string,
  { rinuncia = false } = {},
): Promise<'PAGATO' | 'IN_ATTESA' | 'APERTO' | 'ANNULLATO'> {
  const p = await leggiOnline(id);
  if (!p || !p.esternoId) return 'ANNULLATO';
  if (p.stato === 'PAGATO' || p.stato === 'ANNULLATO') return p.stato;

  const chiavi = chiaviDi(p);
  const rif = { id: p.id, esternoId: p.esternoId };
  let s: Situazione;
  if (p.metodo!.tipo === 'PAYPAL') {
    // si incassa solo se la quota lo aspetta ancora, e per quella cifra
    const serve =
      p.prova ||
      (!!p.payment && aperta(p.payment.status) && residuo(p.payment) >= Number(p.importo) - 0.001);
    s = await guardaPaypal(chiavi, rif, serve && !rinuncia);
    // da noi non si incassa più: l'ordine non approvato muore da solo
    if (rinuncia && s.stato === 'APERTO') {
      s = { stato: 'ANNULLATO', motivo: 'Lasciato a metà.' };
    }
  } else {
    s = rinuncia ? await ritiraSatispay(chiavi, rif) : await guardaSatispay(chiavi, rif);
  }

  if (s.stato === 'PAGATO') await registra(p, s);
  else if (s.stato === 'ANNULLATO') await annulla(p.id, s.motivo);
  else if (s.stato === 'IN_ATTESA') {
    await prisma.pagamentoOnline.updateMany({
      where: { id: p.id, stato: 'APERTO' },
      data: { stato: 'IN_ATTESA', riferimento: s.riferimento },
    });
  }
  return s.stato;
}

/** I soldi sono arrivati: la quota si salda, e quello che avanza è credito. */
async function registra(p: Online, s: Extract<Situazione, { stato: 'PAGATO' }>) {
  const m = p.metodo!;
  const suMetodo = m.trattenutaPerc != null || m.trattenutaFissa != null;
  const tariffa = Math.min(
    s.importo,
    s.tariffa ??
      (suMetodo
        ? calcolaTrattenuta(s.importo, {
            perc: Number(m.trattenutaPerc ?? 0),
            fissa: Number(m.trattenutaFissa ?? 0),
          })
        : 0),
  );

  const esito = await prisma.$transaction(async (tx) => {
    // il primo che arriva lo prende, gli altri trovano già fatto. Anche da
    // annullato: se i soldi sono arrivati lo stesso, contano quelli
    const preso = await tx.pagamentoOnline.updateMany({
      where: { id: p.id, stato: { not: 'PAGATO' } },
      data: { stato: 'PAGATO', riferimento: s.riferimento, chiusoIl: new Date(), motivo: null },
    });
    if (preso.count === 0 || p.prova) return null;

    // la riga della quota resta ferma finché non si è scritto: due pagamenti
    // insieme non possono contare lo stesso residuo
    if (p.paymentId) {
      await tx.$queryRaw`SELECT 1 FROM "Payment" WHERE "id" = ${p.paymentId} FOR UPDATE`;
    }
    const quota = p.paymentId ? await tx.payment.findUnique({ where: { id: p.paymentId } }) : null;
    const suQuota =
      quota && aperta(quota.status) ? Math.min(s.importo, Math.max(0, residuo(quota))) : 0;
    const avanza = centesimi(s.importo - suQuota);
    let saldata = false;

    if (quota && suQuota > 0) {
      const pagato = centesimi(Number(quota.pagato) + suQuota);
      saldata = pagato + 0.001 >= Number(quota.importo);
      await tx.payment.update({
        where: { id: quota.id },
        data: {
          pagato,
          commissione: centesimi(Number(quota.commissione) + Math.min(tariffa, suQuota)),
          status: saldata ? 'PAGATO' : 'PARZIALE',
          pagatoIl: saldata ? new Date() : null,
          metodoId: p.metodoId,
          ...(saldata ? { dichiaratoIl: null } : {}),
        },
      });
    }
    if (avanza > 0.001) {
      await tx.movimentoCredito.create({
        data: {
          userId: p.userId,
          cassaId: p.cassaId,
          tipo: 'VERSAMENTO',
          importo: avanza,
          commissione: centesimi(tariffa - Math.min(tariffa, suQuota)),
          metodoId: p.metodoId,
          descrizione: `Pagato con ${m.nome} per una quota già chiusa`,
          note: `Movimento ${s.riferimento}`,
        },
      });
    }
    return { quota, saldata, avanza };
  });
  if (!esito) return;

  const { quota, saldata, avanza } = esito;
  // il posto si tiene pagando, come quando l'incasso lo registra la segreteria
  if (saldata && quota?.eventId && (await quoteTutteSaldate(quota.eventId, quota.userId))) {
    await prisma.eventRsvp.updateMany({
      where: { eventId: quota.eventId, userId: quota.userId, assegnazione: 'CONVOCATO' },
      data: { assegnazione: 'TITOLARE' },
    });
  }
  // era l'ultima cosa che mancava al rinnovo: si completa adesso, senza
  // aspettare che qualcuno riapra la pratica. Se non riesce, i soldi restano
  // registrati e si completa alla prima apertura, come sempre
  if (saldata && quota?.praticaId) {
    const { verificaPratica } = await import('../rinnovi');
    await verificaPratica(quota.praticaId).catch((e) =>
      console.error('[pagamenti online] pratica', quota.praticaId, (e as Error).message),
    );
    revalidatePath('/admin/rinnovi', 'layout');
  }
  await avvisaTutti(p, s.importo, quota?.descrizione ?? null, avanza).catch(() => null);
  for (const u of ['/pagamenti', '/dashboard', '/cassa', '/admin/cassa', '/admin/pagamenti']) {
    revalidatePath(u);
  }
  if (quota?.eventId) revalidatePath(`/calendario/${quota.eventId}`);
}

async function avvisaTutti(p: Online, importo: number, quota: string | null, avanza: number) {
  const chi = await prisma.user.findUnique({
    where: { id: p.userId },
    select: { nome: true, cognome: true, callsign: true },
  });
  if (!chi) return;
  const per = quota ? ` per «${quota}»` : '';
  const con = p.metodo!.nome;
  const resto = avanza > 0.001 ? avanza : 0;
  await avvisaPersona(p.userId, {
    titolo: 'Pagamento ricevuto',
    testo:
      `${fmtEuro(importo)} con ${con}${per}.` +
      (resto ? ` ${fmtEuro(resto)} non servivano più: sono tuo credito.` : ''),
    url: resto ? '/pagamenti#credito' : '/pagamenti',
    tag: `online-${p.id}`,
  }).catch(() => null);
  for (const id of await chiIncassa(p.cassaId)) {
    if (id === p.userId) continue;
    await avvisaPersona(id, {
      titolo: 'Pagamento arrivato',
      testo:
        `${nomeCompleto(chi)} ha pagato ${fmtEuro(importo)} con ${con}${per}. Già registrato.` +
        (resto ? ` ${fmtEuro(resto)} erano di troppo: sono diventati suo credito.` : ''),
      url: p.cassaId ? `/cassa?cassa=${p.cassaId}&filtro=pagati` : '/admin/pagamenti?filtro=pagati',
      tag: `online-${p.id}`,
    }).catch(() => null);
  }
}

/**
 * Prima di cambiare le chiavi di un metodo: chiude i pagamenti lasciati a metà,
 * finché si può ancora chiedere com'è andata. Dice se ne resta qualcuno vivo.
 */
export async function liberaMetodo(metodoId: string): Promise<boolean> {
  const vivi = await prisma.pagamentoOnline.findMany({
    where: { metodoId, prova: false, stato: { in: ['APERTO', 'IN_ATTESA'] } },
    select: { id: true },
  });
  for (const p of vivi) {
    const s = await controlla(p.id, { rinuncia: true }).catch(() => 'APERTO' as const);
    if (s === 'APERTO' || s === 'IN_ATTESA') return false;
  }
  return true;
}

/**
 * Il giro dei lavori: chi ha pagato e non è tornato al gestionale, e PayPal
 * che ha finito di verificare. Gli abbandonati si chiudono dopo un giorno.
 */
export async function controllaOnline() {
  const vivi = await prisma.pagamentoOnline.findMany({
    where: { stato: { in: ['APERTO', 'IN_ATTESA'] } },
    orderBy: { creatoIl: 'asc' },
    take: 50,
    select: { id: true, creatoIl: true, stato: true, esternoId: true },
  });
  let pagati = 0;
  let errori = 0;
  for (const p of vivi) {
    const vecchio = Date.now() - p.creatoIl.getTime() > 24 * 3600_000;
    if (!p.esternoId) {
      if (vecchio) await annulla(p.id, 'Mai iniziato.');
      continue;
    }
    try {
      const s = await controlla(p.id, { rinuncia: vecchio && p.stato === 'APERTO' });
      if (s === 'PAGATO') pagati++;
    } catch (e) {
      errori++;
      // le chiavi non ci sono più: dopo tre giorni resta scritto da guardare a mano
      const giorni = (Date.now() - p.creatoIl.getTime()) / 86_400_000;
      if (e instanceof ErroreServizio && e.codice === 'CHIAVI' && giorni > 3) {
        await annulla(p.id, 'Non più verificabile: se serve, cercalo sul conto.');
      }
      console.error('[pagamenti online]', p.id, (e as Error).message);
    }
  }
  return { guardati: vivi.length, pagati, errori };
}
