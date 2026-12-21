import { prisma } from './db';
import { avvisaInvito } from './rinnovi';
import { fmtDateTime } from './format';

/**
 * Mandare le iscrizioni, subito o a una data.
 *
 * Il pulsante «Manda le iscrizioni», «Manda ora» su un invio programmato e il
 * giro automatico di `/api/lavori` passano tutti di qui: le regole (chi ha già
 * la pratica dell'anno non la riceve due volte, un modello spento non parte)
 * stanno in un posto solo.
 *
 * Non è un file 'use server': queste funzioni non controllano chi le chiama,
 * lo fanno le azioni prima di arrivarci.
 */

/** Un gruppo di persone, col modello che riceveranno. */
export type GruppoInvio = {
  modelloId: string;
  persone: string[];
  /** Da quale gruppo del modulo viene: la squadra o i nuovi. */
  gruppo?: 'squadra' | 'nuovi';
};

/** I gruppi salvati in un invio programmato, letti con prudenza. */
export function gruppiDi(v: unknown): GruppoInvio[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((g) => ({
      gruppo: g?.gruppo === 'nuovi' ? ('nuovi' as const) : ('squadra' as const),
      modelloId: typeof g?.modelloId === 'string' ? g.modelloId : '',
      persone: Array.isArray(g?.persone)
        ? g.persone.filter((x: unknown): x is string => typeof x === 'string')
        : [],
    }))
    .filter((g) => g.modelloId && g.persone.length > 0);
}

export type EsitoInvio = {
  mandate: number;
  /** Avevano già la pratica dell'anno. */
  gia: number;
  /** Il modello del loro gruppo nel frattempo è stato spento o tolto. */
  senzaModello: number;
  /** Le pratiche nuove, da avvisare. */
  avvisati: string[];
};

/** Crea le pratiche dell'anno per i gruppi: una a testa, mai due. */
export async function creaPratiche(
  stagioneId: string,
  gruppi: GruppoInvio[],
  chiId: string | null,
): Promise<EsitoInvio> {
  const esito: EsitoInvio = { mandate: 0, gia: 0, senzaModello: 0, avvisati: [] };
  const attivi = new Set(
    (
      await prisma.modelloIscrizione.findMany({
        where: { id: { in: gruppi.map((g) => g.modelloId) }, attivo: true },
        select: { id: true },
      })
    ).map((m) => m.id),
  );
  const gia = new Set(
    (
      await prisma.praticaIscrizione.findMany({
        where: { stagioneId },
        select: { userId: true },
      })
    ).map((p) => p.userId),
  );
  // chi nel frattempo è uscito dal gestionale non riceve niente
  const esistono = new Set(
    (
      await prisma.user.findMany({
        where: { id: { in: gruppi.flatMap((g) => g.persone) } },
        select: { id: true },
      })
    ).map((u) => u.id),
  );
  for (const g of gruppi) {
    for (const userId of g.persone) {
      if (!esistono.has(userId)) continue;
      if (!attivi.has(g.modelloId)) {
        esito.senzaModello++;
        continue;
      }
      if (gia.has(userId)) {
        esito.gia++;
        continue;
      }
      gia.add(userId);
      const creata = await prisma.praticaIscrizione.create({
        data: {
          modelloId: g.modelloId,
          userId,
          stagioneId,
          inviataDaId: chiId,
          eventi: { create: { cosa: 'INVIATA', chiId } },
        },
      });
      esito.mandate++;
      esito.avvisati.push(creata.id);
    }
  }
  return esito;
}

/** «12 pratiche mandate · 1 aveva già la sua». */
export function testoEsito(e: EsitoInvio) {
  const pezzi = [
    e.mandate === 0
      ? 'Nessuna pratica nuova'
      : `${e.mandate} ${e.mandate === 1 ? 'pratica mandata' : 'pratiche mandate'}`,
  ];
  if (e.gia) pezzi.push(`${e.gia} ${e.gia === 1 ? 'aveva' : 'avevano'} già la sua`);
  if (e.senzaModello)
    pezzi.push(
      `${e.senzaModello} ${e.senzaModello === 1 ? 'è rimasta' : 'sono rimaste'} senza: il modello è spento`,
    );
  return pezzi.join(' · ');
}

/**
 * Manda un invio programmato, se nessuno l'ha già fatto: lo si prende segnando
 * l'ora di partenza, così il giro automatico e «Manda ora» premuto nello
 * stesso momento non mandano due volte.
 */
export async function partiInvio(id: string, ora = new Date()) {
  const preso = await prisma.invioIscrizioni.updateMany({
    where: { id, inviatoIl: null },
    data: { inviatoIl: ora },
  });
  if (preso.count === 0) return null;
  const invio = await prisma.invioIscrizioni.findUnique({ where: { id } });
  if (!invio) return null;
  let esito: EsitoInvio;
  try {
    esito = await creaPratiche(invio.stagioneId, gruppiDi(invio.gruppi), invio.creatoDaId);
  } catch (e) {
    // non è partito: torna in attesa e ci riprova il giro dopo. Chi ha già
    // ricevuto la sua pratica non la riceve due volte
    await prisma.invioIscrizioni.update({
      where: { id },
      data: { inviatoIl: null, esito: `Non partito: ${(e as Error).message.slice(0, 200)}` },
    });
    throw e;
  }
  await prisma.invioIscrizioni.update({ where: { id }, data: { esito: testoEsito(esito) } });
  await avvisaInvito(esito.avvisati).catch(() => null);
  return esito;
}

/** Il giro: gli invii la cui ora è arrivata. */
export async function inviiIscrizioniDaFare() {
  const ora = new Date();
  const scaduti = await prisma.invioIscrizioni.findMany({
    where: { inviatoIl: null, quando: { lte: ora } },
    orderBy: { quando: 'asc' },
    take: 10,
    select: { id: true, quando: true },
  });
  const fatti: { quando: string; esito: string }[] = [];
  const errori: string[] = [];
  for (const i of scaduti) {
    try {
      const esito = await partiInvio(i.id, ora);
      if (esito) fatti.push({ quando: fmtDateTime(i.quando), esito: testoEsito(esito) });
    } catch (e) {
      // uno che non parte non ferma gli altri
      errori.push(`${fmtDateTime(i.quando)}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  return { fatti, errori };
}
