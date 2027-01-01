/** Le chiavi di un account business, in chiaro: solo sul server, solo in memoria. */
export type Chiavi = { prova: boolean; chiaveId: string; segreto: string };

/** Un pagamento da iniziare. */
export type Richiesta = {
  /** Il nostro identificativo: lo riportano nei loro resoconti. */
  id: string;
  importo: number;
  descrizione: string;
  squadra: string;
  ritorno: string;
  annulla: string;
  avviso: string;
};

/** Com'è messo un pagamento da loro. */
export type Situazione =
  | { stato: 'APERTO' }
  | { stato: 'IN_ATTESA'; riferimento: string | null }
  | { stato: 'PAGATO'; importo: number; tariffa: number | null; riferimento: string }
  | { stato: 'ANNULLATO'; motivo: string };

/** Un rifiuto del servizio, con parole da mostrare a chi sta davanti. */
export class ErroreServizio extends Error {
  constructor(
    messaggio: string,
    readonly codice?: string,
    readonly http?: number,
  ) {
    super(messaggio);
  }
}

/** Per le prove in locale si parla con un finto servizio; in produzione mai. */
export const indirizzoServizio = (vero: string) =>
  (process.env.NODE_ENV !== 'production' && process.env.PAGAMENTI_FINTI) || vero;

/** La chiamata, con un tempo massimo: un loro intoppo non blocca la pagina. */
export async function chiama(nome: string, url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new ErroreServizio(`${nome} non risponde. Riprova fra poco.`);
  }
}

/** La pagina dove mandare chi paga: solo sul loro sito. */
export function paginaDi(nome: string, url: unknown, dominio: string): string {
  try {
    const u = new URL(String(url));
    const suo = u.hostname === dominio || u.hostname.endsWith(`.${dominio}`);
    const finto = process.env.NODE_ENV !== 'production' && !!process.env.PAGAMENTI_FINTI;
    if ((u.protocol === 'https:' && suo) || finto) return u.toString();
  } catch {
    /* non è un indirizzo */
  }
  throw new ErroreServizio(`${nome} non ha dato la pagina per pagare.`);
}
