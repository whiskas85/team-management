import { BadgeRuolo } from '@/components/BadgeRuolo';
import { conPermessi } from '@/lib/ruoli';
import { puo } from '@/lib/permessi';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { etichettaStato, vedeAttivitaSquadra, tonoStato } from '@/lib/domain';
import { fmtDate, iniziali, nomeCompleto, umanizza } from '@/lib/format';
import { Avatar, Badge, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { StatistichePersona } from '@/components/StatistichePersona';
import { impegni } from '@/lib/impegni';
import { quadroPersona } from '@/lib/statistiche';
import { AzioniContatto } from '@/components/AzioniContatto';

/**
 * Scheda di un compagno di squadra. Mostra solo ciò che serve a lavorare
 * insieme: chi è, come contattarlo e quanto è presente. I dati personali
 * (anagrafica, residenza, dati sanitari, certificati, pagamenti) restano
 * riservati al diretto interessato e a chi ha un incarico che li richiede.
 */
export default async function SchedaCompagnoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await requireUser();
  const { id } = await params;

  if (id === me.id) redirect('/profilo');
  // chi ha un incarico vede la scheda completa, non questa
  if (puo(me, 'persone.vedi')) redirect(`/admin/operatori/${id}`);
  if (!vedeAttivitaSquadra(me.stato)) redirect('/dashboard?errore=permessi');

  const utente = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      email: true,
      telefono: true,
      // la faccia e il motto: è la scheda di un compagno, non un tabulato
      fotoPath: true,
      frase: true,
      ruoli: { select: { chiave: true, permessi: true, nome: true, tono: true } },
      stato: true,
      createdAt: true,
      rsvps: {
        where: { event: { status: { notIn: ['CREATA', 'INVITATA'] } } },
        select: {
          status: true,
          presente: true,
          eventId: true,
          event: {
            select: {
              titolo: true,
              inizio: true,
              fine: true,
              status: true,
              collegatoAId: true,
              tipo: { select: { nome: true } },
            },
          },
        },
        orderBy: { respondedAt: 'desc' },
      },
    },
  });

  if (!utente || !vedeAttivitaSquadra(utente.stato)) notFound();

  // gli stessi numeri della home, contati dallo stesso posto: due conti
  // diversi sulla stessa persona finiscono sempre per divergere
  const quadro = await quadroPersona(utente.id, utente.stato, conPermessi(utente).permessi);

  // le annullate non sono storia di nessuno: non ci è stato nessuno, e
  // lasciarle in scheda racconta una partecipazione che non è avvenuta
  const partecipazioni = utente.rsvps.filter((r) => r.event.status !== 'ANNULLATA');
  const gruppiImpegni = impegni(
    partecipazioni.map((r) => ({
      id: r.eventId,
      inizio: r.event.inizio,
      fine: r.event.fine,
      collegatoAId: r.event.collegatoAId,
    })),
  );
  // a giornate e non a righe, come il riquadro dei numeri qui sopra
  const adesioni = new Set(
    partecipazioni
      .filter((r) => r.status === 'PRESENTE')
      .map((r) => gruppiImpegni.get(r.eventId) ?? r.eventId),
  ).size;

  return (
    <>
      <Link href="/calendario" className="mb-4 inline-block text-xs text-muted hover:text-nvg">
        ← Calendario
      </Link>

      <Intestazione titolo={nomeCompleto(utente)} sottotitolo="Scheda operatore" />

      <div className="card mb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar
            iniziali={iniziali(utente.nome, utente.cognome)}
            size="lg"
            fotoDi={utente.fotoPath ? utente.id : null}
          />
          <div className="flex-1">
            <h2 className="text-xl font-semibold">
              {utente.nome} {utente.cognome}
            </h2>
            {utente.callsign && <p className="text-sm text-nvg">&quot;{utente.callsign}&quot;</p>}
            {utente.frase && (
              <p className="mt-2 border-l-2 border-nvg/40 pl-2 text-sm italic text-ink/80">
                {utente.frase}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <Badge tono={tonoStato[utente.stato]}>{etichettaStato[utente.stato]}</Badge>
              {utente.ruoli.map((r) => (
                <BadgeRuolo key={r.nome} ruolo={r} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted num">
              In squadra dal {fmtDate(utente.createdAt)}
            </p>
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <p className="titolo-sezione mb-3">Contatti</p>
          <AzioniContatto
            telefono={utente.telefono}
            email={utente.email}
            nome={utente.nome}
          />
        </div>
      </div>

      <StatistichePersona
        righe={quadro.righe}
        svolteTotali={quadro.svolteTotali}
        stagione={quadro.stagione}
      />

      {/* Le presenze le dice gia' il riquadro qui sopra: ripeterle sotto con
          un conto fatto in un altro modo era il modo piu' sicuro di far
          litigare due numeri sulla stessa pagina. */}
      <div className="mb-6">
        <Statistica
          etichetta="Adesioni"
          valore={adesioni}
          dettaglio="giornate a cui ha detto sì"
        />
      </div>

      <h2 className="titolo-sezione mb-3">Ultime attività</h2>
      {partecipazioni.length === 0 ? (
        <Vuoto testo="Non ha ancora risposto a nessuna attività." />
      ) : (
        <div className="space-y-2">
          {partecipazioni.slice(0, 10).map((r, i) => (
            <div
              key={i}
              className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-2.5"
            >
              <div className="min-w-0">
                <p className="break-words text-sm">{r.event.titolo}</p>
                <p className="text-xs text-muted num">
                  {r.event.tipo?.nome ?? 'Senza tipologia'} · {fmtDate(r.event.inizio)}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                {r.presente !== null && (
                  <Badge tono={r.presente ? 'ok' : 'neutro'}>
                    {r.presente ? 'presente' : 'assente'}
                  </Badge>
                )}
                <Badge
                  tono={r.status === 'PRESENTE' ? 'ok' : r.status === 'FORSE' ? 'warn' : 'danger'}
                >
                  {umanizza(r.status)}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
