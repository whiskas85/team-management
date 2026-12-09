'use server';

import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { caricaMacchina, nomeDi, ruoloIn } from '@/lib/macchine';
import { dintorni } from '@/lib/dintorni';
import {
  allungamento,
  casaSullaMappa,
  daUnPunto,
  deviazione,
  distanza,
  durata,
  itinerarioSullaMappa,
} from '@/lib/tragitto';

export type ValutazionePunto = {
  errore?: string;
  /** L'indirizzo del punto toccato, da proporre come ritrovo. */
  indirizzo?: string;
  /** Di quanto si allunga il viaggio passando di lì. */
  allunga?: string;
  /** Da casa di ogni passeggero (che l'ha concesso) al punto. */
  passeggeri?: { nome: string; tempo: string; strada: string }[];
  stimato?: boolean;
};

/**
 * Il punto intermedio, per chi guida: tocca la mappa, e qui si dice che posto
 * è, di quanto si allunga il viaggio passandoci e quanto ci mette ognuno dei
 * passeggeri da casa sua. Le case sono quelle di chi ha detto «chi mi porta
 * può sapere dove abito» (consensoIndirizzoIl): le altre non si guardano.
 */
export async function valutaPunto(
  macchinaId: string,
  lat: number,
  lng: number,
): Promise<ValutazionePunto> {
  const me = await requireUser();
  const m = await caricaMacchina(macchinaId);
  if (!m) return { errore: 'Macchina non trovata.' };
  const ruolo = ruoloIn(m, me);
  if (ruolo !== 'autista' && ruolo !== 'admin') return { errore: 'Lo strumento è di chi guida.' };
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { errore: 'Punto non valido.' };
  const punto = { lat, lng };

  const saliti = m.passeggeri.filter((p) => p.stato === 'ACCETTATO');
  const consensi = await prisma.user.findMany({
    where: { id: { in: saliti.map((p) => p.userId) }, consensoIndirizzoIl: { not: null } },
    select: { id: true },
  });
  const conCasa = (
    await Promise.all(consensi.map(async (u) => ({ u, casa: await casaSullaMappa(u.id) })))
  ).filter((x): x is { u: { id: string }; casa: { lat: number; lng: number } } => !!x.casa);

  const [itinerario, posto] = await Promise.all([itinerarioSullaMappa(m), dintorni(lat, lng)]);
  const [dev, daCase] = await Promise.all([
    deviazione(itinerario, punto),
    // da casa al punto: si parte da casa, quindi il verso è quello
    Promise.all(conCasa.map((x) => daUnPunto(x.casa, [punto]).then((r) => r[0]))),
  ]);

  const nomi = new Map(saliti.map((p) => [p.userId, nomeDi(p.user)]));
  return {
    indirizzo:
      [posto?.via, posto?.citta].filter(Boolean).join(', ') ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    allunga: dev ? allungamento(dev) : undefined,
    passeggeri: conCasa.map((x, i) => ({
      nome: nomi.get(x.u.id) ?? '',
      tempo: durata(daCase[i].secondi),
      strada: distanza(daCase[i].metri),
    })),
    stimato: dev?.stimato || daCase.some((d) => d.stimato),
  };
}
