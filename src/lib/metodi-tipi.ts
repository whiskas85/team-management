import type { TipoMetodo } from '@prisma/client';
import { ibanValido, primoIban, primoLink } from './link';

/**
 * Con cosa si paga, e quali dati servono per farlo.
 *
 * Un metodo ha un tipo, e ogni tipo i suoi campi: il bonifico intestatario e
 * IBAN, PayPal e Satispay il link. Prima stava tutto in un testo libero, e il
 * gestionale ci pescava dentro: chi configurava non vedeva cosa avesse capito.
 * Il testo resta per le altre indicazioni, e i metodi scritti prima dei campi
 * continuano a valere: se il campo è vuoto si legge ancora dal testo.
 *
 * Non tocca il database: si usa anche nel browser.
 */
export const TIPI_METODO = [
  'BONIFICO',
  'PAYPAL',
  'SATISPAY',
  'CONTANTI',
  'ALTRO',
] as const satisfies readonly TipoMetodo[];

export const NOME_TIPO: Record<TipoMetodo, string> = {
  BONIFICO: 'Bonifico',
  PAYPAL: 'PayPal',
  SATISPAY: 'Satispay',
  CONTANTI: 'Contanti',
  ALTRO: 'Altro',
};

export const conIban = (t: TipoMetodo) => t === 'BONIFICO';
export const conLink = (t: TipoMetodo) => t === 'PAYPAL' || t === 'SATISPAY' || t === 'ALTRO';

/** I campi che dicono come pagare, da leggere insieme in ogni query. */
export const CAMPI_METODO = {
  id: true,
  nome: true,
  tipo: true,
  intestatario: true,
  iban: true,
  link: true,
  istruzioni: true,
} as const;

/** In più, per i metodi di una cassa: se sono collegati a un account business. */
export const CAMPI_METODO_CASSA = { ...CAMPI_METODO, business: true, prova: true } as const;

/** I metodi fra cui sceglie chi paga: quelli in prova non si vedono. */
export const perChiPaga = { attivo: true, selfService: true, prova: false } as const;

export type DatiMetodo = {
  tipo: TipoMetodo;
  intestatario: string | null;
  iban: string | null;
  link: string | null;
  istruzioni: string | null;
};

/** L'IBAN di un metodo: dal suo campo, o dal testo di quelli scritti prima. */
export const ibanDi = (m: Pick<DatiMetodo, 'iban' | 'istruzioni'>) =>
  m.iban ?? primoIban(m.istruzioni);
export const linkDi = (m: Pick<DatiMetodo, 'link' | 'istruzioni'>) =>
  m.link ?? primoLink(m.istruzioni);

/** A gruppi di quattro, come si legge sugli estratti conto. */
export const ibanLeggibile = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ');

/** Il metodo come lo vede chi paga (MetodiPagamento). */
export const daMostrare = (
  m: DatiMetodo & { id: string; nome: string; descrizione?: string | null; business?: boolean },
) => ({
  online: !!m.business,
  id: m.id,
  nome: m.nome,
  descrizione: m.descrizione,
  istruzioni: m.istruzioni,
  intestatario: m.intestatario,
  link: linkDi(m),
  iban: ibanDi(m),
  // scritto già nel testo, non si ripete
  ibanNelTesto: !m.iban,
});

/** Cosa manca perché si possa pagare così: lo vede chi lo configura. */
export function cosaManca(m: DatiMetodo & { business?: boolean }): string | null {
  if (m.business) return null;
  if (conIban(m.tipo) && !ibanDi(m)) return 'manca l’IBAN';
  if (conIban(m.tipo) && m.iban && !m.intestatario) return 'manca l’intestatario';
  if ((m.tipo === 'PAYPAL' || m.tipo === 'SATISPAY') && !linkDi(m) && !m.istruzioni) {
    return 'manca il link';
  }
  return null;
}

/**
 * Tutto in un testo: per un messaggio, o per il gestionale di un'altra squadra,
 * che delle indicazioni legge solo il testo.
 */
export const comeTesto = (m: DatiMetodo): string | null =>
  [
    m.intestatario && `Intestato a ${m.intestatario}`,
    m.iban && `IBAN ${ibanLeggibile(m.iban)}`,
    m.link,
    m.istruzioni,
  ]
    .filter(Boolean)
    .join('\n') || null;

/**
 * I dati di un metodo dal modulo, controllati. Solo quelli del suo tipo: un
 * bonifico diventato PayPal non si porta dietro l'IBAN di prima.
 */
export function leggiMetodo(fd: FormData): { errore: string } | { dati: DatiMetodo } {
  const testo = (k: string) => String(fd.get(k) ?? '').trim();
  const tipo = TIPI_METODO.find((t) => t === testo('tipo'));
  if (!tipo) return { errore: 'Scegli con cosa si paga.' };

  const iban = conIban(tipo) ? testo('iban').replace(/\s/g, '').toUpperCase() : '';
  if (iban && !ibanValido(iban)) {
    return { errore: 'L’IBAN non torna: controlla che non manchi o non sia scambiata una cifra.' };
  }
  const business = fd.get('business') === '1' && (tipo === 'PAYPAL' || tipo === 'SATISPAY');
  const scritto = conLink(tipo) && !business ? testo('link') : '';
  const link = scritto ? primoLink(scritto) : null;
  if (scritto && !link) {
    return { errore: 'Il link non è valido: copialo per intero, es. paypal.me/lamiasquadra.' };
  }
  return {
    dati: {
      tipo,
      iban: iban || null,
      intestatario: conIban(tipo) ? testo('intestatario').slice(0, 120) || null : null,
      link,
      istruzioni: testo('istruzioni') || null,
    },
  };
}
