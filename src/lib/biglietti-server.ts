import { revalidatePath } from 'next/cache';
import { prisma } from './db';
import { MAX_MODELLO, campiDi, festaDi, misureDi, problemiDi } from './biglietti';
import { eliminaAllegato, salvaAllegato, type RegoleFile } from './storage';

/*
 * Il salvataggio dei modelli dei biglietti, fuori dal file delle azioni: lì
 * ogni funzione esportata si può chiamare dal browser, e questa non controlla
 * i permessi (li controllano le azioni e lo strumento MCP che la usano).
 */

const REGOLE_SVG: RegoleFile = {
  estensioni: ['.svg'],
  tipoDa: () => 'image/svg+xml',
  estensioneDa: (t) => (t === 'image/svg+xml' ? '.svg' : null),
  maxBytes: MAX_MODELLO,
  spiegazione: 'Il modello va caricato come file SVG, al massimo 8 MB.',
};

/** Controlla il modello e lo salva: misure e campi si leggono da lì. */
export async function salvaModello(svg: string) {
  if (svg.length > MAX_MODELLO) throw new Error('Il modello è troppo grande: al massimo 8 MB.');
  const problema = problemiDi(svg);
  if (problema) throw new Error(problema);
  const misure = misureDi(svg)!;
  const file = new File([svg], 'modello.svg', { type: 'image/svg+xml' });
  const salvato = await salvaAllegato(file, 'biglietti', REGOLE_SVG);
  const festa = festaDi(svg);
  return {
    modelloPath: salvato.filePath,
    ...misure,
    campi: campiDi(svg),
    // il giorno della festa, se il modello lo dice; altrimenti resta com'era
    ...(festa ? { giornoFesta: festa.giorno, meseFesta: festa.mese } : {}),
  };
}

/**
 * Un biglietto nuovo da un modello SVG. Lo usa anche l'assistente (strumento
 * MCP carica_biglietto): stessi controlli, stesso posto.
 */
export async function registraBiglietto(
  nome: string,
  svg: string,
  attivo: boolean,
  sostituisci = false,
) {
  if (!nome.trim()) throw new Error('Dai un nome al biglietto: «Natale 2026», «Pasqua»…');
  const modello = await salvaModello(svg);
  // con «sostituisci», il biglietto con lo stesso nome prende il modello nuovo
  // invece di averne un doppione accanto; e i doppioni già fatti si tolgono
  const omonimi = sostituisci
    ? await prisma.bigliettoAuguri.findMany({
        where: { nome: { equals: nome.trim(), mode: 'insensitive' } },
        orderBy: { creatoIl: 'asc' },
      })
    : [];
  const [prima, ...doppioni] = omonimi;
  const b = prima
    ? await prisma.bigliettoAuguri.update({ where: { id: prima.id }, data: { ...modello, attivo } })
    : await prisma.bigliettoAuguri.create({
        data: { nome: nome.trim().slice(0, 60), ...modello, attivo },
      });
  if (prima) await eliminaAllegato(prima.modelloPath);
  for (const d of doppioni) {
    await prisma.bigliettoAuguri.delete({ where: { id: d.id } });
    await eliminaAllegato(d.modelloPath);
  }
  revalidatePath('/biglietti');
  return b;
}
