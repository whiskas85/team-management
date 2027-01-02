import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { entra } from '@/lib/chat-rotte';
import { percorsoAssoluto } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/**
 * Il file di un messaggio, a chi è nella chat e a nessun altro.
 *
 * Risponde a pezzi (`Range`): Safari un audio senza non lo suona.
 */
export async function GET(req: Request, ctx: { params: Promise<{ mid: string }> }) {
  const { mid } = await ctx.params;
  const no = () => new NextResponse('Non trovato', { status: 404 });
  const m = await prisma.messaggioChat.findUnique({
    where: { id: mid },
    include: { allegato: true },
  });
  if (!m || m.eliminatoIl) return no();
  const e = await entra(m.chatId);
  if (e instanceof NextResponse) return e;

  const file = m.allegato ?? m;
  if (!file.filePath) return no();
  const percorso = percorsoAssoluto(file.filePath);
  const peso = await stat(percorso).then(
    (s) => s.size,
    () => null,
  );
  if (peso === null) return no();

  const tipo = file.mimeType ?? 'application/octet-stream';
  const scarica = new URL(req.url).searchParams.get('scarica') === '1' || tipo.startsWith('text/html');
  const testate: Record<string, string> = {
    'Content-Type': tipo,
    'Content-Disposition': `${scarica ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(
      file.fileName ?? 'file',
    )}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
  };
  const apri = (start: number, end: number) =>
    Readable.toWeb(createReadStream(percorso, { start, end })) as ReadableStream<Uint8Array>;

  const pezzo = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') ?? '');
  if (pezzo && (pezzo[1] || pezzo[2])) {
    const da = pezzo[1] ? Number(pezzo[1]) : Math.max(0, peso - Number(pezzo[2]));
    const a = pezzo[1] && pezzo[2] ? Math.min(Number(pezzo[2]), peso - 1) : peso - 1;
    if (da > a || da >= peso)
      return new NextResponse(null, { status: 416, headers: { 'Content-Range': `bytes */${peso}` } });
    return new NextResponse(apri(da, a), {
      status: 206,
      headers: {
        ...testate,
        'Content-Range': `bytes ${da}-${a}/${peso}`,
        'Content-Length': String(a - da + 1),
      },
    });
  }
  return new NextResponse(apri(0, peso - 1), {
    headers: { ...testate, 'Content-Length': String(peso) },
  });
}
