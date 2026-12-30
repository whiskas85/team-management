import { inDemo } from './ambiente';
import nodemailer from 'nodemailer';
import { headers } from 'next/headers';
import { prisma } from './db';
import { decifra } from './segreti';
import type { TipoAutomatico } from './posta-domini';

/**
 * Le email che il gestionale manda da solo: partono da uno degli account
 * della squadra (SMTP), scelto per tipo.
 *
 * Un'email che non parte non deve mai far fallire quello che l'ha chiesta:
 * qui si restituisce l'esito, e chi chiama decide.
 */

export type DatiServer = {
  host: string;
  porta: number;
  sicuro: boolean;
  utente: string;
  password: string;
  mittente: string;
  nomeMittente: string | null;
};

const trasporto = (s: DatiServer) =>
  nodemailer.createTransport({
    host: s.host,
    port: s.porta,
    secure: s.sicuro,
    // sulla 587 si passa a TLS dopo il saluto: se il server non lo offre, meglio fermarsi
    requireTLS: !s.sicuro,
    auth: { user: s.utente, pass: s.password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });

/**
 * Da dove parte un tipo di email automatica: l'account scelto per quel tipo o,
 * se non c'è (o la sua password non va più), quello predefinito della squadra.
 * Nullo se non ce n'è nessuno.
 */
export async function serverPosta(tipo: TipoAutomatico = 'account'): Promise<DatiServer | null> {
  const righe = await prisma.mittenteAutomatico.findMany({
    where: { tipo: { in: [tipo, 'predefinita'] }, casella: { passwordCifrata: { not: null } } },
    include: {
      casella: { include: { dominio: true, mittente: { select: { email: true } } } },
    },
  });
  const scelto = righe.find((r) => r.tipo === tipo);
  const predefinito = righe.find((r) => r.tipo === 'predefinita');
  const c = (scelto && !scelto.casella.errore ? scelto : (predefinito ?? scelto))?.casella;
  if (!c?.passwordCifrata) return null;
  return {
    host: c.dominio.smtpHost,
    porta: c.dominio.smtpPorta,
    sicuro: c.dominio.smtpSicuro,
    utente: c.utente ?? c.email,
    password: decifra(c.passwordCifrata),
    mittente: c.mittente?.email ?? c.email,
    nomeMittente: c.nomeMittente || null,
  };
}

/** Un errore del server detto in modo che si capisca cosa fare. */
function spiega(e: unknown): string {
  const err = e as { code?: string; responseCode?: number; message?: string };
  if (err.code === 'EAUTH' || err.responseCode === 535) {
    return 'Utente o password non accettati dal server: controlla la casella (indirizzo intero) e la sua password.';
  }
  if (err.code === 'ETIMEDOUT' || err.code === 'ECONNECTION' || err.code === 'ESOCKET') {
    return `Il server non risponde (${err.code}): controlla indirizzo e porta, e se la porta va con SSL.`;
  }
  if (err.code === 'EDNS' || err.code === 'ENOTFOUND') {
    return 'Il nome del server non esiste: controlla di averlo scritto giusto.';
  }
  return (err.message ?? String(e)).slice(0, 300);
}

/** Manda un'email automatica. Esito: niente se è partita, il motivo se no. */
export async function inviaEmail(m: {
  /** Che email è: decide da quale account parte. */
  tipo: TipoAutomatico;
  a: string;
  /** Copia e copia nascosta: indirizzi separati da virgola. */
  cc?: string;
  ccn?: string;
  oggetto: string;
  testo: string;
  html?: string;
  allegati?: { nome: string; contenuto: Buffer; tipo?: string }[];
}): Promise<{ errore?: string }> {
  // nel portale demo le email fanno finta di partire: non c'è nessuno di vero
  // dall'altra parte, e un visitatore non deve poter scrivere a indirizzi veri
  if (inDemo) {
    console.log(`[demo] email non mandata: «${m.oggetto}»`);
    return {};
  }
  const s = await serverPosta(m.tipo);
  if (!s) return { errore: 'Nessun account email per le email automatiche.' };
  try {
    await trasporto(s).sendMail({
      from: s.nomeMittente ? { name: s.nomeMittente, address: s.mittente } : s.mittente,
      to: m.a,
      cc: m.cc || undefined,
      bcc: m.ccn || undefined,
      subject: m.oggetto,
      text: m.testo,
      html: m.html,
      attachments: m.allegati?.map((a) => ({
        filename: a.nome,
        content: a.contenuto,
        contentType: a.tipo,
      })),
    });
    return {};
  } catch (e) {
    return { errore: spiega(e) };
  }
}

/** Un testo messo dentro l'html di un'email senza rompere niente. */
export const esc = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * L'indirizzo pubblico del gestionale, per i link nelle email: dall'ambiente,
 * o da chi sta chiedendo. Vuoto se non si sa (un lavoro notturno, fuori da una
 * richiesta, senza INDIRIZZO_PUBBLICO).
 */
export async function indirizzoPubblico() {
  const env = process.env.INDIRIZZO_PUBBLICO?.replace(/\/+$/, '');
  if (env) return env;
  try {
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    if (!host) return '';
    return `${h.get('x-forwarded-proto') ?? 'https'}://${host}`;
  } catch {
    return '';
  }
}

/** Un pulsante per le email: i client di posta capiscono solo gli stili in linea. */
export const pulsanteEmail = (link: string, etichetta: string) =>
  `<p><a href="${link}" style="display:inline-block;padding:10px 18px;background:#39ff14;color:#000;text-decoration:none;border-radius:6px;font-weight:bold">${esc(etichetta)}</a></p>
<p style="font-size:12px;color:#666">Se il pulsante non si apre, copia questo indirizzo nel browser:<br>${link}</p>`;
