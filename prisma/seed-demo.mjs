/**
 * Il portale demo: una squadra inventata con una vita verosimile.
 *
 * Gira all'avvio, dopo seed.mjs, solo con AMBIENTE=demo. Ogni notte il
 * database della demo si svuota (deploy/test-server.sh «svuota») e al riavvio
 * questo lo riempie di nuovo: le date sono **relative a oggi**, così la demo
 * ha sempre una partita fra qualche giorno, una conclusa la settimana scorsa,
 * quote da pagare e certificati in scadenza.
 *
 * Tutto inventato: persone, campi, numeri. Le email stanno sotto il dominio
 * della demo e non arrivano a nessuno (e comunque nella demo le email non
 * partono). Se c'è già un'attività, non fa niente: si riempie una volta sola.
 */
import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import { randomBytes, randomUUID } from 'crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

if (process.env.AMBIENTE !== 'demo') process.exit(0);

const prisma = new PrismaClient();
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
const VERSIONE_PRIVACY = '2026-09-01';
const DOMINIO = 'demoportal.zerodarkteam.it';

const FIGURE = JSON.parse(await readFile(new URL('./demo-figure.json', import.meta.url), 'utf8'));

/** Gli altri della squadra: non hanno un pulsante, ma riempiono le attività. */
const ALTRI = [
  ['Luca', 'Moretti', 'Orso'],
  ['Chiara', 'Fontana', 'Volpe'],
  ['Andrea', 'Bruno', 'Ghost'],
  ['Federico', 'Greco', 'Tank'],
  ['Elisa', 'Marino', 'Eco'],
  ['Simone', 'Ricci', 'Ombra'],
  ['Matteo', 'Lombardi', 'Kilo'],
  ['Sara', 'Costa', 'Nova'],
  ['Riccardo', 'Esposito', 'Mamba'],
  ['Alessio', 'De Luca', 'Sierra'],
];
const NUOVI = [
  ['Giorgio', 'Villa'],
  ['Irene', 'Testa'],
];

const ORA = new Date();
/** Un giorno rispetto a oggi, a un'ora precisa (ora di Roma ≈ quella del server). */
function giorno(offset, ore = 9, minuti = 0) {
  const d = new Date(ORA);
  d.setDate(d.getDate() + offset);
  d.setHours(ore, minuti, 0, 0);
  return d;
}
const slug = (t) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');

/** Un PDF minuscolo ma vero: si apre, e dice che è finto. */
function pdfFinto(titolo) {
  const testo = `(${titolo.replace(/[()\\]/g, '')} - documento di prova del portale demo) Tj`;
  const stream = `BT /F1 14 Tf 60 760 Td ${testo} ET`;
  const oggetti = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let corpo = '%PDF-1.4\n';
  const posizioni = [];
  oggetti.forEach((o, i) => {
    posizioni.push(corpo.length);
    corpo += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = corpo.length;
  corpo += `xref\n0 ${oggetti.length + 1}\n0000000000 65535 f \n`;
  for (const p of posizioni) corpo += `${String(p).padStart(10, '0')} 00000 n \n`;
  corpo += `trailer\n<< /Size ${oggetti.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(corpo);
}

async function scriviFile(cartella, nome, contenuto) {
  const dir = path.join(UPLOAD_DIR, cartella);
  await mkdir(dir, { recursive: true });
  const file = `${randomUUID()}.pdf`;
  await writeFile(path.join(dir, file), contenuto);
  return { filePath: path.posix.join(cartella, file), fileName: nome, fileSize: contenuto.length };
}

async function main() {
  if ((await prisma.event.count()) > 0) {
    console.log('[demo] la squadra demo c’è già: non tocco niente');
    return;
  }
  console.log('[demo] riempio la squadra demo…');

  // ------------------------------------------------------------ la squadra
  await prisma.miaSquadra.upsert({
    where: { id: 'mia' },
    update: {},
    create: { id: 'mia' },
  });
  await prisma.miaSquadra.update({
    where: { id: 'mia' },
    data: {
      nome: 'Falchi d’Acciaio Softair',
      nomeGestionale: 'Falchi Ops',
      motto: 'Occhi aperti, sempre',
      descrizione:
        'Squadra di softair inventata per il portale demo: giochiamo la domenica mattina, nei boschi e in CQB.',
      citta: 'Monza',
      provincia: 'MB',
      temaAccento: '#ff9f1c',
      temaModo: 'scuro',
      // la configurazione guidata è già fatta: chi entra come admin va dritto
      configurataIl: ORA,
    },
  });

  // ------------------------------------------------------------ le persone
  const hashCasuale = async () => bcrypt.hash(randomBytes(24).toString('base64url'), 10);
  const consensi = {
    privacyAccettataIl: ORA,
    privacyVersione: VERSIONE_PRIVACY,
    consensoImmagini: true,
    consensoImmaginiIl: ORA,
  };
  const persone = {};
  let n = 0;
  const crea = async (dati) => {
    n++;
    const { roles = [], ...resto } = dati;
    const campi = {
      ...resto,
      ...consensi,
      dataNascita: new Date(Date.UTC(1984 + (n % 18), n % 12, 3 + n)),
      luogoNascita: ['Monza', 'Milano', 'Lecco', 'Bergamo', 'Como'][n % 5],
      // l'admin di partenza ha la stessa email di Giulia: diventa lei, e
      // non è più «di partenza» (altrimenti la pulizia qui sotto la toglie)
      creatoDalSeed: false,
    };
    const u = await prisma.user.upsert({
      where: { email: dati.email },
      update: { ...campi, ruoli: { set: roles.map((chiave) => ({ chiave })) } },
      create: {
        ...campi,
        passwordHash: await hashCasuale(),
        ruoli: { connect: roles.map((chiave) => ({ chiave })) },
      },
    });
    persone[dati.callsign || dati.nome] = u;
    return u;
  };
  for (const f of FIGURE) {
    await crea({
      email: f.email,
      nome: f.nome,
      cognome: f.cognome,
      callsign: f.callsign,
      telefono: f.telefono,
      stato: f.stato,
      roles: f.roles,
    });
  }
  for (const [i, [nome, cognome, callsign]] of ALTRI.entries()) {
    await crea({
      email: `${slug(nome)}.${slug(cognome)}@${DOMINIO}`,
      nome,
      cognome,
      callsign,
      telefono: `34000002${String(i).padStart(2, '0')}`,
      stato: 'SQUADRA',
      roles: ['ATLETA'],
    });
  }
  for (const [i, [nome, cognome]] of NUOVI.entries()) {
    await crea({
      email: `${slug(nome)}.${slug(cognome)}@${DOMINIO}`,
      nome,
      cognome,
      telefono: `34000003${String(i).padStart(2, '0')}`,
      stato: 'NUOVO',
    });
  }
  // l'admin di partenza non serve: l'admin della demo è Giulia
  await prisma.user.deleteMany({
    where: { creatoDalSeed: true, ruoli: { some: { chiave: 'ADMIN' } } },
  });

  const admin = persone.Regina;
  const tl = persone.Falco;
  const atleta = persone.Lince;
  const squadra = Object.values(persone).filter((u) => u.stato === 'SQUADRA');
  const nuovi = Object.values(persone).filter((u) => u.stato === 'NUOVO');

  // ------------------------------------------------------------ regolamento
  const regolamento = await prisma.documento.upsert({
    where: { slug: 'regolamento' },
    update: {},
    create: {
      tipo: 'REGOLAMENTO',
      slug: 'regolamento',
      titolo: 'Regolamento di squadra',
      sottotitolo: 'Come giochiamo e come stiamo insieme',
      testo: [
        '## In campo',
        '- Gli occhiali protettivi non si tolgono mai, neanche in zona sicura.',
        '- Le repliche si cronografano prima di ogni giornata: 1 joule in CQB, 1,5 nei boschi.',
        '- Colpito si dichiara a voce alta, e si esce con la mano alzata.',
        '',
        '## In squadra',
        '- Si risponde alle attività entro la chiusura delle adesioni.',
        '- La quota si paga prima della giornata: dal gestionale, con il metodo che preferisci.',
        '- Il certificato medico va tenuto in corso di validità.',
      ].join('\n'),
      ordine: 1,
    },
  });
  await prisma.accettazioneDocumento.createMany({
    skipDuplicates: true,
    data: squadra.map((u) => ({
      userId: u.id,
      documentoId: regolamento.id,
      versione: regolamento.aggiornatoIl,
    })),
  });

  // ------------------------------------------------------------ stagione e campi
  const annoInizio = ORA.getMonth() >= 8 ? ORA.getFullYear() : ORA.getFullYear() - 1;
  const stagione =
    (await prisma.stagione.findFirst({ where: { corrente: true } })) ??
    (await prisma.stagione.create({
      data: {
        nome: `${annoInizio}/${annoInizio + 1}`,
        inizio: new Date(Date.UTC(annoInizio, 8, 1)),
        fine: new Date(Date.UTC(annoInizio + 1, 7, 31)),
        corrente: true,
      },
    }));

  const quercia = await prisma.field.create({
    data: {
      nome: 'Bosco delle Querce',
      tipo: 'BOSCHIVO',
      indirizzo: 'Strada vicinale dei Boschi',
      citta: 'Lesmo',
      provincia: 'MB',
      lat: 45.6466,
      lng: 9.31,
      costo: 10,
      nostro: true,
      note: 'Il nostro campo: parcheggio all’ingresso, si entra dal cancello verde.',
    },
  });
  const cqb = await prisma.field.create({
    data: {
      nome: 'Capannone Kilo CQB',
      tipo: 'CQB',
      indirizzo: 'Via dell’Industria 12',
      citta: 'Agrate Brianza',
      provincia: 'MB',
      lat: 45.5753,
      lng: 9.3527,
      costo: 12,
    },
  });
  const cava = await prisma.field.create({
    data: {
      nome: 'Cava Grigia',
      tipo: 'MISTO',
      citta: 'Merate',
      provincia: 'LC',
      lat: 45.6988,
      lng: 9.4199,
      costo: 15,
    },
  });

  const tipi = Object.fromEntries((await prisma.tipoAttivita.findMany()).map((t) => [t.nome, t]));
  const metodi = Object.fromEntries(
    (await prisma.metodoPagamento.findMany()).map((m) => [m.nome, m]),
  );

  // ------------------------------------------------------------ attività
  const attivita = async (dati, referenti = []) => {
    const e = await prisma.event.create({
      data: { stagioneId: stagione.id, createdById: admin.id, ...dati },
    });
    if (referenti.length) {
      await prisma.referenteEvento.createMany({
        data: referenti.map((u) => ({ eventId: e.id, userId: u.id })),
      });
    }
    return e;
  };
  const risposte = async (e, elenco) => {
    for (const [u, status, extra = {}] of elenco) {
      await prisma.eventRsvp.create({
        data: {
          eventId: e.id,
          userId: u.id,
          status,
          respondedAt: giorno(-3 - (u.id.charCodeAt(3) % 5)),
          ...extra,
        },
      });
    }
  };
  const quota = (e, u, importo, stato = {}) =>
    prisma.payment.create({
      data: {
        userId: u.id,
        tipo:
          e.tipoId === tipi.Torneo?.id
            ? 'TORNEO'
            : e.tipoId === tipi.Allenamento?.id
              ? 'ALLENAMENTO'
              : 'EVENTO',
        descrizione: `Quota «${e.titolo}»`,
        importo,
        status: 'DA_PAGARE',
        scadenza: e.inizio,
        eventId: e.id,
        ...stato,
      },
    });
  const pagata = (importo, metodo, quando) => ({
    status: 'PAGATO',
    pagato: importo,
    pagatoIl: quando,
    metodoId: metodi[metodo]?.id ?? null,
    recordedById: persone.Cassa.id,
  });

  // la settimana scorsa: conclusa, con appello e debriefing
  const nebbia = await attivita(
    {
      titolo: 'Op. Nebbia di Novembre',
      descrizione:
        'Scenario a obiettivi: due fazioni, tre punti da tenere. Ritrovo al parcheggio del campo.',
      tipoId: tipi.Partita?.id,
      status: 'CONCLUSA',
      visibilita: 'TEAM',
      inizio: giorno(-10, 8, 30),
      fine: giorno(-10, 13, 0),
      fieldId: quercia.id,
      costo: 15,
      appelloIl: giorno(-10, 13, 15),
      appelloDaId: tl.id,
    },
    [tl],
  );
  const presentiNebbia = squadra.slice(0, 11);
  await risposte(
    nebbia,
    presentiNebbia.map((u, i) => [u, 'PRESENTE', { assegnazione: 'TITOLARE', presente: i !== 7 }]),
  );
  await risposte(
    nebbia,
    squadra.slice(11).map((u) => [u, 'ASSENTE']),
  );
  for (const [i, u] of presentiNebbia.entries()) {
    await quota(
      nebbia,
      u,
      15,
      pagata(15, ['Contanti', 'Satispay', 'Bonifico'][i % 3], giorno(-11 + (i % 3))),
    );
  }
  await prisma.debriefing.create({
    data: {
      eventId: nebbia.id,
      titolo: 'Com’è andata',
      testo:
        'Nebbia fitta fino alle dieci: le comunicazioni radio hanno fatto la differenza.\n\n' +
        '- **Bene:** la presa del punto B in tre minuti, con la copertura di Orso.\n' +
        '- **Da migliorare:** troppi colpiti in uscita dalla zona sicura.\n\n' +
        'Prossima volta: briefing di dieci minuti sui canali radio prima di partire.',
      pubblicato: true,
      autoreId: tl.id,
    },
  });

  // due settimane e mezzo fa: allenamento
  const allenamento = await attivita({
    titolo: 'Allenamento: movimento a squadre',
    tipoId: tipi.Allenamento?.id,
    status: 'CONCLUSA',
    visibilita: 'TUTTI',
    inizio: giorno(-17, 9, 0),
    fine: giorno(-17, 12, 0),
    fieldId: cqb.id,
    appelloIl: giorno(-17, 12, 10),
    appelloDaId: tl.id,
  });
  await risposte(
    allenamento,
    squadra.slice(2, 9).map((u) => [u, 'PRESENTE', { presente: true }]),
  );

  // fra pochi giorni: la prossima partita, con quote in tutti gli stati
  const lince = await attivita(
    {
      titolo: 'Op. Lince Bianca',
      descrizione:
        'Recupero di un pacco in territorio nemico. Kit leggero, borraccia e radio carica.\n\nPranzo al sacco insieme dopo la partita.',
      tipoId: tipi.Partita?.id,
      status: 'RILASCIATA',
      visibilita: 'TEAM',
      inizio: giorno(4, 8, 30),
      fine: giorno(4, 13, 0),
      oraRitrovo: giorno(4, 8, 0),
      ritrovo: 'Parcheggio del campo',
      fieldId: quercia.id,
      costo: 15,
      chiusuraIscrizioni: giorno(3, 20, 0),
    },
    [tl],
  );
  const vengono = squadra.filter((u) => u.id !== persone.Kilo.id).slice(0, 9);
  await risposte(
    lince,
    [
      ...vengono.map((u) => [u, 'PRESENTE']),
      [persone.Kilo, 'FORSE'],
      [persone.Mamba, 'FORSE'],
      [persone.Sierra, 'ASSENTE'],
    ].filter(([u], i, a) => a.findIndex(([v]) => v.id === u.id) === i),
  );
  for (const [i, u] of vengono.entries()) {
    if (u.id === atleta.id) {
      await quota(lince, u, 15); // Marta deve ancora pagare: lo vede appena entra
    } else if (i === 5) {
      // ha detto «ho pagato»: la segreteria lo deve confermare
      await quota(lince, u, 15, {
        dichiaratoIl: giorno(-1, 21, 10),
        metodoId: metodi.Satispay?.id ?? null,
      });
    } else if (i % 3 === 0) {
      await quota(lince, u, 15);
    } else {
      await quota(lince, u, 15, pagata(15, 'Satispay', giorno(-2)));
    }
  }

  // open day: aperto anche ai nuovi
  const open = await attivita(
    {
      titolo: 'Open day: prova il softair',
      descrizione:
        'Giornata aperta a chi vuole provare: repliche e protezioni a noleggio, una breve spiegazione delle regole e due partite facili.',
      tipoId: tipi.Allenamento?.id,
      status: 'RILASCIATA',
      visibilita: 'TUTTI',
      inizio: giorno(9, 9, 30),
      fine: giorno(9, 12, 30),
      fieldId: quercia.id,
      costoEsterni: 10,
      kitNoleggio: 6,
    },
    [tl],
  );
  await risposte(open, [
    [tl, 'PRESENTE'],
    [persone.Orso, 'PRESENTE'],
    [persone.Volpe, 'PRESENTE'],
    ...nuovi.map((u) => [u, 'PRESENTE']),
  ]);

  // riunione online
  await attivita({
    titolo: 'Riunione: programma invernale',
    descrizione: 'Calendario da gennaio a marzo, nuovi ingressi e acquisti di squadra.',
    tipoId: tipi.Riunione?.id,
    status: 'RILASCIATA',
    visibilita: 'TEAM',
    inizio: giorno(12, 21, 0),
    fine: giorno(12, 22, 0),
    linkRiunione: 'https://meet.example.org/falchi-acciaio',
  });

  // torneo: posti contati, quota più alta
  const torneo = await attivita(
    {
      titolo: 'Torneo d’Inverno: Coppa Brughiera',
      descrizione:
        'Otto squadre, girone all’italiana la mattina e finali il pomeriggio. Massimo 12 dei nostri.',
      tipoId: tipi.Torneo?.id,
      status: 'RILASCIATA',
      visibilita: 'TEAM',
      inizio: giorno(24, 8, 0),
      fine: giorno(24, 17, 0),
      fieldId: cava.id,
      costo: 35,
      maxPartecipanti: 12,
      chiusuraIscrizioni: giorno(18, 20, 0),
    },
    [tl, admin],
  );
  const torneisti = [admin, tl, persone.Orso, persone.Ghost, persone.Tank, persone.Nova];
  await risposte(
    torneo,
    torneisti.map((u) => [u, 'PRESENTE']),
  );
  for (const u of torneisti) await quota(torneo, u, 35);

  // ancora in bozza: la vede solo chi gestisce il calendario
  await attivita({
    titolo: 'Op. Ultimo dell’Anno',
    tipoId: tipi.Partita?.id,
    status: 'CREATA',
    inizio: giorno(38, 9, 0),
    fine: giorno(38, 13, 0),
    fieldId: quercia.id,
    costo: 15,
  });

  // ------------------------------------------------------------ quota associativa
  for (const [i, u] of squadra.entries()) {
    const descrizione = `Quota associativa ${stagione.nome}`;
    if (i === 4 || u.id === atleta.id) {
      await prisma.payment.create({
        data: { userId: u.id, tipo: 'ISCRIZIONE', descrizione, importo: 50, scadenza: giorno(20) },
      });
    } else {
      await prisma.payment.create({
        data: {
          userId: u.id,
          tipo: 'ISCRIZIONE',
          descrizione,
          importo: 50,
          ...pagata(50, i % 2 ? 'Bonifico' : 'Contanti', giorno(-40 + i)),
        },
      });
    }
  }

  // ------------------------------------------------------------ certificati
  for (const [i, u] of squadra.entries()) {
    const scade =
      u.id === atleta.id
        ? giorno(25)
        : i === 4
          ? giorno(12)
          : i === 6
            ? giorno(-6)
            : giorno(120 + i * 15);
    const file = await scriviFile(
      'certificati',
      `certificato-${slug(u.cognome)}.pdf`,
      pdfFinto(`Certificato di ${u.nome} ${u.cognome}`),
    );
    await prisma.medicalCertificate.create({
      data: {
        userId: u.id,
        tipo: 'NON_AGONISTICO',
        status: i === 9 ? 'IN_ATTESA' : scade < ORA ? 'SCADUTO' : 'VALIDO',
        rilasciatoIl: new Date(scade.getTime() - 365 * 86400_000),
        scadeIl: scade,
        mimeType: 'application/pdf',
        ...file,
        reviewedById: i === 9 ? null : persone.Cassa.id,
        reviewedAt: i === 9 ? null : giorno(-30),
      },
    });
  }

  // ------------------------------------------------------------ bacheca e sondaggio
  const bacheca = await prisma.bacheca.create({
    data: {
      nome: 'Comunicazioni',
      descrizione: 'Gli avvisi della squadra',
      pubblico: 'SQUADRA',
      creataDaId: admin.id,
      moderatoreId: admin.id,
    },
  });
  await prisma.messaggioBacheca.createMany({
    data: [
      {
        bachecaId: bacheca.id,
        autoreId: admin.id,
        titolo: 'Benvenuti nel gestionale!',
        testo:
          'Da oggi attività, quote e certificati passano da qui. Rispondete alle attività dal calendario e pagate la quota dalla sezione pagamenti: niente più messaggi sparsi.',
        pubblicatoIl: giorno(-20),
      },
      {
        bachecaId: bacheca.id,
        autoreId: tl.id,
        titolo: 'Cronografo prima della Lince Bianca',
        testo:
          'Sabato sera alle 21 in sede si cronografano le repliche per la partita di domenica. Portate le batterie cariche.',
        pubblicatoIl: giorno(-1, 18, 30),
      },
    ],
  });

  const sondaggio = await prisma.sondaggio.create({
    data: {
      domanda: 'Cena di fine anno: quale sera?',
      dettaglio: 'Pizzeria da Gino, come l’anno scorso. Si può scegliere più di una sera.',
      sceltaMultipla: true,
      destinatari: 'SQUADRA',
      scadeIl: giorno(6, 20, 0),
      creatoDaId: admin.id,
    },
  });
  const opzioni = [];
  for (const [i, testo] of [
    'Venerdì 19 dicembre',
    'Sabato 20 dicembre',
    'Venerdì 9 gennaio',
  ].entries()) {
    opzioni.push(
      await prisma.opzioneSondaggio.create({
        data: { sondaggioId: sondaggio.id, testo, ordine: i },
      }),
    );
  }
  const voti = [
    [admin, 0],
    [admin, 1],
    [tl, 1],
    [persone.Orso, 1],
    [persone.Volpe, 0],
    [persone.Ghost, 2],
    [persone.Tank, 1],
    [persone.Eco, 0],
    [persone.Nova, 1],
  ];
  await prisma.votoSondaggio.createMany({
    data: voti.map(([u, o]) => ({
      sondaggioId: sondaggio.id,
      opzioneId: opzioni[o].id,
      userId: u.id,
    })),
  });

  console.log(
    `[demo] fatto: ${Object.keys(persone).length} persone, 7 attività, quote, certificati, bacheca e sondaggio`,
  );
}

main()
  .catch((e) => {
    console.error('[demo] errore:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
