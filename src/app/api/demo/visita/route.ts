import { createHash, timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { avvisa } from '@/lib/push';
import { chiPuo } from '@/lib/ruoli';
import { CONTATTO_SVILUPPATORE } from '@/components/BannerPortale';

export const dynamic = 'force-dynamic';

/**
 * Il portale demo racconta chi lo sta provando (lib/demo-visite).
 *
 * Esiste solo dove c'è DEMO_CHIAVE, cioè nel nostro gestionale: il deploy la
 * crea qui e la copia nella demo. Altrove risponde 404 come una pagina che
 * non c'è.
 *
 * Una persona che ricarica la pagina di accesso non è una visita in più: le
 * aperture dello stesso visitatore nella stessa ora non si ripetono. La
 * notifica parte solo per chi si presenta (nome e contatti, che arrivano poi
 * con ogni visita): quando compila il modulo, o quando torna già presentato
 * ed entra. Arriva solo a chi vende il gestionale (l'account
 * con l'email CONTATTO_SVILUPPATORE).
 */

const impronta = (s: string) => createHash('sha256').update(s).digest();

function autorizzata(req: Request): boolean {
  const chiave = process.env.DEMO_CHIAVE;
  if (!chiave) return false;
  const data = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  // si confrontano le impronte: stessa lunghezza, e il tempo non dice niente
  return timingSafeEqual(impronta(data), impronta(chiave));
}

const testo = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

export async function POST(req: Request) {
  if (!process.env.DEMO_CHIAVE) return new NextResponse(null, { status: 404 });
  if (!autorizzata(req)) return new NextResponse(null, { status: 401 });

  const corpo = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const cosa =
    corpo?.cosa === 'ENTRATO' || corpo?.cosa === 'APERTO' || corpo?.cosa === 'PRESENTATO'
      ? corpo.cosa
      : null;
  const visitatore = testo(corpo?.visitatore, 32);
  if (!cosa || !visitatore || !/^[0-9a-f]+$/.test(visitatore)) {
    return NextResponse.json({ errore: 'visita non valida' }, { status: 400 });
  }
  const figura = cosa === 'ENTRATO' ? testo(corpo?.figura, 40) : null;

  const precedenti = await prisma.visitaDemo.findMany({
    where: { visitatore },
    select: { cosa: true, quando: true },
    orderBy: { quando: 'desc' },
  });
  // ricaricare la pagina di accesso non conta
  if (
    cosa === 'APERTO' &&
    precedenti.some((p) => p.cosa === 'APERTO' && p.quando.getTime() > Date.now() - 3600_000)
  ) {
    return NextResponse.json({ ok: true, contata: false });
  }

  const dispositivo = testo(corpo?.dispositivo, 80);
  // chi è, come l'ha scritto lui nel modulo «Presentati» della demo
  const contatto = {
    nome: testo(corpo?.nome, 60),
    cognome: testo(corpo?.cognome, 60),
    telefono: testo(corpo?.telefono, 30),
    email: testo(corpo?.email, 120)?.toLowerCase() ?? null,
    squadra: testo(corpo?.squadra, 80),
    // «potete ricontattarmi»: solo per chi si è presentato
    contattabile: corpo?.nome ? corpo?.contattabile !== false : null,
  };
  await prisma.visitaDemo.create({
    data: {
      visitatore,
      cosa,
      figura,
      dispositivo,
      provenienza: testo(corpo?.provenienza, 100),
      ...contatto,
    },
  });

  // un anno basta: le visite più vecchie non dicono più niente
  if (Math.random() < 0.02) {
    await prisma.visitaDemo
      .deleteMany({ where: { quando: { lt: new Date(Date.now() - 365 * 86400_000) } } })
      .catch(() => {});
  }

  // la notifica solo per chi si è presentato: quando compila il modulo, e
  // quando entra la prima volta in giornata chi era già presentato (torna e il
  // browser se lo ricorda). Chi apre il link e basta non si annuncia: resta
  // fra i «non qualificati» della pagina
  const primoIngresso = cosa === 'ENTRATO' && !precedenti.some((p) => p.cosa === 'ENTRATO');
  const giaPresentato = precedenti.some((p) => p.cosa === 'PRESENTATO');
  if (contatto.nome && (cosa === 'PRESENTATO' || (primoIngresso && !giaPresentato))) {
    // la notifica è solo per chi vende il gestionale (CONTATTO_SVILUPPATORE),
    // non per tutti gli admin della squadra: la demo è affar suo. La pagina
    // delle visite invece la apre chi ha il permesso
    const chi = await prisma.user.findMany({
      where: {
        ...chiPuo('sistema.demo'),
        stato: { not: 'DISABILITATO' },
        email: { equals: CONTATTO_SVILUPPATORE, mode: 'insensitive' },
      },
      select: { id: true },
    });
    const chi_ = contatto.nome
      ? `${contatto.nome} ${contatto.cognome ?? ''}`.trim() +
        (contatto.squadra ? ` (${contatto.squadra})` : '')
      : 'Qualcuno';
    void avvisa(
      chi.map((u) => u.id),
      {
        // si dice sempre «portale demo»: «ha aperto il link» da solo si
        // confondeva coi link delle squadre ospiti
        titolo: 'Portale demo',
        testo:
          (cosa === 'PRESENTATO'
            ? `${chi_} si è presentato e sta provando la demo` +
              (contatto.contattabile === false ? ' (non vuole essere ricontattato)' : '')
            : cosa === 'ENTRATO'
              ? `${chi_} è entrato nella demo come ${figura ?? 'un personaggio'}`
              : `${chi_} ha aperto ${new URL(process.env.INDIRIZZO_DEMO || 'https://demoportal.zerodarkteam.it').host}`) +
          (dispositivo ? `, da ${dispositivo.split(' · ')[0]}` : '') +
          '.',
        url: '/admin/demo',
        tag: `demo-${visitatore}`,
      },
    );
  }

  return NextResponse.json({ ok: true, contata: true });
}
