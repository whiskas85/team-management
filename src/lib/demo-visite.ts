import { createHash } from 'crypto';
import { cookies, headers } from 'next/headers';
import { inDemo } from './ambiente';

/**
 * Le visite al portale demo, dal lato della demo.
 *
 * La demo ogni notte si svuota: quello che succede lì dentro non resta. Allora
 * è lei che lo racconta, subito, al gestionale vero (DEMO_AVVISA, con la chiave
 * DEMO_CHIAVE che il deploy copia dalla produzione): «qualcuno ha aperto il
 * link», «è entrato come Admin». Là si registra (api/demo/visita) e, alla
 * prima visita di qualcuno, arriva una notifica a chi le segue.
 *
 * L'indirizzo non parte mai. Il visitatore è un'impronta di indirizzo e
 * browser mescolati con la chiave e con la data, che quindi il giorno dopo
 * cambia: serve solo a contare le persone di oggi invece delle pagine aperte.
 *
 * Chi entra si presenta prima (il modulo «Presentati» della pagina di
 * accesso): nome, cognome, telefono, email e, se vuole, la sua squadra. Restano
 * in un cookie del suo browser e partono con ogni visita: è il motivo per cui
 * la demo esiste, poterlo richiamare.
 *
 * Non aspetta e non si lamenta: se il gestionale vero non risponde, la demo
 * va avanti lo stesso.
 */

/** Chi si è presentato, nel suo browser. */
export type OspiteDemo = {
  nome: string;
  cognome: string;
  telefono: string;
  email: string;
  squadra: string | null;
  /** Ha spuntato «potete ricontattarmi». */
  contattabile: boolean;
};

export const COOKIE_OSPITE = 'zd_demo_ospite';

export async function leggiOspite(): Promise<OspiteDemo | null> {
  const v = (await cookies()).get(COOKIE_OSPITE)?.value;
  if (!v) return null;
  try {
    const o = JSON.parse(Buffer.from(v, 'base64url').toString('utf8')) as Partial<OspiteDemo>;
    if (!o.nome || !o.cognome || !o.telefono || !o.email) return null;
    return {
      nome: String(o.nome).slice(0, 60),
      cognome: String(o.cognome).slice(0, 60),
      telefono: String(o.telefono).slice(0, 30),
      email: String(o.email).slice(0, 120),
      squadra: o.squadra ? String(o.squadra).slice(0, 80) : null,
      // fino al 3.75.0 la spunta era obbligatoria: chi non ce l'ha l'aveva data
      contattabile: o.contattabile !== false,
    };
  } catch {
    return null;
  }
}

export async function scriviOspite(o: OspiteDemo | null): Promise<void> {
  const store = await cookies();
  if (!o) {
    store.delete(COOKIE_OSPITE);
    return;
  }
  store.set(COOKIE_OSPITE, Buffer.from(JSON.stringify(o), 'utf8').toString('base64url'), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
    maxAge: 180 * 86400,
  });
}

// le anteprime dei link (WhatsApp, Telegram, i social) e i motori di ricerca
// aprono la pagina senza che ci sia nessuno: non sono visite
const NON_PERSONE =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|slack|twitter|linkedin|embedly|curl|wget|python|node-fetch|headless|lighthouse/i;

function dispositivo(ua: string): string {
  const tipo = /ipad|tablet/i.test(ua)
    ? 'tablet'
    : /mobi|iphone|android/i.test(ua)
      ? 'telefono'
      : 'computer';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /samsungbrowser/i.test(ua)
      ? 'Samsung Internet'
      : /firefox|fxios/i.test(ua)
        ? 'Firefox'
        : /chrome|crios/i.test(ua)
          ? 'Chrome'
          : /safari/i.test(ua)
            ? 'Safari'
            : null;
  const sistema = /iphone|ipad|ios/i.test(ua)
    ? 'iOS'
    : /android/i.test(ua)
      ? 'Android'
      : /windows/i.test(ua)
        ? 'Windows'
        : /mac os/i.test(ua)
          ? 'Mac'
          : /linux/i.test(ua)
            ? 'Linux'
            : null;
  return [tipo, [browser, sistema].filter(Boolean).join(' su ')].filter(Boolean).join(' · ');
}

export async function segnalaVisita(
  cosa: 'APERTO' | 'PRESENTATO' | 'ENTRATO',
  figura?: string,
  presentato?: OspiteDemo,
): Promise<void> {
  const dove = process.env.DEMO_AVVISA;
  const chiave = process.env.DEMO_CHIAVE;
  if (!inDemo || !dove || !chiave) return;
  try {
    const h = await headers();
    const ua = h.get('user-agent') ?? '';
    if (!ua || NON_PERSONE.test(ua)) return;
    const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
    const giorno = new Date().toISOString().slice(0, 10);
    const visitatore = createHash('sha256')
      .update(`${chiave}|${giorno}|${ip}|${ua}`)
      .digest('hex')
      .slice(0, 16);
    // da dove arrivava, se da fuori: il sito, non l'indirizzo intero
    let provenienza: string | null = null;
    const ref = h.get('referer');
    if (ref) {
      try {
        const host = new URL(ref).host;
        if (host && host !== h.get('host')) provenienza = host.slice(0, 100);
      } catch {}
    }
    const chi = presentato ?? (await leggiOspite());
    const corpo = JSON.stringify({
      ...(chi ?? {}),
      cosa,
      figura: figura?.slice(0, 40) ?? null,
      visitatore,
      dispositivo: dispositivo(ua),
      provenienza,
    });
    const invio = fetch(new URL('/api/demo/visita', dove), {
      method: 'POST',
      headers: { authorization: `Bearer ${chiave}`, 'content-type': 'application/json' },
      body: corpo,
      signal: AbortSignal.timeout(4000),
      cache: 'no-store',
    })
      .then((r) => {
        if (!r.ok) console.error(`[demo] visita ${cosa} non registrata: ${r.status}`);
      })
      .catch((e) => console.error(`[demo] visita ${cosa} non partita:`, e?.message ?? e));
    // l'apertura parte mentre la pagina si disegna, e non la si fa aspettare.
    // Presentarsi ed entrare finiscono con un salto a un'altra pagina: lì si
    // aspetta la risposta (al più 4 secondi), perché una richiesta lasciata a
    // metà mentre la demo cambia pagina si poteva perdere
    if (cosa !== 'APERTO') await invio;
  } catch {
    // una visita persa non è un guasto
  }
}
