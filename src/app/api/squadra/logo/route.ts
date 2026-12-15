import path from 'node:path';
import { readFile } from 'fs/promises';
import sharp from 'sharp';
import { NextResponse } from 'next/server';
import { leggiMiaSquadra, logoIniziali, PARTENZA } from '@/lib/mia-squadra';
import { percorsoAssoluto } from '@/lib/storage';
import { leggiMiniatura, miniaturaPubblica, rispostaMiniatura } from '@/lib/miniature';

export const dynamic = 'force-dynamic';

/**
 * Il logo della squadra. È pubblico, al contrario delle foto: sta sulla pagina
 * di accesso, sull'invito che si manda alle altre squadre e, domani, sul badge
 * degli eventi nei gestionali delle squadre collegate.
 *
 * Senza un logo caricato si torna a quello di partenza, in public/; e se
 * nemmeno quello c'è (una squadra ospitata), le iniziali della squadra.
 */
/** Le copie per le email, già fatte: si rifanno solo quando il logo cambia. */
const perEmail = new Map<string, Buffer>();

/**
 * ?email=1: il logo per la firma delle email. Pieno, su fondo scuro, in JPEG:
 * Gmail in modalità scura inverte i colori delle immagini con la trasparenza
 * (il tondo nero diventava bianco), e l'SVG delle iniziali non lo mostra
 * affatto. Un'immagine piena non la tocca. Tre volte i 56 pixel della firma.
 */
async function logoPerEmail(s: Awaited<ReturnType<typeof leggiMiaSquadra>>) {
  const chiave = s?.logoPath ? `${s.logoPath}|${s.aggiornatoIl.getTime()}` : `p|${PARTENZA.logo}`;
  const pronto = perEmail.get(chiave);
  if (pronto) return pronto;
  let sorgente: Buffer;
  if (s?.logoPath) sorgente = await readFile(percorsoAssoluto(s.logoPath));
  else if (PARTENZA.logo)
    sorgente = await readFile(path.join(process.cwd(), 'public', PARTENZA.logo.replace(/^\//, '')));
  else sorgente = Buffer.from(await logoIniziali());
  const jpeg = await sharp(sorgente, { density: 300 })
    .resize(168, 168, { fit: 'contain', background: '#050605' })
    .flatten({ background: '#050605' })
    .jpeg({ quality: 88 })
    .toBuffer();
  if (perEmail.size > 10) perEmail.clear();
  perEmail.set(chiave, jpeg);
  return jpeg;
}

export async function GET(req: Request) {
  const s = await leggiMiaSquadra();
  if (new URL(req.url).searchParams.has('email')) {
    const jpeg = await logoPerEmail(s).catch(() => null);
    if (jpeg) {
      return new NextResponse(new Uint8Array(jpeg), {
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' },
      });
    }
  }
  if (!s?.logoPath && !PARTENZA.logo) {
    // niente logo: le iniziali, in SVG — piccolo o grande è lo stesso disegno
    return new NextResponse(await logoIniziali(), {
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=300' },
    });
  }
  // ?mini=1: la copia piccola, per l'intestazione e i badge
  if (new URL(req.url).searchParams.has('mini')) {
    const mini = s?.logoPath
      ? await leggiMiniatura(s.logoPath)
      : await miniaturaPubblica(PARTENZA.logo);
    if (mini) return rispostaMiniatura(mini, true);
  }
  if (s?.logoPath) {
    try {
      const buffer = await readFile(percorsoAssoluto(s.logoPath));
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          'Content-Type': s.logoPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
          // l'indirizzo cambia col logo (?v=): quello vecchio si può tenere
          'Cache-Control': 'public, max-age=300',
        },
      });
    } catch {
      // file sparito: meglio il logo di partenza che un'immagine rotta
    }
  }
  // relativo: dietro il proxy l'indirizzo della richiesta non è quello vero
  return new NextResponse(null, { status: 302, headers: { Location: PARTENZA.logo } });
}
