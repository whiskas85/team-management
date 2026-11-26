'use server';

import { leggiOspite, segnalaVisita } from '@/lib/demo-visite';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { CALLSIGN_PRESO, callsignOccupato } from '@/lib/callsign';
import {
  apriAttesaMfa,
  chiudiAttesaMfa,
  createSession,
  destroySession,
  hashPassword,
  leggiAttesaMfa,
  verifyPassword,
} from '@/lib/auth';
import { controllaCodice, mfaAttiva } from '@/lib/mfa';
import { VERSIONE_PRIVACY } from '@/lib/gdpr';
import { inDemo } from '@/lib/ambiente';
import { FIGURE_DEMO, NO_IN_DEMO, type FiguraDemo } from '@/lib/demo';
import { randomBytes } from 'crypto';
// la data si legge con l'aiuto di sempre e non con `new Date`: "2004-05-15"
// letta come mezzanotte UTC, a est di Greenwich, diventa il giorno prima
import { data } from '@/lib/form';
import { percorsoDopo } from '@/lib/format';

export type StatoForm = {
  errore?: string;
  ok?: string;
  /** Registrazione fermata: la persona c'è già, e l'errore porta all'accesso. */
  giaRegistrato?: boolean;
};

const testo = (fd: FormData, k: string) => (fd.get(k)?.toString() ?? '').trim();
const flag = (fd: FormData, k: string) => {
  const v = testo(fd, k);
  return v === 'on' || v === 'true' || v === '1';
};

export async function accedi(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const identita = testo(fd, 'email').toLowerCase();
  const password = testo(fd, 'password');

  if (!identita || !password) {
    return { errore: 'Inserisci callsign, email o telefono, e la password.' };
  }

  // Si entra con quello che uno si ricorda: il callsign, l'email o il proprio
  // numero di telefono. Il confronto sul callsign ignora le maiuscole.
  let user = await prisma.user.findUnique({ where: { email: identita } });

  if (!user) {
    const perCallsign = await prisma.user.findMany({
      where: { callsign: { equals: identita, mode: 'insensitive' } },
      take: 2,
    });
    // due persone con lo stesso callsign renderebbero l'accesso una lotteria:
    // meglio dirlo e farsi dare l'email
    if (perCallsign.length > 1) {
      return { errore: 'Questo callsign appartiene a più operatori: entra con l’email.' };
    }
    user = perCallsign[0] ?? null;
  }

  // Il telefono si confronta a sole cifre: in rubrica lo stesso numero è
  // scritto in cinque modi — con il prefisso, con gli spazi, con il trattino —
  // e chi entra digita quello che ha in testa. Si guardano le ultime nove
  // cifre, così "+39 333 1234567" e "3331234567" sono la stessa persona.
  if (!user) {
    const cifre = identita.replace(/\D/g, '');
    if (cifre.length >= 8) {
      const coda = cifre.slice(-9);
      const perTelefono = await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM "User"
        WHERE regexp_replace(COALESCE(telefono, ''), '[^0-9]', '', 'g') LIKE ${'%' + coda}
          AND telefono IS NOT NULL AND telefono <> ''
        LIMIT 2`;
      if (perTelefono.length > 1) {
        return { errore: 'Questo numero risulta a più operatori: entra con l’email.' };
      }
      if (perTelefono[0]) {
        user = await prisma.user.findUnique({ where: { id: perTelefono[0].id } });
      }
    }
  }

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return { errore: 'Credenziali non valide.' };
  }
  if (user.stato === 'DISABILITATO') {
    return { errore: 'Account disabilitato. Contatta l’amministrazione del team.' };
  }

  // verifica in due passaggi: la password da sola non basta, manca il codice
  if (user.mfaAttivoIl) {
    await apriAttesaMfa(user.id, flag(fd, 'ricordami'), percorsoDopo(fd.get('dopo')));
    redirect('/login/codice');
  }

  await prisma.user.update({ where: { id: user.id }, data: { ultimoAccesso: new Date() } });
  await createSession(user.id, flag(fd, 'ricordami'));
  // arrivato da un link verso una pagina precisa: si va lì
  redirect(percorsoDopo(fd.get('dopo')) ?? '/dashboard');
}

/**
 * Il secondo passaggio dell'accesso: il codice dell'app (o uno di recupero).
 * Chi sta entrando lo dice il cookie d'attesa, che vale cinque minuti.
 */
export async function confermaCodiceAccesso(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const attesa = await leggiAttesaMfa();
  if (!attesa) return { errore: 'È passato troppo tempo: rientra con la password.' };

  const esito = await controllaCodice(attesa.userId, testo(fd, 'codice'));
  if (!esito.ok) return { errore: esito.errore };

  const user = await prisma.user.findUnique({
    where: { id: attesa.userId },
    select: { stato: true },
  });
  if (!user || user.stato === 'DISABILITATO') {
    await chiudiAttesaMfa();
    return { errore: 'Account disabilitato. Contatta l’amministrazione del team.' };
  }

  await prisma.user.update({ where: { id: attesa.userId }, data: { ultimoAccesso: new Date() } });
  await createSession(attesa.userId, attesa.ricordami);
  await chiudiAttesaMfa();
  // entrato con un codice di recupero: gliene restano meno, glielo si dice nel profilo
  redirect(esito.recupero ? '/profilo?mfa=recupero' : (attesa.dopo ?? '/dashboard'));
}

/**
 * Accesso rapido di sviluppo: entra come il primo account che ha il ruolo
 * richiesto. Attivo solo con DEBUG_LOGIN=1, così in produzione sparisce.
 */
export async function accessoDebug(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  if (process.env.DEBUG_LOGIN !== '1') return { errore: 'Accesso rapido disattivato.' };

  const email = testo(fd, 'email');
  // Nel portale demo si entra solo coi personaggi, e il personaggio si rimette
  // a posto prima di entrare: un altro visitatore può averlo disabilitato,
  // avergli tolto un ruolo o cambiato lo stato
  if (inDemo) {
    const f = FIGURE_DEMO.find((x) => x.email === email);
    if (!f) return { errore: 'Personaggio sconosciuto.' };
    // prima ci si presenta (il modulo sopra i personaggi)
    if (!(await leggiOspite())) {
      return { errore: 'Prima presentati: nome, cognome, telefono ed email.' };
    }
    const id = await ripristinaFigura(f);
    await createSession(id, false);
    // lo si racconta al gestionale vero: la demo stanotte si svuota
    await segnalaVisita('ENTRATO', f.etichetta);
    redirect('/dashboard');
  }
  // L'admin di prova non c'è sempre: nel test sul server l'admin di partenza
  // ha un'altra email, e dopo una copia dei dati veri ci sono solo gli admin
  // veri. Allora si entra come il primo amministratore che c'è.
  const user =
    (await prisma.user.findUnique({ where: { email } })) ??
    (email === 'admin@zerodark.team'
      ? await prisma.user.findFirst({
          where: { ruoli: { some: { chiave: 'ADMIN' } } },
          orderBy: { createdAt: 'asc' },
        })
      : null);
  if (!user) return { errore: `Account di prova ${email} non trovato.` };

  await createSession(user.id, false);
  redirect('/dashboard');
}

export async function registrati(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  // nel portale demo l'account è di tutti i visitatori: non si tocca
  if (inDemo) return { errore: NO_IN_DEMO };
  const nome = testo(fd, 'nome');
  const cognome = testo(fd, 'cognome');
  const email = testo(fd, 'email').toLowerCase();
  const callsign = testo(fd, 'callsign');
  const telefono = testo(fd, 'telefono');
  const luogoNascita = testo(fd, 'luogoNascita');
  const dataNascita = data(fd, 'dataNascita');
  const password = testo(fd, 'password');
  const conferma = testo(fd, 'conferma');

  if (!nome || !cognome || !email || !password) {
    return { errore: 'Nome, cognome, email e password sono obbligatori.' };
  }

  // Gli stessi dati che si chiedono a chi viene inserito a mano, e per lo
  // stesso motivo: servono per tesseramento e polizza, e recuperarli mesi dopo
  // vuol dire rincorrere qualcuno che intanto ha smesso di rispondere. Sono
  // quattro righe in più adesso, contro una rincorsa poi.
  if (!telefono) return { errore: 'Il telefono è obbligatorio.' };
  if (!dataNascita) return { errore: 'La data di nascita è obbligatoria.' };
  if (!luogoNascita) return { errore: 'Il luogo di nascita è obbligatorio.' };
  if (dataNascita > new Date()) return { errore: 'La data di nascita è nel futuro.' };

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { errore: 'Email non valida.' };
  if (password.length < 8) return { errore: 'La password deve avere almeno 8 caratteri.' };
  if (password !== conferma) return { errore: 'Le due password non coincidono.' };
  if (!flag(fd, 'privacy')) {
    return { errore: 'Per creare l’account devi accettare l’informativa privacy.' };
  }

  const esistente = await prisma.user.findUnique({ where: { email } });
  if (esistente) {
    return {
      errore: 'Esiste già un account con questa email: accedi con quello.',
      giaRegistrato: true,
    };
  }

  // Stesso nome e stesso cognome: è quasi sempre la stessa persona che si
  // registra una seconda volta (un'altra email, il telefono nuovo), e due
  // account vogliono dire risposte, quote e certificati divisi a metà. Si
  // ferma qui e la si manda ad accedere col suo. Un omonimo vero lo crea chi
  // gestisce i nuovi, a mano.
  const omonimo = await stessaPersona(nome, cognome);
  if (omonimo) {
    return {
      errore: `Risulti già registrato come ${omonimo}: accedi con il tuo account invece di crearne un altro. Se non ricordi la password, chiedi a chi segue la squadra un link di accesso.`,
      giaRegistrato: true,
    };
  }

  // il callsign serve anche per entrare: due uguali e l'accesso diventa ambiguo
  if (callsign) {
    const preso = await callsignOccupato(callsign);
    if (preso) return { errore: CALLSIGN_PRESO(callsign, preso) };
  }

  const adesso = new Date();
  const consensoImmagini = flag(fd, 'immagini');

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      nome,
      cognome,
      callsign: callsign || null,
      telefono,
      dataNascita,
      luogoNascita,
      // In attesa del via libera: fino ad allora vede una pagina sola. Chi
      // arriva dal sito non l'ha ancora visto in faccia nessuno, e il
      // calendario della squadra dice dove siamo e quando.
      stato: 'REGISTRATO',
      privacyAccettataIl: adesso,
      privacyVersione: VERSIONE_PRIVACY,
      consensoImmagini,
      consensoImmaginiIl: consensoImmagini ? adesso : null,
      ultimoAccesso: adesso,
    },
  });

  // Chi può decidere lo sa subito, anche col gestionale chiuso. Il messaggio
  // non dice chi è: una notifica si legge sullo schermo bloccato, e lì può
  // leggerla chiunque abbia in mano il telefono.
  const { avvisa, chiSegueINuovi } = await import('@/lib/push');
  void chiSegueINuovi()
    .then((chi) =>
      avvisa(chi, {
        titolo: 'Una richiesta di accesso',
        testo: 'Qualcuno ha chiesto di entrare: la trovi in Nuovi.',
        url: '/admin/nuovi',
        tag: 'registrazioni',
      }),
    )
    .catch(() => {
      /* un avviso mancato non deve far fallire una registrazione riuscita */
    });

  // L'email di verifica parte da sola, se la squadra ha un server di posta:
  // senza aspettarla, perché un server lento non deve fermare l'iscrizione.
  // L'indirizzo si prende adesso, finché c'è la richiesta a dirlo.
  const posta = await import('@/lib/posta');
  if (await posta.serverPosta()) {
    const base = await posta.indirizzoPubblico();
    const { mandaVerifica } = await import('@/lib/verifica-email');
    void mandaVerifica(user.id, base)
      .then((e) => e.errore && console.error('[registrazione] verifica non partita:', e.errore))
      .catch(() => {});
  }

  await createSession(user.id, flag(fd, 'ricordami'));
  redirect('/in-attesa');
}

/**
 * Il pulsante del link di accesso.
 *
 * È un'azione e non una semplice apertura di pagina per due ragioni che vanno
 * insieme: le azioni possono scrivere il cookie di sessione (le pagine no), e
 * soprattutto **nessun robot preme un pulsante**. L'anteprima che WhatsApp
 * costruisce aprendo il link non arriva fin qui, e il gettone resta buono per
 * la persona a cui è stato mandato.
 *
 * L'ordine conta: prima la sessione, poi si spegne il gettone. Se qualcosa va
 * storto nel mezzo, il link resta valido e si può riprovare.
 */
export async function entraConGettone(fd: FormData): Promise<void> {
  const { verificaGettone, bruciaGettone } = await import('@/lib/gettoni');

  const esito = await verificaGettone(testo(fd, 'gettone'));
  if (!esito.ok) redirect(`/login?accesso=${esito.motivo}`);

  // Chi è già collegato come qualcun altro non entra al posto suo, e
  // soprattutto non gli brucia il link: la pagina lo dice già, ma il pulsante
  // può essere premuto da una scheda aperta prima dell'accesso.
  const { getCurrentUser } = await import('@/lib/auth');
  const chiSta = await getCurrentUser();
  if (chiSta && chiSta.id !== esito.userId) redirect('/dashboard');

  // Con la verifica in due passaggi accesa il link non basta: serve anche il
  // codice. Il link si spegne adesso, l'accesso lo completa la pagina del codice.
  if (await mfaAttiva(esito.userId)) {
    await prisma.user.update({
      where: { id: esito.userId },
      data: { deveCambiarePassword: true },
    });
    await bruciaGettone(esito.gettoneId);
    await apriAttesaMfa(esito.userId, false, '/cambia-password');
    redirect('/login/codice');
  }

  // chi entra così deve comunque scegliersi una password: il link consegna le
  // chiavi, non tiene il posto di una password
  await prisma.user.update({
    where: { id: esito.userId },
    data: { deveCambiarePassword: true, ultimoAccesso: new Date() },
  });
  await createSession(esito.userId, false);
  await bruciaGettone(esito.gettoneId);

  redirect('/cambia-password');
}

export async function esci() {
  await destroySession();
  redirect('/login');
}

/** Nome e cognome confrontati come li scriverebbe una persona: senza maiuscole, accenti, spazi doppi. */
const normale = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** C'è già qualcuno con questo nome e cognome? Ne restituisce il nome com'è scritto. */
async function stessaPersona(nome: string, cognome: string): Promise<string | null> {
  const candidati = await prisma.user.findMany({
    where: {
      cognome: { equals: cognome.trim(), mode: 'insensitive' },
    },
    select: { nome: true, cognome: true },
  });
  // il filtro del database non conosce gli accenti: il confronto vero si fa qui
  const n = normale(nome);
  const c = normale(cognome);
  const tutti = candidati.length
    ? candidati
    : await prisma.user.findMany({ select: { nome: true, cognome: true } });
  const trovato = tutti.find((u) => normale(u.nome) === n && normale(u.cognome) === c);
  return trovato ? `${trovato.nome} ${trovato.cognome}` : null;
}

/**
 * Un personaggio della demo com'era all'inizio: c'è, è abilitato, ha il suo
 * stato e i suoi ruoli, niente MFA né password da cambiare, consensi e
 * documenti accettati (altrimenti il visitatore si fermerebbe su /consensi).
 * Nome, foto e il resto del profilo restano come li ha lasciati chi è passato
 * prima: la notte rimette a posto anche quelli.
 */
async function ripristinaFigura(f: FiguraDemo) {
  const adesso = new Date();
  const comune = {
    stato: f.stato,
    disabledAt: null,
    deveCambiarePassword: false,
    mfaSegreto: null,
    mfaAttivoIl: null,
    mfaRecupero: [],
    mfaFalliti: 0,
    mfaBloccatoFino: null,
    privacyAccettataIl: adesso,
    privacyVersione: VERSIONE_PRIVACY,
    consensoImmaginiIl: adesso,
    ruoli: { set: f.roles.map((chiave) => ({ chiave })) },
  };
  const u = await prisma.user.upsert({
    where: { email: f.email },
    update: comune,
    create: {
      ...comune,
      email: f.email,
      nome: f.nome,
      cognome: f.cognome,
      callsign: f.callsign,
      telefono: f.telefono,
      // una password che nessuno sa: si entra solo dal pulsante
      passwordHash: await hashPassword(randomBytes(24).toString('base64url')),
      consensoImmagini: true,
      ruoli: { connect: f.roles.map((chiave) => ({ chiave })) },
    },
    select: { id: true },
  });
  // statuto e regolamenti: letti e accettati, nella versione di adesso
  const documenti = await prisma.documento.findMany({ select: { id: true, aggiornatoIl: true } });
  for (const d of documenti) {
    await prisma.accettazioneDocumento.upsert({
      where: { userId_documentoId: { userId: u.id, documentoId: d.id } },
      update: { versione: d.aggiornatoIl },
      create: { userId: u.id, documentoId: d.id, versione: d.aggiornatoIl },
    });
  }
  return u.id;
}
