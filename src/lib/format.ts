const dtf = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' });
const dtfLong = new Intl.DateTimeFormat('it-IT', { dateStyle: 'full' });
const dtfTime = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeStyle: 'short' });
const timeOnly = new Intl.DateTimeFormat('it-IT', { timeStyle: 'short' });

export const fmtDate = (d?: Date | string | null) => (d ? dtf.format(new Date(d)) : '—');
export const fmtDateLong = (d?: Date | string | null) => (d ? dtfLong.format(new Date(d)) : '—');
export const fmtDateTime = (d?: Date | string | null) => (d ? dtfTime.format(new Date(d)) : '—');
export const fmtTime = (d?: Date | string | null) => (d ? timeOnly.format(new Date(d)) : '—');

export const fmtEuro = (v?: number | string | null) => {
  if (v === null || v === undefined || v === '') return '—';
  const n = typeof v === 'string' ? Number(v) : v;
  if (Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n);
};

/** Valore Decimal di Prisma -> number semplice, serializzabile verso i client component. */
export const dec = (v: unknown): number | null => {
  if (v === null || v === undefined) return null;
  return Number(v.toString());
};

/** Giorni mancanti (negativi se già passato). */
export const giorniA = (d?: Date | string | null): number | null => {
  if (!d) return null;
  const target = new Date(d);
  const oggi = new Date();
  target.setHours(0, 0, 0, 0);
  oggi.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - oggi.getTime()) / 86400000);
};

/**
 * Quanto tempo è passato, detto corto: «3g», «1m 12g», «2a 4m».
 *
 * Una data — «17 mar 2026» — costringe chi legge a fare la sottrazione a
 * mente, e in una tabella di venti righe nessuno la fa: si guarda l'anno e si
 * tira a indovinare. Il numero di giorni invece si confronta a colpo d'occhio,
 * ed è quello che serve quando la domanda è «chi non si vede più».
 *
 * I mesi sono di trenta giorni e gli anni di dodici mesi: è una misura di
 * distanza, non una data, e nessuno decide niente sulla differenza fra
 * cinquantotto e sessanta giorni.
 */
export const daQuanto = (giorni: number | null | undefined): string | null => {
  if (giorni === null || giorni === undefined) return null;
  if (giorni <= 0) return 'oggi';
  if (giorni < 30) return `${giorni}g`;

  const mesi = Math.floor(giorni / 30);
  if (mesi < 12) {
    const resto = giorni % 30;
    return resto === 0 ? `${mesi}m` : `${mesi}m ${resto}g`;
  }

  const anni = Math.floor(mesi / 12);
  const resto = mesi % 12;
  return resto === 0 ? `${anni}a` : `${anni}a ${resto}m`;
};

export const iniziali = (nome: string, cognome: string) =>
  `${nome.charAt(0)}${cognome.charAt(0)}`.toUpperCase();

export const nomeCompleto = (u: { nome: string; cognome: string; callsign?: string | null }) =>
  u.callsign ? `${u.nome} "${u.callsign}" ${u.cognome}` : `${u.nome} ${u.cognome}`;

type Persona = { nome: string; cognome: string; callsign?: string | null };

/** Cognome ridotto all'iniziale: "Mario R.". */
export const nomeRidotto = (u: { nome: string; cognome: string }) => {
  const iniziale = u.cognome.trim().charAt(0);
  return iniziale ? `${u.nome} ${iniziale.toUpperCase()}.` : u.nome;
};

/**
 * Come va mostrato qualcuno in un elenco, secondo chi sta guardando: etichetta
 * e iniziali dell'avatar, che devono raccontare la stessa cosa.
 *
 * 1. chi segue i contatti legge sempre l'anagrafica intera, callsign compreso;
 * 2. per tutti gli altri il callsign, quando c'è, prende il posto di nome e
 *    cognome, nudo e senza virgolette: in campo ci si chiama così e
 *    l'anagrafica non serve;
 * 3. senza callsign la squadra si conosce per nome e cognome, mentre chi non è
 *    (ancora) dentro resta "Mario R.".
 */
export function comeChiamare(
  u: Persona,
  { incarico, diSquadra }: { incarico: boolean; diSquadra: boolean },
): { nome: string; iniziali: string } {
  if (incarico) return { nome: nomeCompleto(u), iniziali: iniziali(u.nome, u.cognome) };

  if (u.callsign) {
    return { nome: u.callsign, iniziali: u.callsign.slice(0, 2).toUpperCase() };
  }

  return {
    nome: diSquadra ? nomeCompleto(u) : nomeRidotto(u),
    iniziali: iniziali(u.nome, u.cognome),
  };
}

/**
 * I dati di una persona da mandare al browser per l'avatar con la scheda
 * rapida (components/Persona), con la stessa regola di `comeChiamare`: chi non
 * può leggere l'anagrafica intera riceve il cognome ridotto all'iniziale, e il
 * cognome vero non lascia nemmeno il server.
 */
export function personaVisibile(
  u: Persona & { id: string; fotoPath?: string | null },
  { incarico, diSquadra }: { incarico: boolean; diSquadra: boolean },
) {
  const intero = incarico || diSquadra;
  return {
    id: u.id,
    nome: u.nome,
    cognome: intero ? u.cognome : `${u.cognome.trim().charAt(0).toUpperCase()}.`,
    callsign: u.callsign ?? null,
    foto: u.fotoPath === undefined ? undefined : !!u.fotoPath,
  };
}

/**
 * Solo quello che serve all'avatar con la scheda rapida (components/Persona):
 * mai l'oggetto intero, che può portarsi dietro email e telefono fino al
 * browser. Il resto lo chiede la scheda, con i permessi di chi guarda.
 */
export const perAvatar = (
  u: {
    id?: string;
    nome: string;
    cognome: string;
    callsign?: string | null;
    fotoPath?: string | null;
  },
  id?: string,
) => ({
  id: id ?? u.id ?? '',
  nome: u.nome,
  cognome: u.cognome,
  callsign: u.callsign ?? null,
  foto: u.fotoPath === undefined ? undefined : !!u.fotoPath,
});

/** Etichette leggibili per gli enum: MEZZO_TESTO -> Mezzo testo */
export const umanizza = (v?: string | null) => {
  if (!v) return '—';
  const s = v.replace(/_/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * Input date HTML richiede yyyy-mm-dd. Va costruito sulle parti locali: con
 * toISOString a mezzanotte passata si otterrebbe il giorno prima.
 */
export const inputDate = (d?: Date | string | null) => {
  if (!d) return '';
  const data = new Date(d);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${p(data.getMonth() + 1)}-${p(data.getDate())}`;
};

/** Input datetime-local richiede yyyy-mm-ddThh:mm in ora locale. */
export const inputDateTime = (d?: Date | string | null) => {
  if (!d) return '';
  const date = new Date(d);
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 16);
};

/** Stagione sportiva corrente, es. 2025/2026 (rinnovo a settembre). */
export const stagioneCorrente = (ref = new Date()) => {
  const y = ref.getFullYear();
  return ref.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
};

/**
 * Dove andare dopo l'accesso (?dopo=/certificati), se è una pagina nostra:
 * solo percorsi interni, mai un altro sito — un link di accesso che rimanda
 * fuori è il trucco più vecchio del phishing.
 */
export function percorsoDopo(v: unknown): string | null {
  // lungo abbastanza per un accesso OpenID (/oauth/authorize?… coi suoi parametri)
  if (typeof v !== 'string' || v.length > 2000) return null;
  return /^\/(?![/\\])[\w\-./?=&%+~]*$/.test(v) ? v : null;
}
