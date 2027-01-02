import { readFile } from 'fs/promises';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@zerodark.team';
const PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ZeroDark2026!';
const DEBUG = process.env.DEBUG_LOGIN === '1';
const DEMO = process.env.AMBIENTE === 'demo';

/**
 * Il proprietario del gestionale, quando lo crea la console ZeroDark: nome,
 * cognome, data di nascita (AAAA-MM-GG) e telefono del primo amministratore.
 * Un campo vuoto resta quello generico di sempre.
 */
const pulito = (v) => (v || '').trim() || null;
const PROPRIETARIO = {
  nome: pulito(process.env.SEED_ADMIN_NOME),
  cognome: pulito(process.env.SEED_ADMIN_COGNOME),
  nascita: /^\d{4}-\d{2}-\d{2}$/.test(pulito(process.env.SEED_ADMIN_NASCITA) || '')
    ? new Date(`${process.env.SEED_ADMIN_NASCITA.trim()}T12:00:00Z`)
    : null,
  telefono: pulito(process.env.SEED_ADMIN_TELEFONO),
};

/** Account di prova, uno per figura: alimentano i pulsanti di accesso rapido. */
const FIGURE = [
  {
    email: 'amministrazione@zerodark.team',
    telefono: '3401110001',
    nome: 'Anna',
    cognome: 'Amministrazione',
    callsign: 'Papyrus',
    roles: ['AMMINISTRAZIONE', 'ATLETA'],
    stato: 'SQUADRA',
  },
  {
    email: 'segreteria@zerodark.team',
    telefono: '3401110002',
    nome: 'Sara',
    cognome: 'Segreteria',
    callsign: 'Cash',
    roles: ['SEGRETERIA'],
    stato: 'SQUADRA',
  },
  {
    email: 'tl@zerodark.team',
    telefono: '3401110003',
    nome: 'Luca',
    cognome: 'Leader',
    callsign: 'Wolf',
    roles: ['TL', 'ATLETA'],
    stato: 'SQUADRA',
  },
  {
    email: 'atleta@zerodark.team',
    telefono: '3401110004',
    nome: 'Marco',
    cognome: 'Atleta',
    callsign: 'Vipera',
    roles: ['ATLETA'],
    stato: 'SQUADRA',
  },
  {
    email: 'nuovo@zerodark.team',
    telefono: '3401110005',
    nome: 'Nico',
    cognome: 'Nuovo',
    callsign: null,
    roles: [],
    stato: 'NUOVO',
  },
];

async function creaSeNonEsiste(dati) {
  const esistente = await prisma.user.findUnique({ where: { email: dati.email } });
  if (esistente) return false;

  // i ruoli per chiave (ADMIN, ATLETA…): quelli di fabbrica li crea la migrazione
  const { roles = [], ...resto } = dati;
  await prisma.user.create({
    data: {
      ...resto,
      ruoli: { connect: roles.map((chiave) => ({ chiave })) },
      passwordHash: await bcrypt.hash(PASSWORD, 10),
      privacyAccettataIl: new Date(),
      privacyVersione: '2026-09-01',
    },
  });
  return true;
}


/**
 * Porta nel database lo statuto e il regolamento che stavano nei file.
 *
 * Una migrazione SQL il volume non lo può leggere, quindi il travaso si fa
 * qui, una volta sola: se un documento con quello slug esiste già non si tocca
 * niente. I file restano dove sono — se qualcosa andasse storto il testo è
 * ancora lì, e non si è perso nulla.
 */
async function importaDocumenti() {
  const cartella = process.env.UPLOAD_DIR || 'uploads';

  const daPortare = [
    {
      slug: 'statuto',
      tipo: 'STATUTO',
      titolo: 'Statuto',
      sottotitolo: 'Le regole con cui il team esiste: scopo, soci, organi, quote',
      file: 'documenti/statuto.md',
    },
    {
      slug: 'regolamento',
      tipo: 'REGOLAMENTO',
      titolo: 'Regolamento',
      sottotitolo: 'Come ci si comporta in campo e fuori: sicurezza, condotta, sanzioni',
      file: 'documenti/regolamento.md',
    },
  ];

  // Il regolamento del mercatino invece nasce con l'applicazione: il testo
  // sta nel repository e arriva insieme al codice che descrive. Da qui in poi
  // è un documento come gli altri e lo si corregge dall'interfaccia — questo
  // giro non lo tocca più, perché controlla solo se lo slug esiste.
  const suoTesto = await readFile(
    new URL('./testi/regolamento-mercatino.md', import.meta.url),
    'utf8',
  ).catch(() => null);
  if (suoTesto !== null) {
    daPortare.push({
      slug: 'mercatino',
      tipo: 'REGOLAMENTO',
      titolo: 'Regolamento del mercatino',
      sottotitolo: 'Cosa si vende, come ci si comporta, come funzionano gli ordini',
      testo: suoTesto,
      ordine: 10,
    });
  }

  for (const d of daPortare) {
    const esistente = await prisma.documento.findUnique({ where: { slug: d.slug } });

    if (esistente) {
      // Il regolamento del mercatino nasce con l'applicazione, quindi finché
      // nessuno l'ha corretto a mano le sue nuove versioni continuano ad
      // arrivare da qui. Al primo salvataggio dall'interfaccia il testo diventa
      // del team e questo giro non lo tocca più.
      const maiToccato = d.testo && !esistente.aggiornatoDaId;
      if (maiToccato && esistente.testo !== d.testo) {
        await prisma.documento.update({
          where: { id: esistente.id },
          data: { testo: d.testo, titolo: d.titolo, sottotitolo: d.sottotitolo },
        });
        // cambiando il testo cambia anche la data: chi l'aveva accettato lo
        // rilegge, ed è giusto — le regole non sono più quelle
        console.log(`[seed] documento "${d.slug}" aggiornato dal testo di serie`);
      }
      continue;
    }

    const testo = d.testo ?? (await readFile(path.join(cartella, d.file), 'utf8').catch(() => null));

    // lo statuto si crea comunque, anche vuoto: è la pagina che chi ha i
    // permessi va ad aprire per scriverlo. Un regolamento che non c'è invece
    // non si inventa: l'elenco resta vuoto finché qualcuno non ne scrive uno
    if (testo === null && d.tipo !== 'STATUTO') continue;

    await prisma.documento.create({
      data: {
        slug: d.slug,
        tipo: d.tipo,
        titolo: d.titolo,
        sottotitolo: d.sottotitolo,
        testo: testo ?? '',
        ordine: d.ordine ?? 0,
      },
    });
    console.log(`[seed] documento "${d.slug}" ${testo === null ? 'creato vuoto' : 'importato dal file'}`);
  }
}

async function main() {
  // L'admin di partenza serve a una cosa sola: non restare chiusi fuori da
  // un'installazione nuova. Quindi si crea quando di amministratori non ce n'è
  // nessuno, non quando manca quella certa email: un account cancellato apposta
  // non deve ricomparire a ogni riavvio.
  const veri = await prisma.user.count({
    where: { ruoli: { some: { chiave: 'ADMIN' } }, creatoDalSeed: false },
  });

  if (veri > 0) {
    // c'è un amministratore vero: quello di partenza ha finito il suo lavoro e
    // se ne va, altrimenti resterebbe lì per sempre con la password di default
    const iniziali = await prisma.user.deleteMany({
      where: { creatoDalSeed: true, ruoli: { some: { chiave: 'ADMIN' } } },
    });
    console.log(
      iniziali.count > 0
        ? `[seed] ${veri} amministratori veri: rimosso l'admin di partenza`
        : `[seed] ${veri} amministratori, non tocco niente`,
    );
  } else if (await creaSeNonEsiste({
    email: EMAIL,
    nome: PROPRIETARIO.nome ?? 'Admin',
    // il nome della squadra, se il gestionale è di un'altra (NOME_SQUADRA)
    cognome: PROPRIETARIO.cognome ?? (process.env.NOME_SQUADRA || 'Zero Dark'),
    // il proprietario il nome di battaglia se lo mette lui
    callsign: PROPRIETARIO.nome ? null : process.env.NOME_SQUADRA ? 'Admin' : 'Zero',
    // un numero finto solo per Zero Dark (le prove): altrove nessun numero inventato
    telefono: PROPRIETARIO.telefono ?? (process.env.NOME_SQUADRA ? null : '3401110000'),
    dataNascita: PROPRIETARIO.nascita,
    roles: ['ADMIN', 'ATLETA'],
    stato: 'SQUADRA',
    // Con nome e cognome è una persona vera, il proprietario: resta anche
    // quando nascono altri amministratori. Senza è l'admin di partenza, che
    // se ne va appena ce n'è uno vero.
    creatoDalSeed: !(PROPRIETARIO.nome && PROPRIETARIO.cognome),
  })) {
    console.log(`[seed] nessun amministratore: creato ${EMAIL}`);
  } else {
    console.log(`[seed] in attesa del primo amministratore vero: resta ${EMAIL}`);
  }

  // il portale demo ha i suoi personaggi (seed-demo.mjs), non quelli di Zero Dark
  if (DEBUG && !DEMO) {
    let n = 0;
    for (const f of FIGURE) if (await creaSeNonEsiste(f)) n++;
    // la password non si stampa: è quella dell'admin di partenza, e i log
    // finiscono in posti (l'automazione di rilascio) che non sono segreti
    if (n > 0) console.log(`[seed] creati ${n} account di prova, con la password dell'admin di partenza`);
  }

  // tipologie di partenza: sono dati di base, l'admin poi le modifica
  if ((await prisma.tipoAttivita.count()) === 0) {
    await prisma.tipoAttivita.createMany({
      data: [
        { nome: 'Partita', colore: 'verde', tipoQuota: 'EVENTO', riserve: false, chatAperta: true, ordine: 1 },
        { nome: 'Torneo', colore: 'rosso', tipoQuota: 'TORNEO', riserve: true, ordine: 2 },
        { nome: 'Gara', colore: 'ambra', tipoQuota: 'GARA', riserve: true, ordine: 3 },
        {
          nome: 'Allenamento',
          colore: 'azzurro',
          tipoQuota: 'ALLENAMENTO',
          riserve: false,
          chatAperta: true,
          ordine: 4,
        },
        { nome: 'Riunione', colore: 'grigio', tipoQuota: 'ALTRO', riserve: false, ordine: 5 },
      ],
    });
    console.log('[seed] create 5 tipologie di attività');
  }

  // metodi di incasso di partenza
  if ((await prisma.metodoPagamento.count()) === 0) {
    await prisma.metodoPagamento.createMany({
      data: [
        { nome: 'Contanti', tipo: 'CONTANTI', ordine: 1, descrizione: 'Consegnati a mano al referente' },
        {
          nome: 'Bonifico',
          ordine: 2,
          selfService: true,
          tipo: 'BONIFICO',
        },
        { nome: 'Satispay', tipo: 'SATISPAY', ordine: 3, selfService: true },
        { nome: 'PayPal', tipo: 'PAYPAL', ordine: 4, selfService: true },
        { nome: 'Altro', ordine: 9 },
      ],
    });
    console.log('[seed] creati 5 metodi di pagamento');
  }

  // Nessun campo di esempio: un gestionale nuovo parte vuoto, i suoi campi li
  // aggiunge la squadra (prima ne nascevano due inventati, a Bergamo e Brescia).

  // statuto e regolamento di Zero Dark: nella demo c'è un regolamento inventato
  if (!DEMO) await importaDocumenti();
}

main()
  .catch((e) => {
    console.error('[seed] errore:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
