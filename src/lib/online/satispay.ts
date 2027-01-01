import { createHash, createSign, generateKeyPairSync } from 'node:crypto';
import {
  chiama,
  ErroreServizio,
  indirizzoServizio,
  paginaDi,
  type Chiavi,
  type Richiesta,
  type Situazione,
} from './tipi';

/**
 * Satispay Business, con l'API G Business.
 *
 * Il token di attivazione si usa una volta sola: serve a consegnare la nostra
 * chiave pubblica e a ricevere il KeyId. Da lì ogni chiamata è firmata con la
 * chiave privata, che non lascia il gestionale. Firma e percorsi sono quelli
 * del loro SDK (satispay/gbusiness-api-php-sdk).
 *
 * Qui i soldi si muovono **quando chi paga accetta**, non quando lo diciamo
 * noi: un pagamento accettato va sempre registrato.
 */
const base = (prova: boolean) =>
  indirizzoServizio(
    prova ? 'https://staging.authservices.satispay.com' : 'https://authservices.satispay.com',
  );

async function firmata(c: Chiavi, method: string, percorso: string, dati?: unknown) {
  const url = base(c.prova);
  const corpo = dati === undefined ? '' : JSON.stringify(dati);
  const digest = `SHA-256=${createHash('sha256').update(corpo).digest('base64')}`;
  const date = new Date().toUTCString().replace('GMT', '+0000');
  const righe = [
    `(request-target): ${method.toLowerCase()} ${percorso}`,
    `host: ${new URL(url).host}`,
    ...(corpo
      ? ['content-type: application/json', `content-length: ${Buffer.byteLength(corpo)}`]
      : []),
    `digest: ${digest}`,
    `date: ${date}`,
  ];
  const nomi = corpo
    ? '(request-target) host content-type content-length digest date'
    : '(request-target) host digest date';
  const firma = createSign('RSA-SHA256').update(righe.join('\n')).sign(c.segreto, 'base64');

  const r = await chiama('Satispay', url + percorso, {
    method,
    body: corpo || undefined,
    headers: {
      Accept: 'application/json',
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      Date: date,
      Digest: digest,
      Authorization: `Signature keyId="${c.chiaveId}", algorithm="rsa-sha256", headers="${nomi}", signature="${firma}"`,
    },
  });
  const risposta = ((await r.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (r.status === 401 || r.status === 403) {
    throw new ErroreServizio(
      'Satispay non riconosce più il collegamento: va rifatto con un nuovo token di attivazione.',
      'CHIAVI',
      r.status,
    );
  }
  return { http: r.status, risposta };
}

/** Scambia il token di attivazione con le chiavi con cui firmare. */
export async function attivaSatispay(prova: boolean, token: string): Promise<Chiavi> {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const r = await chiama('Satispay', `${base(prova)}/g_business/v1/authentication_keys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ public_key: publicKey, token }),
  });
  const corpo = (await r.json().catch(() => null)) as { key_id?: string } | null;
  if (!r.ok || !corpo?.key_id) {
    if (r.status >= 500) throw new ErroreServizio('Satispay non risponde. Riprova fra poco.');
    throw new ErroreServizio(
      'Satispay non accetta il token di attivazione: vale una volta sola, generane uno nuovo.',
      'CHIAVI',
      r.status,
    );
  }
  return { prova, chiaveId: corpo.key_id, segreto: privateKey };
}

export async function iniziaSatispay(c: Chiavi, q: Richiesta) {
  const { http, risposta } = await firmata(c, 'POST', '/g_business/v1/payments', {
    flow: 'MATCH_CODE',
    amount_unit: Math.round(q.importo * 100),
    currency: 'EUR',
    external_code: q.descrizione.slice(0, 50),
    callback_url: q.avviso,
    redirect_url: q.ritorno,
    metadata: { pagamento: q.id },
  });
  if (http >= 300 || typeof risposta.id !== 'string') {
    throw new ErroreServizio(
      'Satispay non ha accettato il pagamento. Riprova fra poco.',
      undefined,
      http,
    );
  }
  return {
    esternoId: risposta.id,
    indirizzo: paginaDi('Satispay', risposta.redirect_url, 'satispay.com'),
  };
}

function leggi(r: Record<string, unknown>): Situazione {
  const stato = String(r.status ?? '');
  if (stato === 'ACCEPTED') {
    const importo = Number(r.amount_unit) / 100;
    if (r.currency !== 'EUR' || !(importo > 0)) {
      throw new ErroreServizio('Satispay ha risposto con un importo che non si capisce.');
    }
    // la tariffa Satispay non la dice: vale quella scritta sul metodo
    return { stato: 'PAGATO', importo, tariffa: null, riferimento: String(r.id) };
  }
  if (stato === 'CANCELED' || stato === 'CANCELLED') {
    return { stato: 'ANNULLATO', motivo: 'Annullato o scaduto su Satispay.' };
  }
  return { stato: 'APERTO' };
}

export async function guardaSatispay(c: Chiavi, p: { esternoId: string }): Promise<Situazione> {
  const { http, risposta } = await firmata(
    c,
    'GET',
    `/g_business/v1/payments/${encodeURIComponent(p.esternoId)}`,
  );
  if (http === 404) return { stato: 'ANNULLATO', motivo: 'Satispay non trova il pagamento.' };
  if (http >= 300)
    throw new ErroreServizio('Satispay non ha risposto come doveva.', undefined, http);
  return leggi(risposta);
}

/** Ritira una richiesta non ancora pagata; se intanto è stata pagata, lo dice. */
export async function ritiraSatispay(c: Chiavi, p: { esternoId: string }): Promise<Situazione> {
  const { http, risposta } = await firmata(
    c,
    'PUT',
    `/g_business/v1/payments/${encodeURIComponent(p.esternoId)}`,
    { action: 'CANCEL' },
  );
  return http < 300 ? leggi(risposta) : guardaSatispay(c, p);
}
