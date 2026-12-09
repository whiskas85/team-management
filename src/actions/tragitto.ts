'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { caricaMacchina, casaDi, nomeDi, ruoloIn } from '@/lib/macchine';
import { dintorni } from '@/lib/dintorni';
import {
  allungamento,
  aria,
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

/**
 * Il ritrovo di un passeggero rimasto senza, in un tocco: a casa sua o in un
 * punto scelto sulla mappa. Il ritrovo nuovo va nel posto della fila dove
 * allunga meno il viaggio, e lui ci è già messo dentro.
 */
export async function ritrovoPer(
  macchinaId: string,
  userId: string,
  dove: 'casa' | { lat: number; lng: number; luogo?: string },
): Promise<{ ok?: string; errore?: string }> {
  const me = await requireUser();
  const m = await caricaMacchina(macchinaId);
  if (!m) return { errore: 'Macchina non trovata.' };
  const ruolo = ruoloIn(m, me);
  if (ruolo !== 'autista' && ruolo !== 'admin') return { errore: 'Le tappe le decide chi guida.' };
  if (m.modo !== 'RITROVO')
    return { errore: 'Nel modo «passo a prenderli» le tappe sono le case dei passeggeri.' };
  const p = m.passeggeri.find((x) => x.userId === userId && x.stato === 'ACCETTATO');
  if (!p) return { errore: 'Non è a bordo.' };
  const nome = nomeDi(p.user);

  let punto: { lat: number; lng: number };
  let luogo: string;
  let etichetta: string | null = null;
  if (dove === 'casa') {
    const u = await prisma.user.findUnique({
      where: { id: userId },
      select: { indirizzo: true, cap: true, citta: true, consensoIndirizzoIl: true },
    });
    // la casa di un altro si usa solo se ha detto «chi mi porta può saperlo»
    if (!u?.consensoIndirizzoIl) return { errore: `${nome} non ha condiviso l’indirizzo di casa.` };
    const indirizzo = casaDi(u);
    const casa = indirizzo ? await casaSullaMappa(userId) : null;
    if (!indirizzo || !casa) return { errore: `Non trovo sulla mappa la casa di ${nome}.` };
    punto = casa;
    luogo = indirizzo;
    etichetta = `Casa di ${nome}`;
  } else {
    if (!Number.isFinite(dove.lat) || !Number.isFinite(dove.lng))
      return { errore: 'Punto non valido.' };
    punto = { lat: dove.lat, lng: dove.lng };
    const posto = dove.luogo?.trim() ? null : await dintorni(dove.lat, dove.lng);
    luogo =
      dove.luogo?.trim() ||
      [posto?.via, posto?.citta].filter(Boolean).join(', ') ||
      `${dove.lat.toFixed(5)}, ${dove.lng.toFixed(5)}`;
  }

  // un ritrovo già lì (a due passi): ci sale e basta, senza doppioni
  const gia = m.tappe.find(
    (t) => t.lat != null && t.lng != null && aria(punto, { lat: t.lat, lng: t.lng }) < 150,
  );
  if (gia) {
    await prisma.passeggeroMacchina.update({ where: { id: p.id }, data: { tappaId: gia.id } });
    revalidatePath(`/calendario/${m.eventId}/viaggio/${m.id}`);
    return { ok: `${nome} sale al ritrovo ${m.tappe.indexOf(gia) + 1}, che è già lì.` };
  }

  // dove metterlo nella fila: dopo il punto da cui la deviazione pesa meno
  const itinerario = await itinerarioSullaMappa(m);
  const dev = await deviazione(itinerario, punto);
  let indice = m.tappe.length;
  if (dev) {
    const prima = itinerario[dev.dopo];
    if (prima.tipo === 'partenza') indice = 0;
    else if (prima.tappaId) indice = m.tappe.findIndex((t) => t.id === prima.tappaId) + 1;
  }

  await prisma.$transaction(async (tx) => {
    const t = await tx.tappaMacchina.create({
      data: {
        macchinaId: m.id,
        ordine: indice,
        nome: etichetta,
        luogo,
        lat: punto.lat,
        lng: punto.lng,
      },
    });
    const ordine = m.tappe.map((x) => x.id);
    ordine.splice(indice, 0, t.id);
    for (const [i, id] of ordine.entries())
      await tx.tappaMacchina.update({ where: { id }, data: { ordine: i } });
    await tx.passeggeroMacchina.update({ where: { id: p.id }, data: { tappaId: t.id } });
  });
  revalidatePath(`/calendario/${m.eventId}`);
  revalidatePath(`/calendario/${m.eventId}/viaggio/${m.id}`);
  return {
    ok: `Ritrovo ${indice + 1} con ${nome}` + (dev ? ` · ${allungamento(dev)}` : '') + '.',
  };
}
