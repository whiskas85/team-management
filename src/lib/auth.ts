import { cookies, headers } from 'next/headers';
import { permessiInDemo } from './demo';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import type { StatoOperatore } from '@prisma/client';
import { puo, type ChiavePermesso } from './permessi';
import { SELEZIONE_RUOLI, permessiDi, type RuoloBreve } from './ruoli';
import { prisma } from './db';
import { identitaCorrente } from './identita';
import { VERSIONE } from './versione';

const COOKIE = 'zd_session';
const DURATA_BREVE = 60 * 60 * 12; // sessione di lavoro
const DURATA_LUNGA = 60 * 60 * 24 * 60; // "ricordami": due mesi

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) {
    throw new Error('SESSION_SECRET mancante o troppo corta (minimo 16 caratteri).');
  }
  return new TextEncoder().encode(s);
}

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export async function createSession(userId: string, ricordami = false) {
  const durata = ricordami ? DURATA_LUNGA : DURATA_BREVE;

  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${durata}s`)
    .sign(secret());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    // In LAN si accede via http://ip:3000 e un cookie Secure verrebbe scartato
    // dal browser: si attiva esplicitamente quando davanti c'è HTTPS.
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
    // senza "ricordami" il cookie muore alla chiusura del browser
    ...(ricordami ? { maxAge: durata } : {}),
  });
}

/*
 * L'accesso a metà: password giusta, manca il codice della verifica in due
 * passaggi. Un cookie a parte, firmato, che vale cinque minuti e non apre
 * niente: serve solo alla pagina del codice per sapere chi sta entrando, se
 * aveva chiesto «ricordami» e dove voleva andare.
 */
const COOKIE_MFA = 'zd_mfa';
const DURATA_MFA = 5 * 60;

export async function apriAttesaMfa(userId: string, ricordami: boolean, dopo: string | null) {
  const token = await new SignJWT({ sub: userId, scopo: 'mfa', ricordami, dopo })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${DURATA_MFA}s`)
    .sign(secret());
  const store = await cookies();
  store.set(COOKIE_MFA, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
    maxAge: DURATA_MFA,
  });
}

export async function leggiAttesaMfa(): Promise<{
  userId: string;
  ricordami: boolean;
  dopo: string | null;
} | null> {
  const token = (await cookies()).get(COOKIE_MFA)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.scopo !== 'mfa' || typeof payload.sub !== 'string') return null;
    return {
      userId: payload.sub,
      ricordami: payload.ricordami === true,
      dopo: typeof payload.dopo === 'string' ? payload.dopo : null,
    };
  } catch {
    return null;
  }
}

export async function chiudiAttesaMfa() {
  (await cookies()).delete(COOKIE_MFA);
}

export async function destroySession() {
  const store = await cookies();
  store.delete(COOKIE);
}

export type SessionUser = {
  id: string;
  email: string;
  nome: string;
  cognome: string;
  callsign: string | null;
  deveCambiarePassword: boolean;
  /** I suoi ruoli, con i permessi di ognuno. */
  ruoli: RuoloBreve[];
  /** Cosa può fare: l'unione dei permessi dei suoi ruoli (lib/permessi). */
  permessi: string[];
  stato: StatoOperatore;
  ultimaAttivita: Date | null;
  /** Quando ha visto il giro guidato: nullo, parte da solo. */
  giroVistoIl?: Date | null;
  /** Il tema scelto per sé, se non segue quello della squadra. */
  tema?: string | null;
  testoGrande?: boolean;
  testoGrandeMobile?: boolean;
  /** Notte o giorno scelto con la levetta, se diverso da quello della squadra. */
  modo?: string | null;
  /**
   * «Vedi come»: chi sta guardando l'app con gli occhi di questa persona. Le
   * pagine sono le sue, le azioni no: quelle le fa chi guarda (vedi
   * `getCurrentUser`).
   */
  vistoDa?: { id: string; nome: string };
};

const SELEZIONE_SESSIONE = {
  id: true,
  email: true,
  nome: true,
  cognome: true,
  callsign: true,
  deveCambiarePassword: true,
  ruoli: SELEZIONE_RUOLI,
  stato: true,
  ultimaAttivita: true,
  giroVistoIl: true,
  tema: true,
  testoGrande: true,
  testoGrandeMobile: true,
  modo: true,
} as const;

/** Una persona letta per la sessione, con i permessi calcolati. */
export async function utenteSessione(id: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({ where: { id }, select: SELEZIONE_SESSIONE });
  if (!user) return null;
  // nella demo certe azioni non le ha nessuno (posta, portali, altre squadre)
  return { ...user, permessi: permessiInDemo(permessiDi(user)) };
}

const COOKIE_VEDI_COME = 'zd_vedi_come';

/** Comincia a guardare l'app come un'altra persona (il controllo del permesso lo fa l'azione). */
export async function apriVediCome(userId: string) {
  (await cookies()).set(COOKIE_VEDI_COME, userId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
  });
}

/**
 * Si sta guardando come un altro? Vale anche dentro le azioni (dove
 * getCurrentUser restituisce chi preme): serve a non segnare «letto» o «visto»
 * quello che si è aperto solo per guardare.
 */
export async function staGuardando(): Promise<boolean> {
  return !!(await cookies()).get(COOKIE_VEDI_COME)?.value;
}

export async function chiudiVediCome() {
  (await cookies()).delete(COOKIE_VEDI_COME);
}

/**
 * Si sta solo guardando? Le pagine chiedono la persona guardata; le azioni (un
 * modulo, un pulsante, una chiamata che scrive) sono di chi guarda. Lo dice il
 * metodo della richiesta, che il middleware mette in un'intestazione: le
 * azioni del server sono POST, le pagine GET.
 */
async function soloLettura() {
  const h = await headers();
  return h.get('x-zd-metodo') === 'GET' && !h.get('next-action');
}

/** Chi guarda, se si sta guardando come un altro e non per un'azione. */
export async function vediComeAttivo(): Promise<boolean> {
  return !!(await getCurrentUser())?.vistoDa;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  // Un assistente collegato via MCP lavora per conto di una persona: la chiave
  // è già stata verificata, qui si legge chi è. Da questa riga in poi il resto
  // dell'applicazione non sa nemmeno che la richiesta non arriva da un browser,
  // ed è voluto: i permessi restano quelli, uno solo per tutti i modi di entrare.
  const perConto = identitaCorrente();
  if (perConto) return perConto;

  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const id = payload.sub;
    if (typeof id !== 'string') return null;
    const user = await utenteSessione(id);
    if (!user || user.stato === 'DISABILITATO') return null;

    // «Vedi come»: chi ha il permesso guarda le pagine come le vede un altro.
    // Solo in lettura: per ogni azione torna sé stesso.
    const comeChi = store.get(COOKIE_VEDI_COME)?.value;
    if (comeChi && comeChi !== user.id && puo(user, 'sistema.vedi_come') && (await soloLettura())) {
      const visto = await utenteSessione(comeChi);
      if (visto) {
        return {
          ...visto,
          vistoDa: { id: user.id, nome: user.callsign || `${user.nome} ${user.cognome}` },
        };
      }
    }
    return user;
  } catch {
    return null;
  }
}

/** Richiede una sessione valida, altrimenti manda al login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

/**
 * Richiede un permesso del catalogo (lib/permessi). Si passa la chiave
 * (`'pagamenti.gestisci'`) o, per i casi composti, una funzione.
 */
export async function requirePermesso(
  test: ChiavePermesso | ((u: SessionUser) => boolean),
): Promise<SessionUser> {
  const user = await requireUser();
  const ok = typeof test === 'string' ? puo(user, test) : test(user);
  if (!ok) redirect('/dashboard?errore=permessi');
  return user;
}

/**
 * Segna che questa persona sta usando il gestionale, adesso — e con quale
 * versione.
 *
 * Si scrive **al massimo una volta ogni cinque minuti**, non a ogni pagina: la
 * data serve a sapere se qualcuno è passato oggi o tre settimane fa, e per
 * quella domanda cinque minuti di approssimazione non cambiano niente — mentre
 * una scrittura per ogni schermata aperta sì.
 *
 * Insieme alla data si scrive la versione servita in quel momento: è quella
 * che questa persona ha davvero visto, e il giorno che qualcosa non le
 * funziona dice subito se sta guardando il gestionale di tre settimane fa.
 *
 * Se il database non risponde non succede niente: è un dato di comodo, e non
 * deve poter impedire a nessuno di aprire una pagina.
 */
const PASSO_ATTIVITA = 5 * 60 * 1000;

export async function segnaAttivita(user: {
  id: string;
  ultimaAttivita?: Date | null;
}): Promise<void> {
  const ultima = user.ultimaAttivita;
  if (ultima && Date.now() - ultima.getTime() < PASSO_ATTIVITA) return;
  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { ultimaAttivita: new Date(), versioneApp: VERSIONE },
    });
  } catch {
    /* vedi sopra */
  }
}
