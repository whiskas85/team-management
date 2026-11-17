import { RUOLI_PER_PERMESSI } from '@/lib/ruoli';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { SignJWT, exportJWK, generateKeyPair, importPKCS8, type JWK } from 'jose';
import { prisma } from './db';
import { cifra, decifra, firma } from './segreti';
import { perWhatsapp } from './telefono';
import { marchio } from './mia-squadra';
import { emailVerificata } from './verifica-email';
import { vedeAttivitaSquadra } from './domain';
import type { StatoOperatore } from '@prisma/client';

/**
 * Il gestionale come fornitore di identità, con OpenID Connect.
 *
 * Un'app esterna (un gioco, un sito di tornei) mette il pulsante «Accedi con
 * <gestionale>»: la persona entra qui con il suo account, la prima volta dice
 * «va bene» ai dati che l'app chiede, e torna all'app riconosciuta. L'app non
 * vede mai la password, e non deve gestire né password né recuperi.
 *
 * Solo la parte moderna e sicura del protocollo:
 * - **codice di autorizzazione con PKCE obbligatorio** (S256), per tutte le app;
 * - codici monouso che valgono 5 minuti, token di accesso di un'ora, nessun
 *   refresh token (l'app tiene la sua sessione, e quando scade ripassa di qui:
 *   se la persona è già dentro, è un attimo);
 * - indirizzi di ritorno registrati e confrontati **esatti**;
 * - id_token firmati RS256 con una chiave del gestionale, pubblicata in JWKS;
 * - segreti, codici e token salvati solo come impronta.
 *
 * Ogni gestionale è il fornitore dei suoi: è generico, non sa niente di una
 * squadra in particolare. Un'app usata da più squadre ne accetta più d'uno.
 */

export const AMBITI = {
  openid: 'chi sei (un identificativo)',
  profile: 'nome, cognome, callsign e foto profilo',
  email: 'la tua email',
  phone: 'il tuo numero di telefono',
  squadra: 'la squadra, il tuo stato e i tuoi ruoli',
  mcp: 'lavorare nel gestionale a nome tuo, con i tuoi permessi',
} as const;
export type Ambito = keyof typeof AMBITI;

/**
 * Chi può entrare nelle app collegate: chi è della squadra (anche in attesa di
 * riconferma a inizio stagione). Non un account appena registrato, in attesa,
 * rifiutato o disabilitato: «Accedi con …» identifica la squadra, non crea
 * account.
 */
export const puoUsareAppCollegate = (stato: StatoOperatore) => vedeAttivitaSquadra(stato);

export const impronta = (t: string) => createHash('sha256').update(t).digest('hex');
const casuale = (n = 32) => randomBytes(n).toString('base64url');

/** L'indirizzo del gestionale come emittente: lo stesso che leggono le app. */
export function emittente() {
  const base = process.env.INDIRIZZO_PUBBLICO?.replace(/\/+$/, '');
  if (!base)
    throw new Error('INDIRIZZO_PUBBLICO non impostato: serve per fare da fornitore di identità.');
  return base;
}

// ------------------------------------------------------------------ chiavi

/** La chiave di firma attiva: la si crea la prima volta che serve. */
async function chiave() {
  const c = await prisma.chiaveFirma.findFirst({
    where: { attiva: true },
    orderBy: { creataIl: 'desc' },
  });
  if (c) return { kid: c.kid, privata: await importPKCS8(decifra(c.privataCifrata), 'RS256') };
  const { publicKey, privateKey } = await generateKeyPair('RS256', {
    modulusLength: 2048,
    extractable: true,
  });
  const kid = casuale(12);
  const jwk = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' };
  const pem = (privateKey as unknown as { export: (o: object) => string }).export({
    type: 'pkcs8',
    format: 'pem',
  });
  await prisma.chiaveFirma.create({
    data: { kid, jwkPubblica: jwk as object, privataCifrata: cifra(pem) },
  });
  return { kid, privata: privateKey };
}

/** Le chiavi pubbliche, per /oauth/jwks. */
export async function jwks(): Promise<{ keys: JWK[] }> {
  await chiave(); // la prima volta, la crea
  const tutte = await prisma.chiaveFirma.findMany({ orderBy: { creataIl: 'desc' }, take: 3 });
  return { keys: tutte.map((c) => c.jwkPubblica as unknown as JWK) };
}

// ------------------------------------------------------------------ app

export async function nuovoSegreto() {
  const segreto = casuale(32);
  return { segreto, hash: impronta(segreto) };
}
export const nuovoClientId = () => `app_${casuale(12)}`;

/** Un indirizzo di ritorno accettabile: https, o http solo in locale. */
export function redirectValido(u: string) {
  try {
    const x = new URL(u);
    if (x.hash) return false;
    if (x.protocol === 'https:') return true;
    return x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);
  } catch {
    return false;
  }
}

export async function appDa(clientId: string | null | undefined) {
  if (!clientId) return null;
  const app = await prisma.appCollegata.findUnique({ where: { clientId } });
  return app?.attiva ? app : null;
}

/** Il segreto dell'app è giusto? (Le app senza segreto non ne mandano.) */
export function segretoGiusto(hash: string | null, segreto: string | null) {
  if (!hash) return !segreto;
  if (!segreto) return false;
  const a = Buffer.from(hash);
  const b = Buffer.from(impronta(segreto));
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Gli ambiti chiesti, ripuliti: solo quelli che conosciamo.
 *
 * Un assistente ha un ambito solo, `mcp`, anche se non lo chiede (Claude
 * spesso non manda scope): non ha bisogno di sapere chi sei in un token, lo
 * sa il gestionale. Le app «Accedi con …» invece `mcp` non lo ricevono mai:
 * identificare una persona non è lavorare al suo posto.
 */
export function ambitiDa(scope: string | null | undefined, assistente = false): Ambito[] {
  if (assistente) return ['mcp'];
  const chiesti = new Set((scope ?? '').split(/\s+/).filter(Boolean));
  return (Object.keys(AMBITI) as Ambito[]).filter((a) => a !== 'mcp' && chiesti.has(a));
}

// ------------------------------------------------------------------ codici e token

export async function creaCodice(d: {
  appId: string;
  userId: string;
  redirectUri: string;
  scope: string;
  nonce: string | null;
  codeChallenge: string;
}) {
  const codice = casuale(32);
  await prisma.codiceOidc.create({
    data: { ...d, hash: impronta(codice), scadeIl: new Date(Date.now() + 5 * 60_000) },
  });
  // i codici vecchi non servono a nessuno
  await prisma.codiceOidc
    .deleteMany({ where: { scadeIl: { lt: new Date(Date.now() - 3600_000) } } })
    .catch(() => null);
  return codice;
}

/** PKCE S256: l'impronta del verificatore dev'essere quella mandata all'inizio. */
export function pkceGiusto(verificatore: string | null, sfida: string) {
  if (!verificatore || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verificatore)) return false;
  const calcolata = createHash('sha256').update(verificatore).digest('base64url');
  const a = Buffer.from(calcolata);
  const b = Buffer.from(sfida);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** I dati di una persona, secondo gli ambiti concessi. */
export async function datiPersona(userId: string, ambiti: string[]) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      email: true,
      emailVerificata: true,
      telefono: true,
      fotoPath: true,
      stato: true,
      ruoli: { select: { chiave: true, nome: true } },
      updatedAt: true,
    },
  });
  if (!u) return null;
  const dati: Record<string, unknown> = { sub: u.id };
  if (ambiti.includes('profile')) {
    Object.assign(dati, {
      name: `${u.nome} ${u.cognome}`.trim(),
      given_name: u.nome,
      family_name: u.cognome,
      preferred_username: u.callsign || `${u.nome} ${u.cognome}`.trim(),
      nickname: u.callsign ?? undefined,
      updated_at: Math.floor(u.updatedAt.getTime() / 1000),
      // senza foto il claim non c'è: l'app tiene la sua
      picture: u.fotoPath ? indirizzoAvatar(u.id, u.fotoPath) : undefined,
    });
  }
  if (ambiti.includes('phone')) {
    // E.164; un numero che non si riesce a leggere non si manda
    const cifre = perWhatsapp(u.telefono);
    if (cifre) {
      // il gestionale non verifica i numeri: lo si dice
      Object.assign(dati, { phone_number: `+${cifre}`, phone_number_verified: false });
    }
  }
  if (ambiti.includes('email')) {
    Object.assign(dati, { email: u.email, email_verified: emailVerificata(u) });
  }
  if (ambiti.includes('squadra')) {
    const m = await marchio();
    Object.assign(dati, {
      squadra: { nome: m.nome, gestionale: m.nomeGestionale, indirizzo: emittente() },
      stato: u.stato,
      // i ruoli di fabbrica con la loro chiave (ADMIN, TL…), gli altri col nome
      ruoli: u.ruoli.map((r) => r.chiave ?? r.nome),
    });
  }
  return dati;
}

/** Quanto vale un rinnovo: un mese di fila senza usarlo, e si ricollega. */
const DURATA_RINNOVO = 30 * 24 * 3600_000;

/**
 * I token per un codice valido: id_token firmato e access token per userinfo.
 *
 * Agli assistenti (ambito `mcp`) anche un token di rinnovo: lavorano per
 * giorni, e farli ripassare dall'accesso ogni ora vorrebbe dire ricollegarli
 * ogni ora. Il rinnovo vale un mese, si usa una volta sola, e si spegne
 * togliendo il permesso.
 */
export async function emettiToken(c: {
  appId: string;
  clientId: string;
  userId: string;
  scope: string;
  nonce: string | null;
}) {
  const ambiti = c.scope.split(' ');
  const accesso = casuale(32);
  const durata = 3600;
  await prisma.tokenOidc.create({
    data: {
      hash: impronta(accesso),
      appId: c.appId,
      userId: c.userId,
      scope: c.scope,
      scadeIl: new Date(Date.now() + durata * 1000),
    },
  });
  await prisma.tokenOidc.deleteMany({ where: { scadeIl: { lt: new Date() } } }).catch(() => null);

  let rinnovo: string | undefined;
  if (ambiti.includes('mcp')) {
    rinnovo = casuale(32);
    await prisma.tokenRinnovo.create({
      data: {
        hash: impronta(rinnovo),
        appId: c.appId,
        userId: c.userId,
        scope: c.scope,
        scadeIl: new Date(Date.now() + DURATA_RINNOVO),
      },
    });
    await prisma.tokenRinnovo
      .deleteMany({
        where: {
          OR: [
            { scadeIl: { lt: new Date() } },
            { usatoIl: { lt: new Date(Date.now() - 86400_000) } },
          ],
        },
      })
      .catch(() => null);
  }
  const base = {
    access_token: accesso,
    token_type: 'Bearer',
    expires_in: durata,
    scope: c.scope,
    ...(rinnovo ? { refresh_token: rinnovo } : {}),
  };
  // l'id_token è per chi ha chiesto di sapere chi sei: un assistente no
  if (!ambiti.includes('openid')) return base;

  const dati = (await datiPersona(c.userId, ambiti)) ?? { sub: c.userId };
  const { kid, privata } = await chiave();
  const ora = Math.floor(Date.now() / 1000);
  const idToken = await new SignJWT({ ...dati, ...(c.nonce ? { nonce: c.nonce } : {}) })
    .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
    .setIssuer(emittente())
    .setAudience(c.clientId)
    .setSubject(c.userId)
    .setIssuedAt(ora)
    .setExpirationTime(ora + durata)
    .sign(privata);

  return { ...base, id_token: idToken };
}

/**
 * Il rinnovo: un token di rinnovo valido in cambio di token nuovi. Il vecchio
 * si brucia; se qualcuno prova a riusarne uno già bruciato, è il segno che è
 * stato copiato, e si spegne tutto quello che quell'assistente ha per quella
 * persona (rinnovi e token di accesso): si ricollega da capo.
 */
export async function rinnova(appId: string, clientId: string, grezzo: string | null) {
  if (!grezzo) return null;
  const t = await prisma.tokenRinnovo.findUnique({ where: { hash: impronta(grezzo) } });
  if (!t || t.appId !== appId) return null;
  if (t.usatoIl) {
    await prisma.tokenRinnovo.deleteMany({ where: { userId: t.userId, appId } });
    await prisma.tokenOidc.deleteMany({ where: { userId: t.userId, appId } });
    return null;
  }
  if (t.scadeIl < new Date()) return null;
  const bruciato = await prisma.tokenRinnovo.updateMany({
    where: { id: t.id, usatoIl: null },
    data: { usatoIl: new Date() },
  });
  if (bruciato.count === 0) return null;
  const persona = await prisma.user.findUnique({
    where: { id: t.userId },
    select: { stato: true },
  });
  if (!persona || !puoUsareAppCollegate(persona.stato)) return null;
  const consenso = await prisma.consensoApp.findUnique({
    where: { userId_appId: { userId: t.userId, appId } },
  });
  if (!consenso) return null;
  await prisma.consensoApp
    .update({ where: { id: consenso.id }, data: { usatoIl: new Date() } })
    .catch(() => null);
  return emettiToken({ appId, clientId, userId: t.userId, scope: t.scope, nonce: null });
}

/** Il token di accesso dato all'app, se vale ancora. */
export async function tokenValido(accesso: string | null) {
  if (!accesso) return null;
  const t = await prisma.tokenOidc.findUnique({
    where: { hash: impronta(accesso) },
    include: { app: { select: { attiva: true, assistente: true, nome: true } } },
  });
  if (!t || t.scadeIl < new Date() || !t.app.attiva) return null;
  // uscito dalla squadra (o mai entrato): i token già dati smettono di valere
  const persona = await prisma.user.findUnique({
    where: { id: t.userId },
    select: { stato: true },
  });
  if (!persona || !puoUsareAppCollegate(persona.stato)) return null;
  // il consenso tolto dal profilo spegne anche i token già dati
  const consenso = await prisma.consensoApp.findUnique({
    where: { userId_appId: { userId: t.userId, appId: t.appId } },
  });
  return consenso ? t : null;
}

/** La configurazione pubblica, per /.well-known/openid-configuration. */
export function configurazione() {
  const e = emittente();
  return {
    issuer: e,
    authorization_endpoint: `${e}/oauth/authorize`,
    token_endpoint: `${e}/oauth/token`,
    userinfo_endpoint: `${e}/oauth/userinfo`,
    jwks_uri: `${e}/oauth/jwks`,
    registration_endpoint: `${e}/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    subject_types_supported: ['public'],
    id_token_signing_alg_values_supported: ['RS256'],
    scopes_supported: Object.keys(AMBITI),
    token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post', 'none'],
    code_challenge_methods_supported: ['S256'],
    claims_supported: [
      'sub',
      'name',
      'given_name',
      'family_name',
      'preferred_username',
      'nickname',
      'email',
      'email_verified',
      'phone_number',
      'phone_number_verified',
      'picture',
      'squadra',
      'stato',
      'ruoli',
    ],
  };
}

/** Dove sta la porta degli assistenti, e chi rilascia i permessi per entrarci. */
export function risorsaMcp() {
  const e = emittente();
  return {
    resource: `${e}/api/mcp`,
    authorization_servers: [e],
    scopes_supported: ['mcp'],
    bearer_methods_supported: ['header'],
    resource_name: 'Gestionale della squadra',
  };
}

// ------------------------------------------------------------------ assistenti

/**
 * Gli indirizzi a cui un assistente può farsi rimandare, registrandosi da sé.
 *
 * Registrarsi è aperto a chiunque — lo vuole il protocollo, e Claude lo fa
 * senza chiedere — quindi è qui che si stringe: solo il ritorno di Claude sul
 * web, e i ritorni sul computer di chi si collega (Claude Code, Claude
 * Desktop), dove il codice non può finire a un estraneo. Un'app registrata
 * così fa solo l'assistente, e per entrare serve comunque che una persona
 * della squadra faccia l'accesso e dica di sì.
 */
const RITORNI_ASSISTENTI = new Set([
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
]);
export function ritornoAssistente(u: string) {
  if (RITORNI_ASSISTENTI.has(u)) return true;
  try {
    const x = new URL(u);
    return (
      x.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname) && !x.hash
    );
  } catch {
    return false;
  }
}

/** Le intestazioni per le chiamate dalle app che girano nel browser. */
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Cache-Control': 'no-store',
};

// ------------------------------------------------------------------ avatar

/**
 * La firma dell'indirizzo pubblico della foto: dentro c'è anche il file, così
 * a foto nuova corrisponde un indirizzo nuovo (e la vecchia non si apre più).
 */
export const firmaAvatar = (userId: string, fotoPath: string) =>
  firma(`avatar:${userId}:${fotoPath}`);

/**
 * La foto profilo per le app collegate (claim `picture`).
 *
 * Le foto del gestionale le vede solo chi è entrato; un'app esterna invece la
 * carica dal telefono, senza sessione. Le si dà un indirizzo pubblico ma non
 * indovinabile: l'identificativo più una firma che solo il gestionale sa fare.
 * Lo conosce solo chi ha ricevuto i dati della persona, col suo consenso.
 */
export const indirizzoAvatar = (userId: string, fotoPath: string) =>
  `${emittente()}/oauth/avatar/${userId}/${firmaAvatar(userId, fotoPath)}.jpg`;
