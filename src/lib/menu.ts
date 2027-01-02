import { chatDaLeggere, chatta } from './chat';
import { cache } from 'react';
import type { VoceMenu } from '@/components/Nav';
import { puo, type ChiavePermesso, vedeIscrizioni } from './permessi';
import { assicurazioniValide } from './mie-assicurazioni';
import { requireUser } from './auth';
import { prisma } from './db';
import { pallinoPolizze } from './assicurazione';
import { loRiguarda } from './sondaggi';
import { filtroBacheche, puoCreareBacheche } from './bacheche';
import { iconaBacheca } from './icone-bacheca';
import { filtroCanali, gestisceSegnalazioni } from './segnalazioni-canali';
import { filtroVisibilita } from './query';
import { puoVedereMerchandising } from './mercatino';
import {
  certificatoInScadenza,
  inRegola,
  statoEffettivo,
  vedeAreaTesseramento,
  vedeAttivitaSquadra,
} from './domain';

/**
 * Le voci del menu di chi sta guardando, con i loro numeri.
 *
 * Stanno qui e non nella cornice perché le usano in due: il menu, che le
 * disegna, e le notifiche, che da quei numeri ricavano cosa c'è da fare.
 * `cache`: nella stessa richiesta si calcolano una volta sola.
 */
export const vociMenu = cache(async (): Promise<VoceMenu[]> => {
  const utente = await requireUser();

  // contatori mostrati come pallino accanto alle voci di back office
  let certificatiDaVagliare = 0;
  let richiesteDaValutare = 0;
  if (puo(utente, 'certificati.gestisci') || puo(utente, 'nuovi.iscrizioni')) {
    [certificatiDaVagliare, richiesteDaValutare] = await Promise.all([
      prisma.medicalCertificate.count({ where: { status: 'IN_ATTESA' } }),
      prisma.membership.count({ where: { status: 'COMPILATA' } }),
    ]);
  }

  // Due conti diversi sulla stessa voce di menu:
  //
  // - chi si è iscritto dal sito e **aspetta una risposta**: è una cosa da
  //   fare, e vale per tutti quelli che la possono fare;
  // - chi è già un contatto ma non l'ha ancora guardato in faccia **chi sta
  //   navigando**: quel pallino è personale e si spegne aprendo la scheda.
  //
  // Sul badge finiscono insieme, perché insieme rispondono alla domanda
  // «quante persone mi stanno aspettando da quella parte?».
  const [daApprovare, nuoviDaLeggere] = puo(utente, 'nuovi.vedi')
    ? await Promise.all([
        prisma.user.count({ where: { stato: 'REGISTRATO' } }),
        prisma.user.count({
          where: {
            stato: 'NUOVO',
            NOT: { letturaDaAltri: { some: { lettoreId: utente.id } } },
          },
        }),
      ])
    : [0, 0];

  // cosa aspetta la segreteria: incassi segnalati da verificare e rimborsi da
  // erogare. Sul badge vanno insieme, perché in entrambi i casi c'è una
  // persona che sta aspettando una risposta
  // gli ordini del merchandising che aspettano: finché la raccolta è aperta
  // c'è un giro da chiudere, ed è una cosa da fare come le altre
  const ordiniInRaccolta = puo(utente, 'magazzino.gestisci')
    ? await prisma.ordine.count({ where: { stato: 'RACCOLTA' } })
    : 0;

  // i riordini al fornitore ancora da pagare: sono soldi che devono uscire, e
  // un ordine aperto dimenticato è merce che non arriva
  const riordiniDaPagare = puo(utente, 'magazzino.gestisci')
    ? await prisma.riordino.count({ where: { stato: 'APERTO' } })
    : 0;

  const [pagamentiDaConfermare, rimborsiDaErogare] = puo(utente, 'pagamenti.gestisci')
    ? await Promise.all([
        prisma.payment
          .count({
            where: {
              status: { in: ['DA_PAGARE', 'PARZIALE'] },
              dichiaratoIl: { not: null },
              cassaId: null,
            },
          })
          .then(async (n) => n + (await ospitiDaConfermare(null)))
          // e i versamenti a credito segnalati
          .then(
            async (n) =>
              n +
              (await prisma.versamentoCredito.count({
                where: { cassaId: null, confermatoIl: null },
              })),
          ),
        prisma.payment.count({
          where: { tipo: 'RIMBORSO', status: { notIn: ['PAGATO', 'ANNULLATO'] }, cassaId: null },
        }),
      ])
    : [0, 0];

  // Quello che devo io: senza il pallino, una quota appena addebitata resta
  // invisibile finché non si apre la pagina per caso. I rimborsi non contano —
  // sono soldi in arrivo, non una cosa da fare. E non conta nemmeno quella che
  // ho già segnalato come pagata: per me è fatta, aspetta solo la verifica di
  // chi tiene la cassa. Nell'elenco resta finché non la conferma lui; dal
  // pallino esce subito, perché il pallino dice cosa devo fare io.
  const daFare = {
    status: { in: ['DA_PAGARE' as const, 'PARZIALE' as const] },
    tipo: { not: 'RIMBORSO' as const },
    dichiaratoIl: null,
  };
  // E le novità che non ha ancora visto: una riga nata dopo la sua ultima
  // visita a Miei pagamenti (contata una volta sola se è anche da pagare), o
  // un credito arrivato — passato da un altro, confermato dalla cassa.
  const { pagamentiVistiIl: visti } = await prisma.user.findUniqueOrThrow({
    where: { id: utente.id },
    select: { pagamentiVistiIl: true },
  });
  const [aperti, righeNuove, creditiNuovi] = await Promise.all([
    prisma.payment.count({ where: { userId: utente.id, ...daFare } }),
    prisma.payment.count({
      where: { userId: utente.id, createdAt: { gt: visti }, NOT: daFare },
    }),
    prisma.movimentoCredito.count({
      where: {
        userId: utente.id,
        createdAt: { gt: visti },
        importo: { gt: 0 },
        OR: [{ registratoDaId: null }, { registratoDaId: { not: utente.id } }],
      },
    }),
  ]);
  const mieiPagamentiAperti = aperti + righeNuove + creditiNuovi;

  // Le attività rilasciate che questa persona non ha ancora aperto. È il
  // pallino sul calendario: senza, un'attività appena pubblicata la scopre
  // solo chi passa di lì per caso.
  const inizioDiOggi = new Date();
  inizioDiOggi.setHours(0, 0, 0, 0);
  const attivitaNuove = await prisma.event.count({
    where: {
      AND: [
        filtroVisibilita(utente.stato, false, utente.id),
        { status: 'RILASCIATA' },
        { inizio: { gte: inizioDiOggi } },
        { letture: { none: { userId: utente.id } } },
      ],
    },
  });
  // e, per chi gestisce il calendario, gli inviti delle squadre collegate che
  // aspettano una risposta: contano nello stesso pallino
  // i passaggi in macchina che aspettano me: un invito a cui rispondere, o
  // (se guido) qualcuno che mi chiede un posto. Anche questi sul calendario.
  const passaggiInAttesa = await prisma.passeggeroMacchina.count({
    where: {
      OR: [
        { userId: utente.id, stato: 'INVITATO' },
        { stato: 'RICHIESTO', macchina: { autistaId: utente.id } },
      ],
      macchina: { event: { status: 'RILASCIATA', inizio: { gte: inizioDiOggi } } },
    },
  });
  const invitiInAttesa = puo(utente, 'calendario.inviti')
    ? await prisma.event.count({
        where: { status: 'INVITATA', origineNascosta: false, inizio: { gte: inizioDiOggi } },
      })
    : 0;

  /*
   * I sondaggi aperti a cui questa persona non ha ancora risposto.
   *
   * È il pallino che li fa esistere: una domanda senza un numero addosso la
   * vede chi passa di lì, e chi non passa non risponde — che è esattamente il
   * problema che i sondaggi dovevano risolvere.
   */
  /*
   * La bacheca: quante comunicazioni aspettano di essere lette, e se ce n'è
   * almeno una per questa persona. Chi non ne vede nessuna non ha la voce: un
   * menu con una porta che si apre su una stanza vuota insegna a ignorarla.
   */
  const [bachecheMie, bachecheDaLeggere] = await Promise.all([
    prisma.bacheca.findMany({
      where: filtroBacheche(utente),
      orderBy: [{ ordine: 'asc' }, { creataIl: 'asc' }],
      select: { id: true, nome: true, icona: true },
    }),
    // solo nelle bacheche che vede ancora: chi esce da una selezione non deve
    // portarsi dietro un pallino che non può più spegnere
    prisma.consegnaBacheca.findMany({
      where: { userId: utente.id, lettaIl: null, messaggio: { bacheca: filtroBacheche(utente) } },
      select: { messaggio: { select: { bachecaId: true } } },
    }),
  ]);
  const daLeggereIn = (id: string) =>
    bachecheDaLeggere.filter((c) => c.messaggio.bachecaId === id).length;

  // I sondaggi aperti che questa persona vede: quelli rivolti a lei e quelli
  // che ha aperto lei per altri. Ognuno è una voce del menu finché è aperto;
  // il pallino c'è finché non ha risposto — su quelli per altri non vota, e
  // un pallino che non si spegne mai insegnerebbe a ignorarlo.
  const sondaggiAperti = (
    await prisma.sondaggio.findMany({
      where: {
        chatId: null,
        chiusoIl: null,
        OR: [{ scadeIl: null }, { scadeIl: { gt: new Date() } }],
      },
      orderBy: [{ scadeIl: 'asc' }, { creatoIl: 'desc' }],
      select: {
        id: true,
        domanda: true,
        destinatari: true,
        creatoDaId: true,
        voti: { where: { userId: utente.id }, select: { id: true }, take: 1 },
      },
    })
  )
    // l'admin li vede tutti, anche quelli per altri aperti da altri
    .filter(
      (s) =>
        loRiguarda(s.destinatari, utente.stato) ||
        s.creatoDaId === utente.id ||
        puo(utente, 'sondaggi.gestisci'),
    )
    .map((s) => ({
      ...s,
      daVotare: loRiguarda(s.destinatari, utente.stato) && s.voti.length === 0,
    }));
  const sondaggiDaVotare = sondaggiAperti.filter((s) => s.daVotare).length;

  /*
   * I canali di segnalazione che questa persona vede, e i pallini: per chi
   * segnala le risposte non lette alle sue, per chi gestisce le segnalazioni
   * con qualcosa di nuovo (non le proprie: quelle contano come a chi segnala).
   */
  const gestisceSegn = gestisceSegnalazioni(utente);
  const [canaliSegn, segnNuove] = await Promise.all([
    prisma.canaleSegnalazioni.findMany({
      where: { ...filtroCanali(utente), attivo: true },
      orderBy: [{ ordine: 'asc' }, { creatoIl: 'asc' }],
      select: { id: true, titolo: true, icona: true },
    }),
    prisma.segnalazioneCanale.findMany({
      where: {
        OR: [
          { autoreId: utente.id, nuovaPerAutore: true },
          ...(gestisceSegn ? [{ autoreId: { not: utente.id }, nuovaPerGestori: true }] : []),
        ],
      },
      select: { canaleId: true },
    }),
  ]);
  const segnNuoveIn = (id: string) => segnNuove.filter((s) => s.canaleId === id).length;

  // il carrello è uno solo e attraversa il catalogo: il pallino dice quanti
  // pezzi ci sono dentro, o uno lo dimentica pieno per settimane
  const nelCarrello = puoVedereMerchandising(utente.stato)
    ? await prisma.rigaCarrello.aggregate({
        where: { userId: utente.id },
        _sum: { quantita: true },
      })
    : null;

  // i messaggi che qualcuno ha trovato fuori posto: il pallino resta finché
  // non li si è guardati, perché una segnalazione lasciata lì è una persona
  // che non ha avuto risposta
  const segnalazioniAperte = puo(utente, 'chat.modera')
    ? await prisma.segnalazione.count({ where: { stato: 'APERTA' } })
    : 0;

  // Il proprio certificato: il pallino si accende quando manca, è scaduto o
  // sta per scadere. È l'unico avviso che si può dare — non c'è una posta a cui
  // scrivere — e arriva un mese prima, che è il tempo che serve per prenotare
  // la visita e rifarla.
  const certificatiMiei = vedeAreaTesseramento(utente.stato)
    ? await prisma.medicalCertificate.findMany({
        where: { userId: utente.id },
        select: { status: true, scadeIl: true },
      })
    : [];

  const certificatoDaFare =
    vedeAreaTesseramento(utente.stato) &&
    (!inRegola(certificatiMiei) ||
      certificatiMiei.some(
        (c) => statoEffettivo(c) === 'VALIDO' && certificatoInScadenza(c.scadeIl),
      ))
      ? 1
      : 0;

  // I debriefing che non hai ancora letto. La lettura è di chi legge: se lo
  // apre un altro, a te resta segnalato — un resoconto che nessuno sa di dover
  // leggere non lo legge nessuno.
  const debriefingDaLeggere = puo(utente, 'debriefing.vedi')
    ? await prisma.debriefing.count({
        where: {
          pubblicato: true,
          letture: { none: { userId: utente.id } },
          evento: filtroVisibilita(utente.stato, puo(utente, 'calendario.bozze'), utente.id),
        },
      })
    : 0;

  // Le polizze giornaliere per cui serve qualcuno: quelle da fare a mano per
  // una giocata imminente, e quelle che mancano dove si fanno da sole.
  const polizzeDaFare = puo(utente, 'assicurazioni.gestisci') ? await pallinoPolizze() : 0;

  // I guasti arrivati dai browser e non ancora guardati: senza il pallino,
  // un registro che si riempie da solo non lo apre mai nessuno.
  const guastiDaGuardare = puo(utente, 'sistema.errori')
    ? await prisma.erroreClient.count({ where: { visto: false } })
    : 0;

  const voci: VoceMenu[] = [
    { href: '/dashboard', label: 'Home', icona: 'dashboard', gruppo: 'principale' },
    { href: '/notifiche', label: 'Notifiche', icona: 'avvisi', gruppo: 'principale' },
    ...(chatta(utente)
      ? [
          {
            href: '/chat',
            label: 'Chat',
            icona: 'commento' as const,
            gruppo: 'principale' as const,
            badge: await chatDaLeggere(utente),
          },
        ]
      : []),
    {
      href: '/calendario',
      label: 'Calendario',
      icona: 'calendario',
      gruppo: 'principale',
      badge: attivitaNuove + invitiInAttesa + passaggiInAttesa,
      // le viste del calendario: si cercano col loro nome, «storico», «mese»
      sotto: [
        { label: 'Mese', href: '/calendario?vista=mese' },
        ...(puo(utente, 'calendario.inviti')
          ? [{ label: 'Inviti', href: '/calendario?vista=inviti' }]
          : []),
        { label: 'Storico', href: '/calendario?vista=passati' },
      ],
    },
    // La memoria della squadra — com’è andata alle giocate — la rilegge chi
    // gioca e chi la porta in campo. Un incarico da scrivania non basta: il
    // debriefing non gli serve a niente, e una voce che non si apre mai è solo
    // un elenco più lungo per tutti.
    ...(puo(utente, 'debriefing.vedi')
      ? [
          {
            href: '/debriefing',
            label: 'Debriefing',
            icona: 'bozza',
            gruppo: 'principale',
            badge: debriefingDaLeggere,
          } satisfies VoceMenu,
        ]
      : []),
    { href: '/profilo', label: 'Profilo', icona: 'profilo', gruppo: 'principale' },
    {
      href: '/pagamenti',
      label: 'Miei pagamenti',
      icona: 'pagamenti',
      gruppo: 'principale',
      badge: mieiPagamentiAperti,
    },
    /*
     * Gli annunci: una riga per bacheca, con il suo pallino, e in fondo
     * l'elenco di tutte — da li' se ne creano di nuove. Stanno in un gruppo
     * loro e non fra le cose operative: si leggono, non si fanno.
     */
    ...bachecheMie.map((b) => ({
      href: `/bacheca/${b.id}`,
      label: b.nome,
      icona: iconaBacheca(b.icona),
      gruppo: 'annunci' as const,
      badge: daLeggereIn(b.id),
    })),
    ...(bachecheMie.length > 0 || puoCreareBacheche(utente)
      ? [
          {
            href: '/bacheca',
            label: 'Tutte le bacheche',
            icona: 'menu' as const,
            gruppo: 'annunci' as const,
            // tutti gli annunci non letti, di tutte le bacheche insieme
            badge: bachecheDaLeggere.length,
            riepilogo: true,
          },
        ]
      : []),
    /*
     * I sondaggi, in un gruppo loro come gli annunci: in cima tutti, poi uno
     * per ogni sondaggio aperto, col suo pallino finché non si è risposto.
     * Chiuso o scaduto, esce dal menu da solo: resta nello storico.
     */
    {
      href: '/sondaggi',
      label: 'Tutti i sondaggi',
      icona: 'menu',
      gruppo: 'sondaggi',
      // la somma dei pallini qui sotto: non si conta due volte nel menu
      badge: sondaggiDaVotare,
      riepilogo: true,
      sotto: [{ label: 'Storico', href: '/sondaggi?vista=storico' }],
    },
    ...sondaggiAperti.map((s) => ({
      href: `/sondaggi/${s.id}`,
      label: s.domanda,
      icona: 'avvisi' as const,
      gruppo: 'sondaggi' as const,
      badge: s.daVotare ? 1 : 0,
    })),
    /*
     * Le segnalazioni, in un gruppo loro come annunci e sondaggi: un canale
     * per riga, e in cima tutte — le proprie, o da gestire.
     */
    ...(canaliSegn.length > 0 || gestisceSegn || puo(utente, 'segnalazioni.canali')
      ? [
          {
            href: '/segnalazioni',
            label: 'Tutte le segnalazioni',
            icona: 'menu' as const,
            gruppo: 'segnalazioni' as const,
            badge: segnNuove.length,
            riepilogo: true,
            sotto: [{ label: 'Storico', href: '/segnalazioni?vista=storico' }],
          },
        ]
      : []),
    ...canaliSegn.map((c) => ({
      href: `/segnalazioni/canale/${c.id}`,
      label: c.titolo,
      icona: iconaBacheca(c.icona),
      gruppo: 'segnalazioni' as const,
      badge: segnNuoveIn(c.id),
    })),
    // vale per tutti: una chiave non dà poteri, eredita quelli di chi la crea
    { href: '/assistente', label: 'Assistente', icona: 'chiave', gruppo: 'principale' },
  ];

  const mieCasse = await prisma.cassa.findMany({
    where: { gestori: { some: { id: utente.id } } },
    orderBy: { nome: 'asc' },
    select: { id: true, nome: true },
  });
  // Una voce per cassa: dentro una cassa si vede quella cassa e basta, e chi
  // ne tiene due le trova tutte e due nel menu, ognuna col suo pallino.
  const vociCasse: VoceMenu[] = [];
  for (const c of mieCasse) {
    // Il pallino conta quello che aspetta chi tiene la cassa: le quote che
    // qualcuno ha segnalato come pagate — «Ho pagato» — e che vanno
    // verificate, e i rimborsi chiesti da dare. Le quote non ancora pagate
    // no: sono cose che deve fare qualcun altro, e con quelle dentro il
    // pallino restava acceso tutto il tempo e non diceva più niente.
    const inAttesa = await prisma.payment.count({
      where: {
        cassaId: c.id,
        OR: [
          {
            tipo: { not: 'RIMBORSO' },
            status: { in: ['DA_PAGARE', 'PARZIALE'] },
            dichiaratoIl: { not: null },
          },
          { tipo: 'RIMBORSO', status: { notIn: ['PAGATO', 'ANNULLATO', 'NON_GESTITO'] } },
        ],
      },
    });
    vociCasse.push({
      // con una cassa sola l'indirizzo resta quello di sempre
      href: mieCasse.length === 1 ? '/cassa' : `/cassa?cassa=${c.id}`,
      label: c.nome,
      icona: 'incassa',
      gruppo: 'principale',
      badge:
        inAttesa +
        (await ospitiDaConfermare([c.id])) +
        (await prisma.versamentoCredito.count({ where: { cassaId: c.id, confermatoIl: null } })),
    });
  }
  voci.splice(voci.findIndex((v) => v.href === '/pagamenti') + 1, 0, ...vociCasse);

  // Mercatino e merchandising sono due cose diverse, non un filtro dello stesso
  // elenco — e nemmeno le vede la stessa gente. L'usato passa di mano fra soci
  // e non costa niente alla squadra, quindi lo sfoglia chiunque; le magliette
  // le fa fare e le paga il club, e chi al club non appartiene ancora non ha
  // motivo di vederne il catalogo.
  voci.push({ href: '/mercatino', label: 'Usato', icona: 'mercatino', gruppo: 'mercatino' });
  if (puoVedereMerchandising(utente.stato)) {
    voci.push({
      href: '/merchandising',
      label: 'Merchandising',
      icona: 'maglietta',
      gruppo: 'mercatino',
    });
    voci.push({
      href: '/mercatino/carrello',
      label: 'Carrello',
      icona: 'carrello',
      gruppo: 'mercatino',
      badge: nelCarrello?._sum.quantita ?? 0,
    });
  }

  // le regole della bacheca si leggono mentre la si usa, non andandole a
  // cercare in un'altra sezione: è lo stesso documento che sta fra i
  // regolamenti, aperto da dove serve
  voci.push({
    href: '/mercatino/regolamento',
    label: 'Regolamento',
    icona: 'regolamento',
    gruppo: 'mercatino',
  });

  // I regolamenti li legge chiunque abbia un account, contatti compresi: sono
  // quello che si mostra a chi si sta affacciando. Lo statuto no — dice come
  // funziona il team, e riguarda chi è dentro.
  voci.push({
    href: '/regolamenti',
    label: 'Regolamenti',
    icona: 'regolamento',
    gruppo: 'regolamenti',
  });
  if (vedeAttivitaSquadra(utente.stato)) {
    voci.push({ href: '/statuto', label: 'Statuto', icona: 'bozza', gruppo: 'regolamenti' });
  }
  // i biglietti di auguri da personalizzare e mandare
  if (puo(utente, 'biglietti.usa') || puo(utente, 'biglietti.gestisci')) {
    voci.push({
      href: '/biglietti',
      label: 'Biglietti di auguri',
      icona: 'invita',
      gruppo: 'principale',
    });
  }

  // il modello contro abusi e discriminazioni e il Responsabile: la legge
  // chiede che li conosca ogni tesserato, quindi li vede chiunque entri
  voci.push({
    href: '/safeguarding',
    label: 'Safeguarding',
    icona: 'scudo',
    gruppo: 'regolamenti',
  });

  // certificati e tesseramento hanno senso solo per chi è in squadra, o lo era
  // fino a ieri e aspetta di rinnovare
  if (vedeAttivitaSquadra(utente.stato)) {
    // prima del profilo, non alla terza riga: con il debriefing che ora può
    // non esserci, un numero scritto a mano finiva per infilarli in mezzo ai
    // pagamenti
    voci.splice(
      voci.findIndex((v) => v.href === '/profilo'),
      0,
      {
        href: '/certificati',
        label: 'Miei certificati',
        icona: 'certificato',
        gruppo: 'principale',
        badge: certificatoDaFare,
      },
    );
  }

  // Le mie assicurazioni: per chi ne ha avuta almeno una (di solito i nuovi,
  // che giocano con la polizza giornaliera). Il pallino conta quelle che
  // valgono adesso: si accende quando una viene emessa e si spegne da solo
  // quando scade — niente notifica, basta questo.
  const assicurazioni = await prisma.tesseraGiornaliera.count({
    where: { userId: utente.id, stato: 'ASSICURATO' },
  });
  if (assicurazioni > 0) {
    voci.splice(
      voci.findIndex((v) => v.href === '/profilo'),
      0,
      {
        href: '/assicurazioni',
        label: 'Mie assicurazioni',
        icona: 'scudo',
        gruppo: 'principale',
        badge: await assicurazioniValide(utente.id),
      },
    );
  }

  // la posta: solo per chi ha un account email assegnato
  const mieEmail = await prisma.accessoCasella.findMany({
    where: { userId: utente.id },
    select: { leggere: true, casella: { select: { nonLette: true } } },
  });
  if (mieEmail.length > 0) {
    voci.push({
      href: '/posta',
      label: 'Posta',
      icona: 'email',
      gruppo: 'principale',
      badge: mieEmail.reduce((n, a) => n + (a.leggere ? a.casella.nonLette : 0), 0),
    });
  }

  // le note se le scrive chi ha un incarico, e le rilegge solo lui: la voce sta
  // fra le cose operative perché è lì che si usa, non in un'area riservata
  if (puo(utente, 'persone.note')) {
    voci.push({ href: '/note', label: 'Note', icona: 'bozza', gruppo: 'principale' });
  }

  // Le persone stanno in un gruppo loro: chi è già in squadra e chi si sta
  // affacciando sono la stessa cosa in due momenti diversi, e chi le segue
  // apre l'una o l'altra pagina di continuo. In mezzo ai dati di base — campi,
  // tariffe, tipologie — ci finivano solo perché lì c'era posto.
  if (puo(utente, 'persone.vedi')) {
    voci.push({
      href: '/admin/operatori',
      label: 'Operatori',
      icona: 'operatori',
      gruppo: 'persone',
      // la vista degli avvisi la trova chi cerca «notifiche», che e' la
      // parola con cui la si chiama a voce
      ...(puo(utente, 'persone.tabella')
        ? { sotto: [{ label: 'Avvisi e notifiche', href: '/admin/operatori?vista=notifiche' }] }
        : {}),
    });
  }
  if (puo(utente, 'nuovi.vedi')) {
    // dalla squadra verso fuori: operatori, poi i nuovi, poi i contatti —
    // il gradino prima dei nuovi, chi ci ha lasciato un numero e va chiamato
    voci.push({
      href: '/admin/nuovi',
      label: 'Nuovi',
      icona: 'nuovi',
      gruppo: 'persone',
      badge: daApprovare + nuoviDaLeggere,
    });
    voci.push({
      href: '/admin/contatti',
      label: 'Contatti',
      icona: 'telefono',
      gruppo: 'persone',
      badge: await prisma.contatto.count({ where: { chiamatoIl: null } }),
    });
  }

  // rinnovi e iscrizioni a modelli: ognuno ci trova le schede che può usare
  if (vedeIscrizioni(utente)) {
    voci.push({
      href: '/admin/rinnovi',
      label: 'Rinnovi e iscrizioni',
      icona: 'tessera',
      gruppo: 'amministrazione',
    });
  }
  if (puo(utente, 'nuovi.iscrizioni')) {
    voci.push(
      {
        href: '/admin/inviti',
        label: 'Invio richieste',
        icona: 'nuovi',
        gruppo: 'amministrazione',
      },
      {
        href: '/admin/richieste',
        label: 'Richieste iscrizione',
        icona: 'iscrizioni',
        gruppo: 'amministrazione',
        badge: richiesteDaValutare,
      },
    );
  }
  if (puo(utente, 'certificati.gestisci')) {
    voci.push({
      href: '/admin/certificati',
      label: 'Certificati medici',
      icona: 'certificato',
      gruppo: 'amministrazione',
      badge: certificatiDaVagliare,
    });
  }
  if (puo(utente, 'tessere.gestisci')) {
    voci.push({
      href: '/admin/tessere',
      label: 'Tessere FIGT',
      icona: 'tessera',
      gruppo: 'amministrazione',
    });
  }
  if (puo(utente, 'assicurazioni.gestisci')) {
    voci.push(
      {
        href: '/admin/polizze',
        label: 'Polizze giornaliere',
        icona: 'scudo',
        gruppo: 'amministrazione',
        badge: polizzeDaFare,
      },
      // quelle fatte: chi è coperto, chi le ha stipulate e quando
      {
        href: '/admin/assicurazioni',
        label: 'Assicurazioni',
        icona: 'scudo',
        gruppo: 'amministrazione',
      },
    );
  }

  // L'elenco ICE di tutti lo apre solo l'admin: è l'anagrafica sanitaria della
  // squadra in una pagina sola, e non serve a nessun altro averla sott'occhio.
  // Quello che serve in campo — i dati di chi c'è quel giorno — sta dentro
  // l'attività, dove lo vedono admin e team leader.
  if (puo(utente, 'persone.ice')) {
    voci.push({
      href: '/ice',
      label: 'ICE · emergenze',
      icona: 'stellaVita',
      gruppo: 'amministrazione',
    });
  }

  // Moderazione: è un ruolo suo, e può essere l'unico che uno ha. La voce
  // compare a chi modera, admin compreso.
  if (puo(utente, 'chat.modera')) {
    voci.push({
      href: '/admin/segnalazioni',
      // «Segnalazioni» è il gruppo dei canali: questi sono i messaggi che
      // qualcuno ha trovato fuori posto
      label: 'Messaggi segnalati',
      icona: 'commento',
      gruppo: 'amministrazione',
      badge: segnalazioniAperte,
    });
  }

  if (puo(utente, 'pagamenti.gestisci')) {
    voci.push(
      {
        href: '/admin/pagamenti',
        label: 'Pagamenti',
        icona: 'pagamenti',
        gruppo: 'segreteria',
        badge: pagamentiDaConfermare + rimborsiDaErogare,
      },
      { href: '/admin/cassa', label: 'Cassa del club', icona: 'incassa', gruppo: 'segreteria' },
    );
  }
  if (puo(utente, 'magazzino.gestisci')) {
    voci.push(
      {
        href: '/admin/ordini',
        label: 'Ordini',
        icona: 'carrello',
        gruppo: 'segreteria',
        badge: ordiniInRaccolta,
      },
      {
        href: '/admin/magazzino',
        label: 'Magazzino',
        icona: 'maglietta',
        gruppo: 'segreteria',
        badge: riordiniDaPagare,
      },
    );
  }
  // le casse che non sono del club: si configurano qui, si usano altrove
  if (puo(utente, 'casse.gestisci')) {
    voci.push({
      href: '/admin/casse',
      label: 'Casse private',
      icona: 'incassa',
      gruppo: 'segreteria',
    });
  }

  // Sistema e configurazione: ogni voce con la sua azione del catalogo
  const comando: [string, (typeof voci)[number]][] = [
    ['sistema.ruoli', { href: '/admin/ruoli', label: 'Ruoli', icona: 'chiave', gruppo: 'comando' }],
    ['squadra.campi', { href: '/admin/campi', label: 'Campi', icona: 'campi', gruppo: 'comando' }],
  ];
  // La mia squadra raccoglie anche i collegamenti verso fuori: portale
  // federale, gestionali delle altre squadre, WhatsApp. Il pallino conta le
  // richieste di collegamento che aspettano una risposta.
  if (puo(utente, 'squadra.configura') || puo(utente, 'squadra.rubrica')) {
    comando.push([
      puo(utente, 'squadra.configura') ? 'squadra.configura' : 'squadra.rubrica',
      {
        href: '/admin/squadra',
        label: 'La mia squadra',
        icona: 'squadra',
        gruppo: 'comando',
        badge: await prisma.collegamentoSquadra.count({ where: { stato: 'DA_ACCETTARE' } }),
        sotto: puo(utente, 'squadra.collegamenti')
          ? [{ label: 'Squadre collegate', href: '/admin/collegamenti' }]
          : undefined,
      },
    ]);
  } else {
    comando.push([
      'squadra.collegamenti',
      {
        href: '/admin/collegamenti',
        label: 'Squadre collegate',
        icona: 'squadra',
        gruppo: 'comando',
      },
    ]);
  }
  comando.push(
    [
      'squadra.esterne',
      { href: '/admin/squadre', label: 'Squadre esterne', icona: 'squadra', gruppo: 'comando' },
    ],
    [
      'squadra.stagioni',
      { href: '/admin/stagioni', label: 'Stagioni', icona: 'calendario', gruppo: 'comando' },
    ],
    [
      'squadra.stagioni',
      { href: '/admin/tariffe', label: 'Tariffario', icona: 'pagamenti', gruppo: 'comando' },
    ],
    [
      'squadra.tipologie',
      { href: '/admin/tipologie', label: 'Tipologie attività', icona: 'bozza', gruppo: 'comando' },
    ],
    [
      'metodi.club',
      { href: '/admin/metodi', label: 'Metodi di pagamento', icona: 'incassa', gruppo: 'comando' },
    ],
    // massimali e franchigie della polizza prova: si leggono dentro ogni polizza
    [
      'assicurazioni.info',
      { href: '/admin/info-polizza', label: 'Info polizza', icona: 'scudo', gruppo: 'comando' },
    ],
    // la casella da cui partono le email (Aruba o altro server SMTP)
    [
      'sistema.posta',
      { href: '/admin/posta', label: 'Email della squadra', icona: 'email', gruppo: 'comando' },
    ],
    // la chiave di Google per cercare i posti come su Maps (facoltativa)
    ['sistema.mappe', { href: '/admin/mappe', label: 'Mappe', icona: 'naviga', gruppo: 'comando' }],
    // neve, fuochi, uova: qualche secondo di festa a ogni apertura
    [
      'squadra.feste',
      { href: '/admin/feste', label: 'Effetti delle feste', icona: 'tutti', gruppo: 'comando' },
    ],
    [
      'squadra.statistiche',
      { href: '/admin/statistiche', label: 'Statistiche', icona: 'grafici', gruppo: 'comando' },
    ],
    // cosa è cambiato in ogni versione: il registro delle modifiche, formattato
    [
      'novita.gestisci',
      { href: '/admin/novita', label: 'Novità', icona: 'avvisi', gruppo: 'comando' },
    ],
    [
      'messaggi.whatsapp',
      { href: '/admin/messaggi', label: 'Messaggi WhatsApp', icona: 'whatsapp', gruppo: 'comando' },
    ],
    // lo stato del server: salute, disco, alleggerimento, archivio
    [
      'sistema.stato',
      { href: '/admin/sistema', label: 'Stato del sistema', icona: 'grafici', gruppo: 'sistema' },
    ],
    // le app che fanno entrare con l'account del gestionale (OpenID Connect)
    [
      'sistema.app',
      { href: '/admin/app', label: 'App collegate', icona: 'collegamento', gruppo: 'sistema' },
    ],
    [
      'sistema.errori',
      {
        href: '/admin/errori',
        label: 'Guasti',
        icona: 'annulla',
        gruppo: 'sistema',
        badge: guastiDaGuardare,
      },
    ],
  );
  // le visite alla demo: solo nel nostro gestionale, che la demo avvisa
  if (process.env.DEMO_CHIAVE) {
    comando.push([
      'sistema.demo',
      { href: '/admin/demo', label: 'Visite alla demo', icona: 'grafici', gruppo: 'sistema' },
    ]);
  }
  for (const [k, v] of comando) {
    // i metodi del club stanno in cima alla sua cassa: la voce a parte resta
    // solo a chi li decide senza tenerla
    if (v.href === '/admin/metodi' && puo(utente, 'pagamenti.gestisci')) continue;
    if (puo(utente, k as ChiavePermesso)) voci.push(v);
  }
  // Squadra, Attività e Operatori delle statistiche le vedono tutti: chi non
  // ha anche la Cassa (la voce del comando) trova le statistiche fra le voci
  // di tutti i giorni
  if (
    !puo(utente, 'squadra.statistiche') &&
    (['statistiche.squadra', 'statistiche.attivita', 'statistiche.operatori'] as const).some((k) =>
      puo(utente, k),
    )
  ) {
    voci.push({
      href: '/admin/statistiche',
      label: 'Statistiche',
      icona: 'grafici',
      gruppo: 'principale',
    });
  }

  return voci;
});

/**
 * I pagamenti delle squadre ospiti collegate che aspettano una conferma, come
 * le quote segnalate dai nostri: nella cassa del club (null) o in queste.
 */
function ospitiDaConfermare(casse: string[] | null) {
  return prisma.versamentoSquadra.count({
    where: {
      confermatoIl: null,
      squadraOspite: {
        collegamentoId: { not: null },
        event: { cassaOspitiId: casse === null ? null : { in: casse } },
      },
    },
  });
}
