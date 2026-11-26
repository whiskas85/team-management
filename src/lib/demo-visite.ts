import { createHash } from 'crypto';
import { headers } from 'next/headers';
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
 * Non si manda niente che dica chi è: né indirizzo né nome. Il visitatore è
 * un'impronta di indirizzo e browser mescolati con la chiave e con la data,
 * che quindi il giorno dopo cambia: serve solo a contare le persone di oggi
 * invece delle pagine aperte.
 *
 * Non aspetta e non si lamenta: se il gestionale vero non risponde, la demo
 * va avanti lo stesso.
 */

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

export async function segnalaVisita(cosa: 'APERTO' | 'ENTRATO', figura?: string): Promise<void> {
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
    const corpo = JSON.stringify({
      cosa,
      figura: figura?.slice(0, 40) ?? null,
      visitatore,
      dispositivo: dispositivo(ua),
      provenienza,
    });
    // senza await: chi entra non aspetta il gestionale vero
    void fetch(new URL('/api/demo/visita', dove), {
      method: 'POST',
      headers: { authorization: `Bearer ${chiave}`, 'content-type': 'application/json' },
      body: corpo,
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  } catch {
    // una visita persa non è un guasto
  }
}
