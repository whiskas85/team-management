import { linkVedi } from '@/lib/vedi';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { mandaIscrizioni, puo, vedeIscrizioni } from '@/lib/permessi';
import { prisma } from '@/lib/db';
import {
  fmtDate,
  fmtDateTime,
  fmtEuro,
  inputDate,
  inputDateTime,
  nomeCompleto,
} from '@/lib/format';
import { gruppiDi } from '@/lib/rinnovi-invio';
import { BottoneElimina } from '@/components/CardRiga';
import {
  ETICHETTA_TAPPA,
  avanzamento,
  contaQuote,
  importoVoce,
  includePratica,
  stagioneIscrizioni,
  verificaPratica,
} from '@/lib/rinnovi';
import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { BottoneModale } from '@/components/Modale';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { AzioneBottone } from '@/components/AzioneBottone';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { InvioPratiche, type Candidato } from '@/components/InvioPratiche';
import { SceltaAnno } from '@/components/SceltaAnno';
import { ContoQuote, ElencoQuote, RiepilogoQuote } from '@/components/QuotePratica';
import {
  impostaAnnoIscrizioni,
  duplicaModello,
  eliminaInvioProgrammato,
  mandaOraInvio,
  rimandaPratica,
  salvaModello,
  togliPratica,
} from '@/actions/rinnovi';

export const dynamic = 'force-dynamic';

const SCHEDE = [
  { chiave: 'invia', titolo: 'Invia' },
  { chiave: 'corso', titolo: 'In corso' },
  { chiave: 'completate', titolo: 'Completate' },
  { chiave: 'modelli', titolo: 'Modelli' },
] as const;
type Scheda = (typeof SCHEDE)[number]['chiave'];

/**
 * Rinnovi e iscrizioni: tutto in una pagina, per chi li gestisce.
 *
 * In cima l'anno a cui si riferiscono (si sceglie una volta, vale per tutti).
 * Poi le schede: **Invia** (la squadra già spuntata, i nuovi da scegliere,
 * ordinati per giocate), **In corso** (a che punto è ognuno, con la barra),
 * **Completate** (chi ha finito: è in squadra), **Modelli** (iscrizione
 * nuovi, reiscrizione tesserati… con dati, letture, firme, quota, inoltro).
 *
 * Chi ha solo il permesso di vedere trova In corso e Completate, senza pulsanti
 * né documenti firmati; chi può anche mandare ha in più la scheda Invia.
 */
export default async function RinnoviPage({
  searchParams,
}: {
  searchParams: Promise<{ scheda?: string; modello?: string }>;
}) {
  const me = await requirePermesso(vedeIscrizioni);
  const gestisce = puo(me, 'nuovi.iscrizioni');
  const schede = SCHEDE.filter((s) =>
    s.chiave === 'modelli' ? gestisce : s.chiave === 'invia' ? mandaIscrizioni(me) : true,
  );
  const sp = await searchParams;
  const stagione = await stagioneIscrizioni();
  const [stagioni, modelli, pratiche0] = await Promise.all([
    prisma.stagione.findMany({
      orderBy: { inizio: 'desc' },
      select: { id: true, nome: true, chiusa: true },
    }),
    prisma.modelloIscrizione.findMany({
      orderBy: [{ attivo: 'desc' }, { ordine: 'asc' }],
      include: {
        _count: { select: { passi: true, pratiche: true } },
        quote: { include: { tariffa: true } },
      },
    }),
    prisma.praticaIscrizione.findMany({
      where: { stagioneId: stagione.id },
      include: {
        ...includePratica,
        user: { select: { id: true, nome: true, cognome: true, callsign: true } },
      },
    }),
  ]);

  // le pratiche che hanno tutto ma aspettavano la cassa: si chiudono adesso
  let pratiche = pratiche0;
  const daChiudere = pratiche.filter((p) => avanzamento(p).completabile);
  if (daChiudere.length) {
    for (const p of daChiudere) await verificaPratica(p.id);
    pratiche = await prisma.praticaIscrizione.findMany({
      where: { stagioneId: stagione.id },
      include: {
        ...includePratica,
        user: { select: { id: true, nome: true, cognome: true, callsign: true } },
      },
    });
  }

  // un modello solo, se scelto in alto: le pratiche di quel tipo
  const modelloScelto = modelli.find((m) => m.id === sp.modello) ?? null;
  const tutteConStato = pratiche.map((p) => ({ p, a: avanzamento(p) }));
  const conStato = modelloScelto
    ? tutteConStato.filter(({ p }) => p.modelloId === modelloScelto.id)
    : tutteConStato;
  // quante pratiche per modello, per i filtri
  const perModello = modelli
    .map((m) => ({ m, n: tutteConStato.filter(({ p }) => p.modelloId === m.id).length }))
    .filter((x) => x.n > 0);
  const inCorso = conStato
    .filter(({ p }) => p.stato === 'INVIATA' || p.stato === 'ACCETTATA')
    .sort(
      (x, y) => y.a.percento - x.a.percento || x.p.user.cognome.localeCompare(y.p.user.cognome),
    );
  const completate = conStato
    .filter(({ p }) => p.stato === 'COMPLETATA')
    .sort((x, y) => (y.p.completataIl?.getTime() ?? 0) - (x.p.completataIl?.getTime() ?? 0));
  const rifiutate = conStato.filter(({ p }) => p.stato === 'RIFIUTATA');

  const scheda: Scheda = schede.some((s) => s.chiave === sp.scheda)
    ? (sp.scheda as Scheda)
    : gestisce && modelli.length === 0
      ? 'modelli'
      : schede[0].chiave;

  return (
    <>
      <Intestazione
        titolo="Rinnovi e iscrizioni"
        sottotitolo={`Anno ${stagione.nome} · ${inCorso.length} in corso · ${completate.length} completate`}
        azioni={
          gestisce && (
            <BottoneModale
              etichetta="Cambia anno"
              icona="calendario"
              titolo="L’anno delle iscrizioni"
              className="btn-ghost btn-sm"
            >
              <FormAzione azione={impostaAnnoIscrizioni}>
                <p className="text-xs text-muted">
                  Tutte le iscrizioni e i rinnovi che mandi valgono per questo anno: chi completa
                  entra in squadra lì.
                </p>
                <SceltaAnno
                  stagioni={stagioni.map((s) => ({
                    id: s.id,
                    nome: s.nome + (s.chiusa ? ' (chiusa)' : ''),
                  }))}
                  attuale={stagione.id}
                  proposta={proponiAnno(stagione.nome)}
                  inizio={inputDate(new Date(stagione.fine.getTime() + 86_400_000))}
                />
                <PiedeFinestra>
                  <Invia icona="salva">Salva</Invia>
                </PiedeFinestra>
              </FormAzione>
            </BottoneModale>
          )
        }
      />

      <div
        role="tablist"
        className="-mx-1 mb-4 flex gap-1 overflow-x-auto border-b border-line px-1 [scrollbar-width:none]"
      >
        {schede.map((s) => (
          <Link
            key={s.chiave}
            href={`/admin/rinnovi?scheda=${s.chiave}`}
            role="tab"
            aria-selected={s.chiave === scheda}
            scroll={false}
            className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
              s.chiave === scheda
                ? 'border-nvg font-medium text-nvg'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {s.titolo}
            {s.chiave === 'corso' && inCorso.length > 0 && (
              <span className="num ml-1.5 text-xs text-warn">{inCorso.length}</span>
            )}
            {s.chiave === 'completate' && completate.length > 0 && (
              <span className="num ml-1.5 text-xs text-muted">{completate.length}</span>
            )}
          </Link>
        ))}
      </div>

      {/* il tipo di modello: filtro sulle pratiche in corso, completate e rifiutate */}
      {(scheda === 'corso' || scheda === 'completate') && perModello.length > 1 && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-muted">Modello:</span>
          <Link
            href={`/admin/rinnovi?scheda=${scheda}`}
            scroll={false}
            className={`rounded-full border px-3 py-1 text-xs ${
              !modelloScelto
                ? 'border-nvg bg-nvg/15 text-nvg'
                : 'border-line text-muted hover:text-ink'
            }`}
          >
            Tutti · {tutteConStato.length}
          </Link>
          {perModello.map(({ m, n }) => (
            <Link
              key={m.id}
              href={`/admin/rinnovi?scheda=${scheda}&modello=${m.id}`}
              scroll={false}
              className={`rounded-full border px-3 py-1 text-xs ${
                modelloScelto?.id === m.id
                  ? 'border-nvg bg-nvg/15 text-nvg'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              {m.nome} · {n}
            </Link>
          ))}
        </div>
      )}

      {/* quante quote e quali: su tutte le pratiche accettate, in corso e completate */}
      {(scheda === 'corso' || scheda === 'completate') && (
        <RiepilogoQuote
          pratiche={conStato
            .filter(({ p }) => p.stato === 'ACCETTATA' || p.stato === 'COMPLETATA')
            .map(({ p }) => ({ quote: p.quote, anno: p.stagione.nome }))}
        />
      )}

      {scheda === 'invia' && (
        <SchedaInvia
          stagioneId={stagione.id}
          gestisce={gestisce}
          anno={stagione.nome}
          modelli={modelli
            .filter((m) => m.attivo)
            .map((m) => ({ id: m.id, nome: m.nome, tipo: m.tipo }))}
          gia={new Set(pratiche.map((p) => p.userId))}
        />
      )}

      {scheda === 'corso' && (
        <div className="space-y-4">
          <div className="card">
            <p className="titolo-sezione">In corso</p>
            <p className="mt-0.5 text-[11px] text-muted">
              Ordinate per avanzamento: chi finisce passa nelle completate.
            </p>
            {inCorso.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Nessuna pratica in corso.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {inCorso.map(({ p, a }) => (
                  <li key={p.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          <ChiPratica p={p} apri={gestisce} />
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                          <Badge tono={p.modello.tipo === 'ISCRIZIONE' ? 'info' : 'neutro'}>
                            {p.modello.nome}
                          </Badge>
                          <span>
                            {ETICHETTA_TAPPA[a.tappa]}
                            {a.dichiarato && ' · dice di aver pagato'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="num text-xs text-muted">{a.percento}%</span>
                        {gestisce && (
                          <AzioneBottone
                            azione={togliPratica}
                            valori={{ id: p.id }}
                            conferma={`Togliere la pratica di ${p.user.nome}? Non la vedrà più.`}
                            icona="elimina"
                            className="btn-ghost btn-sm"
                          >
                            Togli
                          </AzioneBottone>
                        )}
                      </div>
                    </div>
                    <Barra percento={a.percento} />
                    <Dettagli p={p} a={a} gestisce={gestisce} />
                    {p.stato !== 'INVIATA' && (
                      <div className="mt-2">
                        <ElencoQuote quote={p.quote} anno={p.stagione.nome} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {gestisce && rifiutate.length > 0 && (
            <div className="card">
              <p className="titolo-sezione">Rifiutate</p>
              <ul className="mt-2 divide-y divide-line">
                {rifiutate.map(({ p }) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                  >
                    <span>
                      <Link
                        href={`/admin/rinnovi/pratiche/${p.id}`}
                        className="hover:text-nvg hover:underline"
                      >
                        {nomeCompleto(p.user)}
                      </Link>
                      <span className="block text-[11px] text-muted">
                        {p.modello.nome} · il {fmtDate(p.rifiutataIl)}
                        {p.motivoRifiuto && ` · «${p.motivoRifiuto}»`}
                      </span>
                    </span>
                    <span className="flex gap-2">
                      <AzioneBottone
                        azione={togliPratica}
                        valori={{ id: p.id }}
                        conferma={`Togliere la pratica di ${p.user.nome}?`}
                        icona="elimina"
                        className="btn-ghost btn-sm"
                      >
                        Togli
                      </AzioneBottone>
                      <AzioneBottone
                        azione={rimandaPratica}
                        valori={{ id: p.id }}
                        conferma={`Rimandare l’iscrizione a ${p.user.nome}? La ritroverà da accettare.`}
                        icona="invita"
                        className="btn-primary btn-sm"
                      >
                        Rimanda
                      </AzioneBottone>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {scheda === 'completate' && (
        <div className="card">
          <p className="titolo-sezione">Completate</p>
          <p className="mt-0.5 text-[11px] text-muted">In squadra per il {stagione.nome}.</p>
          {completate.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Ancora nessuna.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                    <th className="py-2 pr-3 font-medium">Chi</th>
                    <th className="py-2 pr-3 font-medium">Modello</th>
                    <th className="py-2 pr-3 font-medium">Completata</th>
                    <th className="py-2 pr-3 font-medium">Quote</th>
                    {gestisce && <th className="py-2 font-medium">Documenti</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {completate.map(({ p, a }) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3">
                        <ChiPratica p={p} apri={gestisce} />
                      </td>
                      <td className="py-2 pr-3 text-muted">{p.modello.nome}</td>
                      <td className="num py-2 pr-3">{fmtDate(p.completataIl)}</td>
                      <td className="py-2 pr-3">
                        {a.quota > 0 ? (
                          <>
                            <span className="mb-1 block whitespace-nowrap text-xs">
                              <ContoQuote quote={p.quote} />
                            </span>
                            <ElencoQuote quote={p.quote} anno={p.stagione.nome} />
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      {gestisce && (
                        <td className="py-2">
                          <Documenti p={p} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {scheda === 'modelli' && (
        <div className="card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="titolo-sezione">Modelli</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {modelli.length === 0
                  ? 'Prima di mandare le iscrizioni, prepara almeno un modello.'
                  : `${modelli.filter((m) => m.attivo).length} attivi: iscrizione nuovi, reiscrizione tesserati…`}
              </p>
            </div>
            <BottoneModale
              etichetta="Nuovo modello"
              icona="aggiungi"
              titolo="Nuovo modello"
              className="btn-primary btn-sm"
            >
              <FormAzione azione={salvaModello}>
                <Campo label="Nome *">
                  <input
                    name="nome"
                    required
                    className="input"
                    placeholder="es. Reiscrizione tesserati"
                  />
                </Campo>
                <Campo label="Per chi">
                  <select name="tipo" className="input" defaultValue="REISCRIZIONE">
                    <option value="REISCRIZIONE">Chi è già in squadra (reiscrizione)</option>
                    <option value="ISCRIZIONE">I nuovi (prima iscrizione)</option>
                  </select>
                </Campo>
                <input type="hidden" name="campi_di_serie" value="1" />
                <p className="text-xs text-muted">
                  Poi aggiungi i dati da chiedere, i testi da accettare, i documenti da firmare, la
                  quota e l’inoltro.
                </p>
                <PiedeFinestra>
                  <Invia icona="salva">Crea</Invia>
                </PiedeFinestra>
              </FormAzione>
            </BottoneModale>
          </div>
          {modelli.length === 0 ? (
            <div className="mt-4">
              <Vuoto testo="Nessun modello ancora." />
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {modelli.map((m) => (
                <li key={m.id} className="flex items-center gap-2">
                  <Link
                    href={`/admin/rinnovi/modelli/${m.id}`}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 py-3 hover:text-nvg"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{m.nome}</span>
                      <span className="block text-[11px] text-muted">
                        {m.tipo === 'ISCRIZIONE' ? 'Nuovi' : 'Squadra'} · {m._count.passi}{' '}
                        {m._count.passi === 1 ? 'passo' : 'passi'}
                        {m.quote.length > 0
                          ? ` · ${fmtEuro(m.quote.reduce((t, v) => t + importoVoce(v), 0))}`
                          : ' · senza quota'}
                        {m._count.pratiche > 0 && ` · ${m._count.pratiche} pratiche`}
                      </span>
                    </span>
                    {!m.attivo && <Badge>Disattivato</Badge>}
                  </Link>
                  <AzioneBottone
                    azione={duplicaModello}
                    valori={{ id: m.id }}
                    icona="duplica"
                    className="btn-ghost btn-sm shrink-0"
                  >
                    Duplica
                  </AzioneBottone>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

/** «2026/2027» → «2027/2028»; «2026» → «2027». */
function proponiAnno(nome: string) {
  const m = nome.match(/^(\d{4})(?:\/(\d{4}))?$/);
  if (!m) return '';
  return m[2] ? `${Number(m[1]) + 1}/${Number(m[2]) + 1}` : String(Number(m[1]) + 1);
}

function Barra({ percento }: { percento: number }) {
  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface2" aria-hidden>
      <div
        className="h-full rounded-full bg-nvg transition-all"
        style={{ width: `${percento}%` }}
      />
    </div>
  );
}

/** Il nome: per chi gestisce apre la pratica, con cronologia e documenti. */
function ChiPratica({
  p,
  apri,
}: {
  p: { id: string; user: Parameters<typeof nomeCompleto>[0] };
  apri: boolean;
}) {
  if (!apri) return <>{nomeCompleto(p.user)}</>;
  return (
    <Link href={`/admin/rinnovi/pratiche/${p.id}`} className="hover:text-nvg hover:underline">
      {nomeCompleto(p.user)}
    </Link>
  );
}

function Dettagli({
  p,
  a,
  gestisce,
}: {
  p: Parameters<typeof avanzamento>[0] & { id: string };
  a: ReturnType<typeof avanzamento>;
  /** I documenti firmati e gli intoppi dell'inoltro li vede solo chi gestisce. */
  gestisce: boolean;
}) {
  const conto = contaQuote(p.quote);
  const voce = (fatto: boolean, testo: string) => (
    <span className={fatto ? 'text-nvg' : 'text-muted'}>
      {fatto ? '✓' : '○'} {testo}
    </span>
  );
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
      {voce(p.stato !== 'INVIATA', 'accettata')}
      {voce(a.dati, 'dati')}
      {a.letture.totale > 0 &&
        voce(
          a.letture.fatte === a.letture.totale,
          `letture ${a.letture.fatte}/${a.letture.totale}`,
        )}
      {a.firme.totale > 0 &&
        voce(a.firme.fatte === a.firme.totale, `documenti ${a.firme.fatte}/${a.firme.totale}`)}
      {a.quota > 0 &&
        voce(
          a.pagato,
          p.stato === 'INVIATA'
            ? `quota ${fmtEuro(a.quota)}`
            : `quote ${conto.pagate}/${conto.totale} · ${fmtEuro(conto.incassato)} su ${fmtEuro(conto.importo)}`,
        )}
      {p.inoltrataIl && <span className="text-muted">inoltrati il {fmtDate(p.inoltrataIl)}</span>}
      {gestisce && p.erroreInoltro && (
        <span className="text-danger">inoltro non partito: {p.erroreInoltro}</span>
      )}
      {gestisce && <Documenti p={p} senzaTrattino />}
    </div>
  );
}

function Documenti({
  p,
  senzaTrattino = false,
}: {
  p: Parameters<typeof avanzamento>[0] & { id: string };
  senzaTrattino?: boolean;
}) {
  const firmati = p.modello.passi.filter(
    (x) => x.tipo === 'FIRMA' && p.risposte.some((r) => r.passoId === x.id && r.filePath),
  );
  if (firmati.length === 0)
    return senzaTrattino ? null : <span className="text-[11px] text-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-2">
      {firmati.map((x) => (
        <a
          key={x.id}
          href={linkVedi(`/api/rinnovi/${p.id}/${x.id}?firmato=1`, x.titolo)}
          className="text-[11px] text-nvg underline underline-offset-2"
        >
          {x.titolo}
        </a>
      ))}
    </span>
  );
}

// ------------------------------------------------------------------ invio

async function SchedaInvia({
  gestisce,
  stagioneId,
  anno,
  modelli,
  gia,
}: {
  gestisce: boolean;
  stagioneId: string;
  anno: string;
  modelli: { id: string; nome: string; tipo: 'ISCRIZIONE' | 'REISCRIZIONE' }[];
  gia: Set<string>;
}) {
  if (modelli.length === 0)
    return (
      <Vuoto
        testo="Per mandare le iscrizioni serve almeno un modello attivo."
        azione={
          gestisce && (
            <Link href="/admin/rinnovi?scheda=modelli" className="btn-primary btn-sm">
              Prepara un modello
            </Link>
          )
        }
      />
    );
  void stagioneId;
  const persone = await prisma.user.findMany({
    where: {
      stato: {
        in: ['SQUADRA', 'DA_RICONFERMARE', 'NUOVO', 'ATTESA_COMPILAZIONE', 'ATTESA_ACCETTAZIONE'],
      },
    },
    select: { id: true, nome: true, cognome: true, callsign: true, stato: true, email: true },
  });
  // le giocate: le attività passate (non annullate) in cui c'era
  const giocate = await prisma.eventRsvp.groupBy({
    by: ['userId'],
    where: {
      status: 'PRESENTE',
      userId: { in: persone.map((p) => p.id) },
      event: { inizio: { lt: new Date() }, status: { not: 'ANNULLATA' } },
    },
    _count: { _all: true },
  });
  const quante = new Map(giocate.map((g) => [g.userId, g._count._all]));

  // gli invii programmati che non sono ancora partiti, dal più vicino
  const invii = (
    await prisma.invioIscrizioni.findMany({
      where: { inviatoIl: null },
      orderBy: { quando: 'asc' },
    })
  ).map((i) => ({ ...i, gruppi: gruppiDi(i.gruppi) }));
  const nomeDi = new Map(persone.map((p) => [p.id, nomeCompleto(p)]));
  const nomeModello = new Map(modelli.map((m) => [m.id, m.nome]));

  // chi è già in un invio programmato (tolto quello che si sta cambiando)
  const programmati = (escludi?: string) => {
    const m = new Map<string, string>();
    for (const i of invii)
      if (i.id !== escludi)
        for (const g of i.gruppi)
          for (const u of g.persone) if (!m.has(u)) m.set(u, fmtDateTime(i.quando));
    return m;
  };
  const candidati = (escludi?: string) => {
    const prog = programmati(escludi);
    const candidato = (p: (typeof persone)[number]): Candidato => ({
      id: p.id,
      nome: nomeCompleto(p),
      // l'email la vede chi gestisce: a chi manda e basta serve sapere chi è
      sotto: p.stato === 'DA_RICONFERMARE' ? 'Da riconfermare' : gestisce ? p.email : '',
      giocate: quante.get(p.id) ?? 0,
      gia: gia.has(p.id),
      programmato: prog.get(p.id) ?? null,
    });
    return {
      squadra: persone
        .filter((p) => p.stato === 'SQUADRA' || p.stato === 'DA_RICONFERMARE')
        .map(candidato)
        .sort((a, b) => a.nome.localeCompare(b.nome)),
      nuovi: persone
        .filter((p) => p.stato !== 'SQUADRA' && p.stato !== 'DA_RICONFERMARE')
        .map(candidato)
        .sort((a, b) => b.giocate - a.giocate || a.nome.localeCompare(b.nome)),
    };
  };
  const tutti = candidati();
  const minimo = inputDateTime(new Date());
  const personeInvii = invii.reduce(
    (t, i) => t + i.gruppi.reduce((u, g) => u + g.persone.length, 0),
    0,
  );

  return (
    <div className="space-y-4">
      {invii.length > 0 && (
        <div className="card">
          <p className="titolo-sezione">Invii programmati</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {invii.length} {invii.length === 1 ? 'invio' : 'invii'} · {personeInvii}{' '}
            {personeInvii === 1 ? 'persona' : 'persone'}: partono da soli all’ora scelta. Chi nel
            frattempo ha già la pratica non la riceve due volte.
          </p>
          <ul className="mt-3 divide-y divide-line">
            {invii.map((i) => {
              const quanti = i.gruppi.reduce((t, g) => t + g.persone.length, 0);
              // i due gruppi del modulo: la squadra e i nuovi, ognuno col suo modello
              const sq = i.gruppi.find((g) => g.gruppo === 'squadra');
              const nu = i.gruppi.find((g) => g.gruppo === 'nuovi');
              const c = candidati(i.id);
              return (
                <li key={i.id} className="py-3">
                  {/* in alto a destra togli e matita, in basso a destra «Manda ora»:
                      sempre allo stesso posto, qualunque sia la lunghezza dei nomi */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{fmtDateTime(i.quando)}</p>
                      <p className="text-xs text-muted">
                        {quanti} {quanti === 1 ? 'persona' : 'persone'} ·{' '}
                        {i.gruppi
                          .map(
                            (g) =>
                              `${nomeModello.get(g.modelloId) ?? 'modello tolto'} (${g.persone.length})`,
                          )
                          .join(' · ')}
                      </p>
                      <p className="mt-1 text-[11px] text-muted">
                        {i.gruppi
                          .flatMap((g) => g.persone)
                          .map((u) => nomeDi.get(u) ?? 'uscito dal gestionale')
                          .join(', ')}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <BottoneElimina
                        azione={eliminaInvioProgrammato}
                        valori={{ id: i.id }}
                        etichetta={`Togli l’invio del ${fmtDateTime(i.quando)}`}
                        conferma="Togliere questo invio programmato? Le pratiche non partiranno."
                      />
                      <BottoneModale
                        etichetta="Modifica"
                        icona="modifica"
                        titolo={`Invio del ${fmtDateTime(i.quando)}`}
                        className="btn-ghost btn-sm"
                        larga="molto"
                      >
                        <InvioPratiche
                          squadra={c.squadra}
                          nuovi={c.nuovi}
                          modelli={modelli}
                          anno={anno}
                          minimo={minimo}
                          modifica={{
                            id: i.id,
                            quando: inputDateTime(i.quando),
                            squadra: sq?.persone ?? [],
                            nuovi: nu?.persone ?? [],
                            modelloSquadra: sq?.modelloId,
                            modelloNuovi: nu?.modelloId,
                          }}
                        />
                      </BottoneModale>
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <AzioneBottone
                      azione={mandaOraInvio}
                      valori={{ id: i.id }}
                      icona="invita"
                      className="btn-primary btn-sm"
                      conferma={`Mandare adesso le ${quanti} pratiche, invece del ${fmtDateTime(i.quando)}?`}
                    >
                      Manda ora
                    </AzioneBottone>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="card">
        <p className="titolo-sezione">Manda le iscrizioni del {anno}</p>
        <p className="mb-4 mt-0.5 text-[11px] text-muted">
          Ognuno la trova nel riquadro d’oro della sua pagina iniziale, e gli arriva la notifica.
          Puoi mandarle adesso o programmarle per un giorno e un’ora.
        </p>
        <InvioPratiche
          // un invio programmato, cambiato o tolto: il modulo riparte pulito
          key={invii.map((i) => i.id).join()}
          squadra={tutti.squadra}
          nuovi={tutti.nuovi}
          modelli={modelli}
          anno={anno}
          minimo={minimo}
        />
      </div>
    </div>
  );
}
