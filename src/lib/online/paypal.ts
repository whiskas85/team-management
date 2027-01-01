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
 * PayPal Business, con l'API Orders v2.
 *
 * Si crea un ordine, chi paga lo approva da loro, e **i soldi si muovono solo
 * quando lo incassiamo noi** (capture). Chi chiude la finestra a metà non ha
 * pagato niente.
 */
const base = (prova: boolean) =>
  indirizzoServizio(prova ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com');

async function gettone(c: Chiavi): Promise<string> {
  const r = await chiama('PayPal', `${base(c.prova)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${c.chiaveId}:${c.segreto}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const corpo = (await r.json().catch(() => null)) as { access_token?: string } | null;
  if (r.status === 401) {
    throw new ErroreServizio(
      c.prova
        ? 'PayPal non riconosce Client ID e Secret. Hai scelto l’ambiente di prova: servono le chiavi «Sandbox».'
        : 'PayPal non riconosce Client ID e Secret. Servono le chiavi «Live», non quelle «Sandbox».',
      'CHIAVI',
      401,
    );
  }
  if (!r.ok || !corpo?.access_token) {
    throw new ErroreServizio(
      'PayPal non ha risposto come doveva. Riprova fra poco.',
      undefined,
      r.status,
    );
  }
  return corpo.access_token;
}

/** Le chiavi funzionano? Se no, lo dice con un errore. */
export const verificaPaypal = async (c: Chiavi) => void (await gettone(c));

type Cattura = {
  id: string;
  status: string;
  amount?: { value?: string; currency_code?: string };
  seller_receivable_breakdown?: { paypal_fee?: { value?: string } };
};
type Ordine = {
  id?: string;
  status?: string;
  links?: { rel: string; href: string }[];
  purchase_units?: { payments?: { captures?: Cattura[] } }[];
  details?: { issue?: string }[];
};

async function ordini(
  c: Chiavi,
  percorso: string,
  init: { method: string; body?: string; richiesta?: string },
): Promise<{ http: number; corpo: Ordine }> {
  const r = await chiama('PayPal', `${base(c.prova)}/v2/checkout/orders${percorso}`, {
    method: init.method,
    body: init.body,
    headers: {
      Authorization: `Bearer ${await gettone(c)}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      // la stessa richiesta mandata due volte vale una volta sola
      ...(init.richiesta ? { 'PayPal-Request-Id': init.richiesta } : {}),
    },
  });
  return { http: r.status, corpo: ((await r.json().catch(() => null)) ?? {}) as Ordine };
}

export async function iniziaPaypal(c: Chiavi, q: Richiesta) {
  const { http, corpo } = await ordini(c, '', {
    method: 'POST',
    richiesta: q.id,
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          custom_id: q.id,
          description: q.descrizione.slice(0, 127),
          amount: { currency_code: 'EUR', value: q.importo.toFixed(2) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: q.squadra.slice(0, 127),
            locale: 'it-IT',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            // niente pagamenti che arrivano fra giorni: o adesso, o no
            payment_method_preference: 'IMMEDIATE_PAYMENT_REQUIRED',
            return_url: q.ritorno,
            cancel_url: q.annulla,
          },
        },
      },
    }),
  });
  if (http >= 300 || !corpo.id) {
    throw new ErroreServizio(
      'PayPal non ha accettato il pagamento. Riprova fra poco.',
      corpo.details?.[0]?.issue,
      http,
    );
  }
  const link = corpo.links?.find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
  return { esternoId: corpo.id, indirizzo: paginaDi('PayPal', link, 'paypal.com') };
}

function daCattura(o: Ordine): Situazione | null {
  const k = o.purchase_units?.[0]?.payments?.captures?.[0];
  if (!k) return null;
  if (k.status === 'PENDING') return { stato: 'IN_ATTESA', riferimento: k.id };
  if (k.status === 'COMPLETED' || k.status === 'PARTIALLY_REFUNDED') {
    const importo = Number(k.amount?.value);
    if (k.amount?.currency_code !== 'EUR' || !(importo > 0)) {
      throw new ErroreServizio('PayPal ha risposto con un importo che non si capisce.');
    }
    const fee = k.seller_receivable_breakdown?.paypal_fee?.value;
    return {
      stato: 'PAGATO',
      importo,
      tariffa: fee == null ? null : Number(fee),
      riferimento: k.id,
    };
  }
  return { stato: 'ANNULLATO', motivo: 'PayPal ha rifiutato il pagamento.' };
}

/**
 * Com'è messo l'ordine; approvato, lo si incassa — ma solo se `incassa`: la
 * quota potrebbe essere stata saldata in altro modo nel frattempo.
 */
export async function guardaPaypal(
  c: Chiavi,
  p: { id: string; esternoId: string },
  incassa: boolean,
): Promise<Situazione> {
  const percorso = `/${encodeURIComponent(p.esternoId)}`;
  const { http, corpo } = await ordini(c, percorso, { method: 'GET' });
  // un ordine non approvato PayPal lo dimentica dopo qualche ora
  if (http === 404) return { stato: 'ANNULLATO', motivo: 'Scaduto senza essere pagato.' };
  if (http >= 300) throw new ErroreServizio('PayPal non ha risposto come doveva.', undefined, http);
  const gia = daCattura(corpo);
  if (gia) return gia;
  if (corpo.status === 'VOIDED') return { stato: 'ANNULLATO', motivo: 'Annullato da PayPal.' };
  if (corpo.status !== 'APPROVED') return { stato: 'APERTO' };
  if (!incassa)
    return { stato: 'ANNULLATO', motivo: 'La quota non era più da pagare: niente addebito.' };

  const k = await ordini(c, `${percorso}/capture`, {
    method: 'POST',
    richiesta: `${p.id}-incasso`,
    body: '{}',
  });
  if (k.http < 300) return daCattura(k.corpo) ?? { stato: 'APERTO' };
  const problema = k.corpo.details?.[0]?.issue;
  if (problema === 'ORDER_ALREADY_CAPTURED') {
    return daCattura((await ordini(c, percorso, { method: 'GET' })).corpo) ?? { stato: 'APERTO' };
  }
  // carta rifiutata: chi paga può riprovare con un'altra dalla stessa pagina
  if (problema === 'INSTRUMENT_DECLINED') return { stato: 'APERTO' };
  throw new ErroreServizio('PayPal non ha completato l’incasso.', problema, k.http);
}
