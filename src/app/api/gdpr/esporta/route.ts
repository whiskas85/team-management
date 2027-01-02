import { NextResponse } from 'next/server';
import { marchio } from '@/lib/mia-squadra';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';

/**
 * Diritto di accesso e portabilità (art. 15 e 20 GDPR): l'interessato scarica
 * tutto ciò che lo riguarda, in un formato leggibile da una macchina.
 */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return new NextResponse('Non autenticato', { status: 401 });

  const u = await prisma.user.findUnique({
    where: { id: me.id },
    include: {
      certificates: true,
      memberships: true,
      figtCards: true,
      payments: true,
      // gli annunci e gli ordini sono dati personali come gli altri: se non
      // finiscono qui l'esportazione diventa silenziosamente incompleta
      annunci: { include: { voci: true } },
      ordini: { include: { righe: true } },
      rsvps: { include: { event: { select: { titolo: true, inizio: true, tipo: { select: { nome: true } } } } } },
      // le macchinate: quelle guidate (con la partenza), i passaggi con il
      // proprio punto di salita, e le spese segnate
      macchineGuidate: { include: { event: { select: { titolo: true, inizio: true } } } },
      passaggi: {
        include: {
          tappa: { select: { luogo: true, lat: true, lng: true, ora: true } },
          macchina: { select: { event: { select: { titolo: true, inizio: true } } } },
        },
      },
      speseViaggio: true,
      // gli account email che usa
      caselle: {
        select: { leggere: true, firma: true, avvisi: true, casella: { select: { email: true } } },
      },
      // i suoi messaggi nelle chat, non quelli degli altri. Con «Vedi come»
      // niente: le chat di un altro non si leggono nemmeno da qui
      messaggiChat: {
        where: { eliminatoIl: null, ...(me.vistoDa ? { id: { in: [] } } : {}) },
        orderBy: { creatoIl: 'asc' },
        select: {
          creatoIl: true,
          tipo: true,
          testo: true,
          fileName: true,
          gifUrl: true,
          chat: { select: { tipo: true, nome: true, evento: { select: { titolo: true } } } },
        },
      },
    },
  });
  if (!u) return new NextResponse('Non trovato', { status: 404 });

  // il resto del record (hash della password, note interne dello staff) non
  // rientra nella portabilità e non viene esportato
  const { passwordHash: _hash, ...anagrafica } = u;

  const dati = {
    esportatoIl: new Date().toISOString(),
    titolare: (await marchio()).nome,
    anagrafica,
  };

  return new NextResponse(JSON.stringify(dati, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="dati-${u.cognome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
