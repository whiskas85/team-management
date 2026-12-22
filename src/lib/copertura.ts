import type { StatoOperatore } from '@prisma/client';
import { prisma } from './db';

/**
 * A cavallo di due anni: chi può segnarsi a un'attività, e chi può andarci.
 *
 * Aperto il 2027, chi non ha ancora rinnovato è «da riconfermare», ma la sua
 * iscrizione al 2026 vale finché il 2026 non si chiude:
 *
 * - **piena**: è iscritto all'anno dell'attività. Si segna e partecipa. Vale
 *   anche per le attività del 2026, a 2027 già aperto.
 * - **provvisoria**: è iscritto all'anno prima, ancora aperto. Dà la sua
 *   disponibilità, ma per esserci davvero deve completare l'iscrizione nuova:
 *   l'appello non lo lascia spuntare.
 * - **nessuna**: l'anno prima è chiuso e il nuovo non l'ha fatto. Non si segna,
 *   e le disponibilità già date si nascondono; iscrivendosi riappaiono.
 *
 * Riguarda solo chi è da riconfermare. Chi è in squadra è a posto, e i nuovi
 * seguono le loro regole.
 */
export type Copertura = 'piena' | 'provvisoria' | 'nessuna';

export type EsitoCopertura = {
  copertura: Copertura;
  /** L'anno dell'attività: quello da completare («2027»). */
  anno: string;
};

type Chi = { id: string; stato: StatoOperatore };
type Quando = { inizio: Date; stagioneId: string | null };

/**
 * Legge stagioni e iscrizioni una volta sola e restituisce la regola, da
 * chiamare per ogni persona e ogni attività.
 */
export async function regolaCopertura(
  persone: Chi[],
): Promise<(chi: Chi, evento: Quando) => EsitoCopertura> {
  const sospesi = persone.filter((p) => p.stato === 'DA_RICONFERMARE').map((p) => p.id);
  // il caso di quasi sempre: nessuno da riconfermare, niente da leggere
  if (sospesi.length === 0) return () => ({ copertura: 'piena', anno: '' });

  const [stagioni, iscrizioni] = await Promise.all([
    prisma.stagione.findMany({
      orderBy: { inizio: 'desc' },
      select: { id: true, nome: true, inizio: true, fine: true, corrente: true, chiusa: true },
    }),
    prisma.membership.findMany({
      where: { userId: { in: sospesi }, status: 'ATTIVA' },
      select: { userId: true, stagioneId: true },
    }),
  ]);
  const corrente = stagioni.find((s) => s.corrente) ?? null;
  // l'anno prima di quello in corso (le stagioni sono dalla più recente)
  const precedente = corrente ? stagioni.find((s) => s.inizio < corrente.inizio) : undefined;

  const anni = new Map<string, Set<string>>();
  for (const i of iscrizioni)
    anni.set(i.userId, (anni.get(i.userId) ?? new Set()).add(i.stagioneId));

  // L'anno di un'attività è quello in cui cade la sua data: una giocata di
  // gennaio scritta prima di aprire il 2027 può essere rimasta sotto il 2026.
  const inData = (e: Quando) =>
    stagioni.filter(
      // la fine è un giorno, e conta intero
      (s) => s.inizio <= e.inizio && e.inizio.getTime() < s.fine.getTime() + 86_400_000,
    );

  return (chi, evento) => {
    if (chi.stato !== 'DA_RICONFERMARE') return { copertura: 'piena', anno: '' };
    // Era in squadra senza un'iscrizione scritta (la rosa di prima che si
    // usassero le iscrizioni): vale come iscritto all'anno prima di questo
    const suoi = anni.get(chi.id) ?? new Set(precedente ? [precedente.id] : []);
    const possibili = inData(evento);
    // Se la data sta in più stagioni comanda quella in corso; se in corso non ce
    // n'è, basta essere iscritti a una di quelle
    const anno =
      possibili.find((s) => s.corrente) ??
      possibili.find((s) => suoi.has(s.id)) ??
      possibili.find((s) => s.id === evento.stagioneId) ??
      possibili[0] ??
      stagioni.find((s) => s.id === evento.stagioneId) ??
      corrente;
    if (!anno) return { copertura: 'piena', anno: '' };
    if (suoi.has(anno.id)) return { copertura: 'piena', anno: anno.nome };
    const aperta = stagioni.some((s) => suoi.has(s.id) && !s.chiusa && s.inizio < anno.inizio);
    return { copertura: aperta ? 'provvisoria' : 'nessuna', anno: anno.nome };
  };
}

/** La copertura di una persona sola per un'attività. */
export async function coperturaDi(chi: Chi, evento: Quando) {
  return (await regolaCopertura([chi]))(chi, evento);
}

/** Perché non ci si può segnare. */
export const motivoNonCoperto = (anno: string) =>
  `L’iscrizione che avevi non vale più: per segnarti completa quella del ${anno}. Le disponibilità che avevi già dato tornano da sole.`;

/** Ci si può segnare, ma manca un pezzo. */
export const avvisoProvvisorio = (anno: string) =>
  `Puoi segnarti con l’iscrizione dell’anno prima, ma per partecipare devi completare quella del ${anno}.`;

/**
 * Le disponibilità da nascondere, o da far riapparire, fra quelle che possono
 * cambiare: attività ancora aperte, appello non fatto. Restituisce solo le
 * righe da cambiare.
 */
export async function disponibilitaDaRivedere() {
  const righe = await prisma.eventRsvp.findMany({
    where: {
      presente: null,
      event: { status: 'RILASCIATA' },
      OR: [{ sospesa: true }, { user: { stato: 'DA_RICONFERMARE' } }],
      // chi è uscito dal club non torna in elenco da solo
      user: { stato: { notIn: ['DISABILITATO', 'RIFIUTATO'] } },
    },
    select: {
      id: true,
      eventId: true,
      userId: true,
      sospesa: true,
      user: { select: { id: true, stato: true } },
      event: { select: { inizio: true, stagioneId: true } },
    },
  });
  if (righe.length === 0) return [];
  const regola = await regolaCopertura(righe.map((r) => r.user));
  return righe
    .map((r) => ({
      id: r.id,
      eventId: r.eventId,
      userId: r.userId,
      prima: r.sospesa,
      sospesa: regola(r.user, r.event).copertura === 'nessuna',
    }))
    .filter((r) => r.prima !== r.sospesa);
}
