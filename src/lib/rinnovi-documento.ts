import { readFile } from 'fs/promises';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { percorsoAssoluto } from './storage';
import { marchio } from './mia-squadra';
import { SELEZIONE_SEGNAPOSTI, compila, valoriSegnaposti } from './rinnovi';
import { pdfDaModulo, pdfDaTesto } from './rinnovi-pdf';

/** Il PDF di un passo, compilato coi dati, con o senza firma. */
export async function pdfDelPasso(
  pr: { userId: string; stagione: { nome: string } },
  passo: { titolo: string; testo: string; pdfPath: string | null; mappaCampi: Prisma.JsonValue },
  firma?: { png: string; quando: Date },
): Promise<Uint8Array> {
  const u = await prisma.user.findUnique({
    where: { id: pr.userId },
    select: SELEZIONE_SEGNAPOSTI,
  });
  if (!u) throw new Error('Persona non trovata.');
  const valori = await valoriSegnaposti(u, pr.stagione.nome);
  const chi = `${u.nome} ${u.cognome}`;
  const f = firma ? { ...firma, chi } : undefined;
  if (passo.pdfPath) {
    const mappa = (passo.mappaCampi ?? {}) as Record<string, string>;
    return pdfDaModulo(await readFile(percorsoAssoluto(passo.pdfPath)), mappa, valori, f);
  }
  const { nome: squadra } = await marchio();
  return pdfDaTesto({
    titolo: passo.titolo,
    testo: compila(passo.testo, valori),
    squadra,
    firmatario: chi,
    firma: f,
  });
}
