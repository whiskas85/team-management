import { linkVedi } from '@/lib/vedi';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime, fmtEuro, nomeCompleto } from '@/lib/format';
import { ETICHETTA_TAPPA, avanzamento, includePratica, verificaPratica } from '@/lib/rinnovi';
import { Badge, Intestazione } from '@/components/ui';
import { BadgeQuota, ContoQuote } from '@/components/QuotePratica';
import { AzioneBottone } from '@/components/AzioneBottone';
import { rimandaPratica } from '@/actions/rinnovi';

export const dynamic = 'force-dynamic';

const COSA: Record<string, string> = {
  INVIATA: 'Richiesta inviata',
  AVVISO: 'Avviso',
  ACCETTATA: 'Iscrizione accettata',
  RIFIUTATA: 'Iscrizione rifiutata',
  DATI: 'Dati personali',
  LETTURA: 'Testo da leggere',
  FIRMA: 'Documento',
  INOLTRO: 'Inoltro dei documenti',
  COMPLETATA: 'Iscrizione completata',
  QUOTA: 'Quota',
  ORDINE: 'Merchandising ordinato',
};

/**
 * Una pratica, per chi gestisce le iscrizioni: a che punto è e, soprattutto,
 * la cronologia con data e ora di ogni passaggio — l'invio, l'accettazione, i
 * dati, ogni testo, ogni firma, le quote (create, segnalate, pagate),
 * l'inoltro, il completamento.
 */
export default async function PraticaGestionePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermesso('nuovi.iscrizioni');
  const { id } = await params;
  await verificaPratica(id).catch(() => null);
  const pr = await prisma.praticaIscrizione.findUnique({
    where: { id },
    include: {
      ...includePratica,
      user: { select: { id: true, nome: true, cognome: true, callsign: true, email: true } },
      eventi: { orderBy: { quando: 'asc' } },
    },
  });
  if (!pr) notFound();
  const a = avanzamento(pr);

  // chi ha fatto cosa: i nomi delle persone nella cronologia
  const chi = await prisma.user.findMany({
    where: { id: { in: [...new Set(pr.eventi.map((e) => e.chiId).filter(Boolean) as string[])] } },
    select: { id: true, nome: true, cognome: true, callsign: true },
  });
  const nomeDi = new Map(chi.map((u) => [u.id, nomeCompleto(u)]));

  // le quote hanno le loro date: si mettono in fila con il resto
  const quote = await prisma.payment.findMany({
    where: { praticaId: pr.id },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      descrizione: true,
      importo: true,
      pagato: true,
      status: true,
      createdAt: true,
      dichiaratoIl: true,
      pagatoIl: true,
      cassa: { select: { nome: true } },
    },
  });
  type Riga = { quando: Date; cosa: string; dettaglio: string | null; chi: string | null };
  const righe: Riga[] = [
    ...pr.eventi.map((e) => ({
      quando: e.quando,
      cosa: COSA[e.cosa] ?? e.cosa,
      dettaglio: e.dettaglio,
      chi: e.chiId ? (nomeDi.get(e.chiId) ?? null) : null,
    })),
    ...quote.flatMap((q) => [
      {
        quando: q.createdAt,
        cosa: COSA.QUOTA,
        dettaglio: `Da pagare: ${q.descrizione} · ${fmtEuro(Number(q.importo))}`,
        chi: null,
      },
      ...(q.dichiaratoIl
        ? [
            {
              quando: q.dichiaratoIl,
              cosa: COSA.QUOTA,
              dettaglio: `Segnalata pagata: ${q.descrizione}`,
              chi: nomeCompleto(pr.user),
            },
          ]
        : []),
      ...(q.pagatoIl && (q.status === 'PAGATO' || q.status === 'NON_GESTITO')
        ? [
            {
              quando: q.pagatoIl,
              cosa: COSA.QUOTA,
              dettaglio: `Pagata, confermata dalla cassa: ${q.descrizione}`,
              chi: null,
            },
          ]
        : []),
    ]),
  ].sort((x, y) => x.quando.getTime() - y.quando.getTime());

  const documenti = pr.modello.passi.filter((p) => p.tipo === 'FIRMA');

  return (
    <>
      <Link
        href="/admin/rinnovi?scheda=corso"
        className="mb-4 inline-block text-xs text-muted hover:text-nvg"
      >
        ← Rinnovi e iscrizioni
      </Link>
      <Intestazione
        titolo={nomeCompleto(pr.user)}
        sottotitolo={`${pr.modello.nome} · ${pr.stagione.nome} · ${pr.user.email}`}
        etichette={
          <>
            <Badge
              tono={pr.stato === 'COMPLETATA' ? 'ok' : pr.stato === 'RIFIUTATA' ? 'danger' : 'warn'}
            >
              {pr.stato === 'COMPLETATA'
                ? 'Completata'
                : pr.stato === 'RIFIUTATA'
                  ? 'Rifiutata'
                  : ETICHETTA_TAPPA[a.tappa]}
            </Badge>
            <span className="num text-xs text-muted">{a.percento}%</span>
          </>
        }
      />

      {pr.stato === 'RIFIUTATA' && (
        <div className="card mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Ha rifiutato il {fmtDateTime(pr.rifiutataIl)}
            {pr.motivoRifiuto && <span className="text-muted"> · «{pr.motivoRifiuto}»</span>}.
          </p>
          <AzioneBottone
            azione={rimandaPratica}
            valori={{ id: pr.id }}
            conferma="Rimandare l’iscrizione? La ritroverà da accettare, e le arriva la notifica."
            icona="invita"
            className="btn-primary btn-sm"
          >
            Rimanda l’iscrizione
          </AzioneBottone>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="card">
          <p className="titolo-sezione">Cronologia</p>
          <p className="mt-0.5 text-[11px] text-muted">Ogni passaggio, con data e ora.</p>
          <ol className="mt-3 space-y-0">
            {righe.map((r, i) => (
              <li key={i} className="relative flex gap-3 pb-4 pl-1">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-nvg" />
                {i < righe.length - 1 && (
                  <span className="absolute left-[8px] top-4 h-full w-px bg-line" aria-hidden />
                )}
                <div className="min-w-0">
                  <p className="num text-[11px] text-muted">{fmtDateTime(r.quando)}</p>
                  <p className="text-sm">
                    <span className="font-medium">{r.cosa}</span>
                    {r.dettaglio && <span className="text-muted"> · {r.dettaglio}</span>}
                  </p>
                  {r.chi && <p className="text-[11px] text-muted">da {r.chi}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <div className="card">
            <p className="titolo-sezione">Documenti</p>
            {documenti.length === 0 ? (
              <p className="mt-2 text-sm text-muted">Nessun documento da firmare.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {documenti.map((p) => {
                  const r = pr.risposte.find((x) => x.passoId === p.id);
                  return (
                    <li key={p.id} className="py-2 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate">{p.titolo}</span>
                        {r?.filePath ? (
                          <a
                            href={linkVedi(`/api/rinnovi/${pr.id}/${p.id}?firmato=1`, p.titolo)}
                            className="shrink-0 text-xs text-nvg underline underline-offset-2"
                          >
                            Apri
                          </a>
                        ) : (
                          <Badge>{r ? 'Non firmato' : 'Da firmare'}</Badge>
                        )}
                      </div>
                      {r?.filePath && (
                        <p className="text-[11px] text-muted">
                          {r.modo === 'DITO' ? 'Firmato col dito' : 'Caricato firmato su carta'} il{' '}
                          {fmtDateTime(r.fattoIl)}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {pr.inoltrataIl && (
              <p className="mt-2 text-[11px] text-muted">
                Inoltrati il {fmtDateTime(pr.inoltrataIl)}.
              </p>
            )}
            {pr.erroreInoltro && !pr.inoltrataIl && (
              <p className="mt-2 text-[11px] text-danger">
                Inoltro non partito: {pr.erroreInoltro}
              </p>
            )}
          </div>

          <div className="card">
            <p className="titolo-sezione">Quote</p>
            {quote.some((q) => q.status !== 'ANNULLATO') && (
              <p className="mt-0.5 text-[11px] text-muted">
                <ContoQuote quote={quote} />
              </p>
            )}
            {quote.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                {pr.stato === 'INVIATA' ? 'Nascono quando accetta.' : 'Niente da pagare.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {quote.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block">{q.descrizione}</span>
                      <span className="block text-[11px] text-muted">
                        {q.cassa?.nome ?? 'Cassa del club'}
                        {q.pagatoIl &&
                          q.status === 'PAGATO' &&
                          ` · pagata il ${fmtDateTime(q.pagatoIl)}`}
                        {q.status === 'PARZIALE' && ` · pagati ${fmtEuro(Number(q.pagato))}`}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="num">{fmtEuro(Number(q.importo))}</span>
                      <BadgeQuota quota={q} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
