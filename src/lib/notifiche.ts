import { cache } from 'react';
import type { Notifica } from '@prisma/client';
import type { NomeIcona } from '@/components/Icona';
import type { VoceMenu } from '@/components/Nav';
import { requireUser, type SessionUser } from './auth';
import { filtroBacheche } from './bacheche';
import { prisma } from './db';
import {
  GIORNI_PREAVVISO_SCADENZA,
  certificatoInScadenza,
  inRegola,
  statoEffettivo,
} from './domain';
import { fmtDate, fmtDateTime, fmtEuro } from './format';
import { vociMenu } from './menu';
import { puo } from './permessi';
import { filtroVisibilita } from './query';
import { ETICHETTA_TAPPA, avanzamento, includePratica } from './rinnovi';
import { gestisceSegnalazioni } from './segnalazioni-canali';
import { loRiguarda } from './sondaggi';

/** Una cosa che aspetta adesso, letta dallo stato vero del gestionale. */
type Viva = {
  chiave: string;
  titolo: string;
  testo: string;
  url: string;
  daFare: boolean;
  /** Da quando aspetta. Senza, da adesso. */
  da?: Date | null;
  /** Il testo cambia col tempo (un conto, un importo): si riscrive. */
  aggiorna?: boolean;
  /** Per i conti: se cresce è arrivato qualcosa di nuovo, e l'ora si sposta. */
  quante?: number;
};

/** Le voci del menu il cui numero qui è già detto una cosa per volta, o che non aspettano niente. */
const DETTE_UNA_PER_UNA = new Set([
  '/calendario',
  '/debriefing',
  '/pagamenti',
  '/certificati',
  // quante polizze valide ho: un'informazione, non una cosa che aspetta
  '/assicurazioni',
]);
const GRUPPI_DETTI = new Set(['annunci', 'sondaggi', 'segnalazioni']);

function testoConto(href: string, n: number) {
  if (href === '/posta') return n === 1 ? '1 email da leggere' : `${n} email da leggere`;
  if (href === '/mercatino/carrello')
    return n === 1 ? '1 articolo nel carrello' : `${n} articoli nel carrello`;
  if (href === '/admin/errori') return `${n} da guardare`;
  return `${n} in attesa`;
}

/** I conti del menu (certificati da vagliare, pagamenti da confermare…), uno per voce. */
function daiConti(voci: VoceMenu[]): Viva[] {
  return voci
    .filter(
      (v) =>
        !!v.badge && !v.riepilogo && !GRUPPI_DETTI.has(v.gruppo) && !DETTE_UNA_PER_UNA.has(v.href),
    )
    .map((v) => ({
      chiave: `voce-${v.href}`,
      titolo: v.label,
      testo: testoConto(v.href, v.badge!),
      url: v.href,
      daFare: v.href !== '/posta',
      aggiorna: true,
      quante: v.badge!,
    }));
}

async function coseVive(me: SessionUser, voci: VoceMenu[]): Promise<Viva[]> {
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const vedeDebriefing = puo(me, 'debriefing.vedi');

  const [
    quote,
    righeNuove,
    pratiche,
    certificati,
    sondaggi,
    passaggi,
    inviti,
    attivita,
    bacheca,
    debriefing,
    segnalazioni,
  ] = await Promise.all([
    prisma.payment.findMany({
      where: {
        userId: me.id,
        status: { in: ['DA_PAGARE', 'PARZIALE'] },
        tipo: { not: 'RIMBORSO' },
        dichiaratoIl: null,
      },
      select: { id: true, descrizione: true, importo: true, pagato: true, createdAt: true },
    }),
    // le righe nate dopo l'ultima visita a Miei pagamenti e non da pagare
    prisma.user
      .findUniqueOrThrow({ where: { id: me.id }, select: { pagamentiVistiIl: true } })
      .then((u) =>
        prisma.payment.findMany({
          where: {
            userId: me.id,
            createdAt: { gt: u.pagamentiVistiIl },
            NOT: {
              status: { in: ['DA_PAGARE', 'PARZIALE'] },
              tipo: { not: 'RIMBORSO' },
              dichiaratoIl: null,
            },
          },
          select: { id: true, descrizione: true, importo: true, tipo: true, createdAt: true },
        }),
      ),
    prisma.praticaIscrizione.findMany({
      where: { userId: me.id, stato: { in: ['INVIATA', 'ACCETTATA'] } },
      include: includePratica,
    }),
    prisma.medicalCertificate.findMany({
      where: { userId: me.id },
      select: { status: true, scadeIl: true },
    }),
    prisma.sondaggio.findMany({
      where: {
        chiusoIl: null,
        OR: [{ scadeIl: null }, { scadeIl: { gt: new Date() } }],
        voti: { none: { userId: me.id } },
      },
      select: { id: true, domanda: true, destinatari: true, scadeIl: true, creatoIl: true },
    }),
    prisma.passeggeroMacchina.findMany({
      where: {
        OR: [
          { userId: me.id, stato: 'INVITATO' },
          { stato: 'RICHIESTO', macchina: { autistaId: me.id } },
        ],
        macchina: { event: { status: 'RILASCIATA', inizio: { gte: oggi } } },
      },
      select: {
        macchinaId: true,
        stato: true,
        invitatoIl: true,
        macchina: { select: { event: { select: { id: true, titolo: true } } } },
      },
    }),
    puo(me, 'calendario.inviti')
      ? prisma.event.findMany({
          where: { status: 'INVITATA', origineNascosta: false, inizio: { gte: oggi } },
          select: { id: true, titolo: true, inizio: true, createdAt: true },
        })
      : [],
    prisma.event.findMany({
      where: {
        AND: [
          filtroVisibilita(me.stato, false, me.id),
          { status: 'RILASCIATA' },
          { inizio: { gte: oggi } },
          { letture: { none: { userId: me.id } } },
        ],
      },
      select: { id: true, titolo: true, inizio: true, createdAt: true },
    }),
    prisma.consegnaBacheca.findMany({
      where: { userId: me.id, lettaIl: null, messaggio: { bacheca: filtroBacheche(me) } },
      select: {
        inviataIl: true,
        messaggio: {
          select: {
            id: true,
            bachecaId: true,
            titolo: true,
            pubblicatoIl: true,
            creatoIl: true,
            bacheca: { select: { nome: true } },
          },
        },
      },
    }),
    vedeDebriefing
      ? prisma.debriefing.findMany({
          where: {
            pubblicato: true,
            letture: { none: { userId: me.id } },
            evento: filtroVisibilita(me.stato, puo(me, 'calendario.bozze'), me.id),
          },
          select: {
            id: true,
            eventId: true,
            creatoIl: true,
            evento: { select: { titolo: true } },
          },
        })
      : [],
    prisma.segnalazioneCanale.findMany({
      where: {
        OR: [
          { autoreId: me.id, nuovaPerAutore: true },
          ...(gestisceSegnalazioni(me)
            ? [{ autoreId: { not: me.id }, nuovaPerGestori: true }]
            : []),
        ],
      },
      select: { id: true, titolo: true, autoreId: true, aggiornataIl: true },
    }),
  ]);

  const vive: Viva[] = [];

  for (const pr of pratiche) {
    const a = avanzamento(pr);
    // pagata secondo lui, o finita: aspetta la cassa, non lui
    if (a.tappa === 'fatto' || (a.tappa === 'pagamento' && a.dichiarato)) continue;
    vive.push({
      chiave: `iscrizione-${pr.id}`,
      titolo: `${pr.modello.tipo === 'ISCRIZIONE' ? 'Iscrizione' : 'Reiscrizione'} ${pr.stagione.nome}`,
      testo: `${ETICHETTA_TAPPA[a.tappa]} · ${a.percento}%`,
      url: `/iscrizione/${pr.id}`,
      daFare: true,
      da: pr.inviataIl,
      aggiorna: true,
    });
  }
  for (const q of quote)
    vive.push({
      chiave: `quota-${q.id}`,
      titolo: q.descrizione,
      testo: `${fmtEuro(Number(q.importo) - Number(q.pagato))} da pagare`,
      url: '/pagamenti',
      daFare: true,
      da: q.createdAt,
      aggiorna: true,
    });
  for (const r of righeNuove)
    vive.push({
      chiave: `riga-${r.id}`,
      titolo: r.descrizione,
      testo: `${r.tipo === 'RIMBORSO' ? 'Rimborso' : 'Nuovo pagamento'} di ${fmtEuro(Number(r.importo))}`,
      url: '/pagamenti',
      daFare: false,
      da: r.createdAt,
    });

  // il certificato: lo dice già il menu, che sa chi lo deve avere
  if (voci.find((v) => v.href === '/certificati')?.badge) {
    const scade = certificati
      .filter((c) => statoEffettivo(c) === 'VALIDO' && certificatoInScadenza(c.scadeIl))
      .map((c) => c.scadeIl!)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const attesa = certificati.some((c) => c.status === 'IN_ATTESA');
    // già caricato e in mano a chi lo controlla: non c'è niente da fare
    if (!attesa)
      vive.push({
        chiave: 'certificato-scadenza',
        titolo: 'Certificato medico',
        testo: inRegola(certificati)
          ? `Scade il ${fmtDate(scade)}`
          : certificati.length
            ? 'Non è più valido: caricane uno nuovo'
            : 'Non l’hai ancora caricato',
        url: '/certificati',
        daFare: true,
        da:
          inRegola(certificati) && scade
            ? new Date(scade.getTime() - GIORNI_PREAVVISO_SCADENZA * 86_400_000)
            : null,
        aggiorna: true,
      });
  }

  for (const s of sondaggi.filter((s) => loRiguarda(s.destinatari, me.stato)))
    vive.push({
      chiave: `sondaggio-${s.id}`,
      titolo: s.domanda,
      testo: s.scadeIl ? `Sondaggio: rispondi entro il ${fmtDateTime(s.scadeIl)}` : 'Sondaggio',
      url: `/sondaggi/${s.id}`,
      daFare: true,
      da: s.creatoIl,
    });
  for (const p of passaggi) {
    const chiave = `viaggio-${p.macchinaId}`;
    if (vive.some((v) => v.chiave === chiave)) continue;
    const evento = p.macchina.event;
    vive.push({
      chiave,
      titolo: `Passaggio per ${evento.titolo}`,
      testo:
        p.stato === 'INVITATO'
          ? 'Ti offrono un posto in macchina: rispondi'
          : 'Ti chiedono un posto in macchina: rispondi',
      url: `/calendario/${evento.id}/viaggio/${p.macchinaId}`,
      daFare: true,
      da: p.invitatoIl,
    });
  }
  for (const e of inviti)
    vive.push({
      chiave: `invito-${e.id}`,
      titolo: `Invito: ${e.titolo}`,
      testo: `${fmtDate(e.inizio)} · da accettare o rifiutare`,
      url: `/calendario/${e.id}`,
      daFare: true,
      da: e.createdAt,
    });

  for (const e of attivita)
    vive.push({
      chiave: `evento-${e.id}`,
      titolo: `Nuova attività: ${e.titolo}`,
      testo: fmtDateTime(e.inizio),
      url: `/calendario/${e.id}`,
      daFare: false,
      da: e.createdAt,
    });
  for (const { messaggio: m, inviataIl } of bacheca)
    vive.push({
      chiave: `bacheca-${m.id}`,
      titolo: `Bacheca · ${m.bacheca.nome}`,
      testo: m.titolo || 'Un messaggio da leggere',
      url: `/bacheca/${m.bachecaId}#m-${m.id}`,
      daFare: false,
      da: inviataIl ?? m.pubblicatoIl ?? m.creatoIl,
    });
  for (const d of debriefing)
    vive.push({
      chiave: `debriefing-${d.id}`,
      titolo: `Debriefing: ${d.evento.titolo}`,
      testo: 'Com’è andata, da leggere',
      url: `/calendario/${d.eventId}`,
      daFare: false,
      da: d.creatoIl,
    });
  for (const s of segnalazioni)
    vive.push({
      chiave: `segnalazione-${s.id}`,
      titolo: s.autoreId === me.id ? 'Risposta alla tua segnalazione' : 'Segnalazione da guardare',
      testo: s.titolo,
      url: `/segnalazioni/${s.id}`,
      daFare: false,
      da: s.aggiornataIl,
    });

  return [...vive, ...daiConti(voci)];
}

/** Com'è finita una cosa che non aspetta più, e quando: la data vera, se si sa. */
async function comeFinita(n: Notifica): Promise<{ esito: string; quando?: Date | null }> {
  const id = n.cosa.slice(n.cosa.indexOf('-') + 1);
  if (n.cosa.startsWith('quota-')) {
    const p = await prisma.payment.findUnique({
      where: { id },
      select: { status: true, pagatoIl: true, dichiaratoIl: true },
    });
    if (p?.status === 'PAGATO') return { esito: 'Pagata', quando: p.pagatoIl };
    if (p?.dichiaratoIl) return { esito: 'Segnalata come pagata', quando: p.dichiaratoIl };
    return { esito: 'Annullata' };
  }
  if (n.cosa.startsWith('iscrizione-')) {
    const p = await prisma.praticaIscrizione.findUnique({
      where: { id },
      select: { stato: true, completataIl: true, rifiutataIl: true },
    });
    if (!p) return { esito: 'Annullata' };
    if (p.stato === 'RIFIUTATA') return { esito: 'Rifiutata', quando: p.rifiutataIl };
    return p.completataIl
      ? { esito: 'Completata', quando: p.completataIl }
      : { esito: 'La tua parte è fatta' };
  }
  if (n.cosa.startsWith('sondaggio-')) {
    const v = await prisma.votoSondaggio.findFirst({
      where: { sondaggioId: id, userId: n.userId },
      orderBy: { creatoIl: 'asc' },
      select: { creatoIl: true },
    });
    return v ? { esito: 'Hai risposto', quando: v.creatoIl } : { esito: 'Chiuso senza risposta' };
  }
  if (n.cosa.startsWith('evento-')) {
    const letto = await prisma.event.count({
      where: { id, letture: { some: { userId: n.userId } } },
    });
    return { esito: letto ? 'Letta' : 'Non più in programma' };
  }
  return { esito: n.daFare ? 'Fatta' : 'Letta' };
}

/** Mette in pari le righe aperte con quello che aspetta davvero. */
async function allinea(me: SessionUser) {
  const [vive, aperte] = await Promise.all([
    vociMenu().then((voci) => coseVive(me, voci)),
    prisma.notifica.findMany({ where: { userId: me.id, chiusaIl: null } }),
  ]);
  const perChiave = new Map(aperte.map((n) => [n.chiave, n]));

  const nuove = vive.filter((v) => !perChiave.has(v.chiave));
  if (nuove.length)
    await prisma.notifica.createMany({
      data: nuove.map((v) => ({
        userId: me.id,
        chiave: v.chiave,
        cosa: v.chiave,
        titolo: v.titolo,
        testo: v.testo,
        url: v.url,
        daFare: v.daFare,
        viva: true,
        arrivataIl: v.da ?? new Date(),
      })),
      // due schede aperte insieme: la seconda non fa danni
      skipDuplicates: true,
    });

  for (const v of vive) {
    const n = perChiave.get(v.chiave);
    if (!n) continue;
    // il testo di un avviso appena arrivato resta com'è, salvo dove è un conto
    const cambia = v.aggiorna && (n.testo !== v.testo || n.titolo !== v.titolo);
    if (n.viva && n.daFare === v.daFare && !cambia) continue;
    const cresciuta = v.quante !== undefined && v.quante > (parseInt(n.testo, 10) || 0);
    await prisma.notifica.updateMany({
      where: { id: n.id, chiusaIl: null },
      data: {
        viva: true,
        daFare: v.daFare,
        ...(cambia ? { titolo: v.titolo, testo: v.testo, url: v.url } : {}),
        ...(cresciuta ? { arrivataIl: new Date() } : {}),
      },
    });
  }

  const ancora = new Set(vive.map((v) => v.chiave));
  for (const n of aperte) {
    if (!n.viva || (n.chiave && ancora.has(n.chiave))) continue;
    const { esito, quando } = await comeFinita(n);
    await prisma.notifica.updateMany({
      where: { id: n.id, chiusaIl: null, viva: true },
      data: { chiave: null, chiusaIl: quando ?? new Date(), esito },
    });
  }
}

/**
 * Quello che aspetta chi sta guardando: prima le cose da fare, poi le altre,
 * dalla più recente. È lo stesso elenco della pagina e del numero sulla
 * campanella, così i due non si contraddicono.
 */
export const notifichePresenti = cache(async (): Promise<Notifica[]> => {
  const me = await requireUser();
  try {
    // con «Vedi come» si guarda e basta: a suo nome non si scrive niente
    if (!me.vistoDa) await allinea(me);
  } catch (e) {
    // le notifiche sono un di più: se si inceppano, le pagine si aprono lo stesso
    console.error('[notifiche]', e);
  }
  return prisma.notifica.findMany({
    where: { userId: me.id, chiusaIl: null },
    orderBy: [{ daFare: 'desc' }, { arrivataIl: 'desc' }],
  });
});

/** Lo storico: le ultime chiuse. */
export async function notifichePassate() {
  const me = await requireUser();
  return prisma.notifica.findMany({
    where: { userId: me.id, chiusaIl: { not: null } },
    orderBy: { chiusaIl: 'desc' },
    take: 200,
  });
}

const ASPETTO: [prefisso: string, icona: NomeIcona, azione?: string][] = [
  ['iscrizione-', 'tessera', 'Continua'],
  ['quota-ceduta-', 'pagamenti'],
  ['quota-', 'pagamenti', 'Paga'],
  ['riga-', 'pagamenti'],
  ['pagamento-', 'pagamenti'],
  ['versamento-', 'pagamenti'],
  ['credito-', 'pagamenti'],
  ['certificato-', 'certificato', 'Carica'],
  ['sondaggio-', 'avvisi', 'Rispondi'],
  ['viaggio-', 'naviga', 'Rispondi'],
  ['invito-', 'calendario', 'Rispondi'],
  ['evento-', 'calendario'],
  ['noleggio-', 'calendario'],
  ['bacheca-', 'bacheca'],
  ['debriefing-', 'bozza'],
  ['segnalazione-', 'commento'],
  ['polizz', 'scudo'],
  ['account-', 'email'],
  ['posta-', 'email'],
];

/** L'icona e il nome del pulsante di una notifica, da quello di cui parla. */
export function aspetto(cosa: string, voci: VoceMenu[]): { icona: NomeIcona; azione: string } {
  if (cosa.startsWith('voce-')) {
    const voce = voci.find((v) => v.href === cosa.slice(5));
    return { icona: voce?.icona ?? 'avvisi', azione: 'Apri' };
  }
  const a = ASPETTO.find(([p]) => cosa.startsWith(p));
  return { icona: a?.[1] ?? 'avvisi', azione: a?.[2] ?? 'Apri' };
}
