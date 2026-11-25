import { Persona } from '@/components/Persona';
import { Fragment } from 'react';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { fmtDate, fmtDateTime } from '@/lib/format';
import {
  ETICHETTA_ASSICURAZIONE,
  SCORTA_POLIZZE,
  TONO_ASSICURAZIONE,
  attivitaDaCoprire,
  etichettaGiorno,
} from '@/lib/assicurazione';
import { Avatar, Badge, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { BottoneModale } from '@/components/Modale';
import { FormGiornaliera } from '@/components/FormGiornaliera';
import { GiacenzaPolizze } from '@/components/GiacenzaPolizze';
import { PolizzeAutomatiche } from '@/components/PolizzeAutomatiche';
import { PolizzeEvento } from '@/components/PolizzeEvento';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Le polizze da fare, attività per attività.
 *
 * Chi amministra ha una domanda sola, il giovedì sera: **chi viene domenica
 * senza tessera, e posso coprirlo?** Per rispondere, prima, bisognava aprire
 * il calendario, entrare in ogni attività, scorrere l'elenco dei partecipanti
 * e ricostruire a mente chi fosse ospite, chi già coperto, chi in regola con
 * la quota. Qui è tutto in una schermata, e le attività senza ospiti non
 * compaiono nemmeno.
 *
 * Le card sono volutamente povere: niente formazione, niente adesioni, niente
 * quote in euro. Chi amministra non tiene la cassa — quella è della segreteria
 * — e di un pagamento gli serve sapere una cosa sola, se è entrato o no,
 * perché è quella a decidere se la polizza si può fare.
 */
export default async function PolizzePage() {
  await requirePermesso('assicurazioni.gestisci');

  const attivita = await attivitaDaCoprire();

  // Quante polizze brucia un'attivita': una per persona e per giorno da
  // coprire, contando solo quelli che non sono gia' assicurati.
  const daCoprire = (a: (typeof attivita)[number]) =>
    a.nuovi.reduce(
      (s, n) => s + n.giorni.filter((g) => g.serve && g.copertura !== 'ASSICURATO').length,
      0,
    );

  // la giacenza: da qui parte il conto di quante polizze restano, attività per attività
  const giacenza = await prisma.credenzialeFigt.findUnique({
    where: { id: 'figt' },
    select: { polizzeResidue: true, polizzeLetteIl: true },
  });

  // L'interruttore generale, per dire su ogni card se quell'attività si
  // assicura da sola: la regola è la stessa del lavoro automatico — l'attività
  // comanda se ha detto la sua, altrimenti segue il grande.
  const conf = await prisma.impostazioni.findUnique({
    where: { id: 'app' },
    select: { assicuraAuto: true },
  });
  const daSola = (a: (typeof attivita)[number]) => a.assicuraAuto ?? conf?.assicuraAuto ?? false;
  // un'attività di soli soci non ha niente da assicurare: tenerla in elenco
  // vorrebbe dire far scorrere dieci card vuote per trovarne una che serve
  const conOspiti = attivita.filter((a) => a.nuovi.length > 0);
  const daFare = conOspiti.reduce((t, a) => t + a.daFare, 0);
  // si contano i giorni, non le persone: uno che viene sabato e domenica ha
  // due polizze da fare, e contarlo una volta sola nasconderebbe la seconda
  const scoperti = conOspiti.reduce((t, a) => t + daCoprire(a), 0);

  // Il conto delle polizze giocata per giocata, nell'ordine in cui arrivano:
  // si parte da quelle in cassa e si scalano quelle che ogni giocata
  // brucerebbe. Dove il residuo va sotto zero, qualcuno resta scoperto.
  const inCassa = giacenza?.polizzeLetteIl ? giacenza.polizzeResidue : null;
  const conto = new Map<string, { serve: number; residuo: number | null }>();
  {
    let residuo = inCassa;
    for (const a of conOspiti) {
      const serve = daCoprire(a);
      if (serve === 0) continue;
      if (residuo !== null) residuo -= serve;
      conto.set(a.id, { serve, residuo });
    }
  }

  return (
    <>
      <Intestazione
        titolo="Polizze giornaliere"
        sottotitolo="Chi viene da fuori nelle attività in programma, e chi va coperto"
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica etichetta="Attività con ospiti" valore={conOspiti.length} />
        <Statistica
          etichetta="Ancora scoperti"
          valore={scoperti}
          tono={scoperti > 0 ? 'warn' : 'ok'}
        />
        <Statistica
          etichetta="Pronti da assicurare"
          valore={daFare}
          dettaglio="quota saldata o dichiarata, dati a posto"
          tono={daFare > 0 ? 'warn' : 'neutro'}
        />
        <GiacenzaPolizze />
      </div>

      {/* sotto i numeri, per tutta la larghezza: chi ci pensa quando nessuno
          apre il gestionale */}
      <PolizzeAutomatiche />

      <div>
        <div className="min-w-0">
          {conOspiti.length === 0 ? (
            <Vuoto testo="Nelle attività in programma non si è segnato nessuno da fuori: non c’è niente da assicurare." />
          ) : (
            // La linea del tempo delle polizze: si parte da quelle in cassa e dopo
            // ogni giocata che ne consuma c'è una tappa con quante ne restano. Le
            // giocate stanno fra una tappa e l'altra, così si legge «prima di
            // questa ne ho 5, dopo 3», e dove si va sotto zero lo si vede subito.
            <div className="relative pl-9">
              <span
                aria-hidden
                className="absolute bottom-3 left-[11px] top-3 w-0.5 rounded-full bg-line"
              />
              <TappaPolizze residuo={inCassa} lette={giacenza?.polizzeLetteIl ?? null} />
              {conOspiti.map((a) => (
                <Fragment key={a.id}>
                  <div className="card my-4">
                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-3">
                      <Link href={`/calendario/${a.id}`} className="font-medium hover:text-nvg">
                        {a.titolo}
                      </Link>
                      <span className="flex flex-wrap items-center gap-2">
                        {/* Sempre detto: la domanda è «ci penso io o no?», e la
                      risposta serve anche quando viene dall'impostazione
                      generale — lì lo si scrive, per sapere da dove viene. */}
                        <span
                          title={
                            a.assicuraAuto === null
                              ? 'Segue l’impostazione generale delle polizze automatiche'
                              : 'Scelto per questa attività'
                          }
                        >
                          {daSola(a) ? (
                            <Badge tono="ok">
                              automatiche{a.assicuraAuto === null ? ' · generale' : ''}
                            </Badge>
                          ) : (
                            <Badge tono="warn">
                              a mano{a.assicuraAuto === null ? ' · generale' : ''}
                            </Badge>
                          )}
                        </span>
                        <PolizzeEvento
                          id={a.id}
                          titolo={a.titolo}
                          valore={a.assicuraAuto}
                          generale={conf?.assicuraAuto ?? false}
                        />
                        <span className="num text-xs text-muted">
                          {fmtDateTime(a.quando)}
                          {a.dove ? ` · ${a.dove}` : ''}
                        </span>
                      </span>
                    </div>

                    <div className="space-y-2">
                      {a.nuovi.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-lg border border-line bg-surface2 px-3 py-2"
                        >
                          {/* Il nome sta in alto, intero, e va a capo se serve: è la
                        cosa che si cerca in questa pagina. Messo in riga con i
                        badge, sul telefono restava schiacciato fino a sparire. */}
                          <div className="flex items-start gap-3">
                            {/* la foto solo a chi ce l'ha: agli altri l'immagine
                          arrivava rotta al posto delle iniziali */}
                            <Persona
                              persona={{
                                id: n.id,
                                nome: '',
                                cognome: '',
                                iniziali: n.iniziali,
                                foto: !!(n.foto ? n.id : null),
                              }}
                              size="md"
                              soloAvatar
                            />
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/admin/operatori/${n.id}`}
                                className="block break-words text-sm font-medium hover:text-nvg"
                              >
                                {n.nome}
                              </Link>
                              {/* Qui ci sono solo quelli che hanno detto sì: i
                            «forse» non compaiono più, perché la polizza vale
                            per il giorno e farla a chi poi non viene è una
                            polizza buttata. */}
                              {/* dei soldi qui si dice una cosa sola: se sono entrati.
                            Quanto siano è mestiere della segreteria */}
                              <div className="mt-1 flex flex-wrap gap-1.5">
                                {/* della squadra, ma senza certificato: gioca con la
                              polizza di ripiego */}
                                {n.senzaCertificato && (
                                  <Badge tono="info">squadra · senza certificato</Badge>
                                )}
                                {!n.haQuota ? (
                                  <Badge tono="neutro">niente da pagare</Badge>
                                ) : n.pagato ? (
                                  <Badge tono="ok">quota saldata</Badge>
                                ) : n.dichiarata ? (
                                  // l'ha detto lui e manca la spunta della segreteria:
                                  // basta per coprirlo, non per dire che i soldi sono entrati
                                  <Badge tono="info">pagamento dichiarato</Badge>
                                ) : (
                                  <Badge tono="warn">quota da saldare</Badge>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Una riga per giorno: la giornaliera vale fino alle 24
                        del suo giorno, e un'attività di due giorni ne vuole
                        due. Il motivo per cui non si può si scrive una volta
                        sola, non uguale sotto ogni data. */}
                          {(() => {
                            const blocco = !n.copribile
                              ? 'incasso'
                              : !n.datiCompleti
                                ? 'dati'
                                : null;
                            const scoperto = n.giorni.some(
                              (g) => g.serve && g.copertura !== 'ASSICURATO',
                            );
                            return (
                              // sotto il nome, allineati a lui: un giorno per riga
                              <div className="mt-2 flex flex-col items-start gap-1.5 pl-11">
                                {n.giorni.map((g) => (
                                  <div key={g.giorno} className="flex flex-wrap items-center gap-2">
                                    {a.giorni.length > 1 && (
                                      <span className="num text-[11px] text-muted">
                                        {etichettaGiorno(g.giorno)}
                                      </span>
                                    )}
                                    {g.serve ? (
                                      <Badge tono={TONO_ASSICURAZIONE[g.copertura]}>
                                        {ETICHETTA_ASSICURAZIONE[g.copertura]}
                                        {g.codice ? ` · ${g.codice}` : ''}
                                      </Badge>
                                    ) : (
                                      <Badge tono="ok">tessera annuale</Badge>
                                    )}
                                    {!blocco && g.serve && g.copertura !== 'ASSICURATO' && (
                                      <BottoneModale
                                        etichetta="Assicura"
                                        icona="tessera"
                                        titolo={`Giornaliera per ${n.nome} · ${etichettaGiorno(g.giorno)}`}
                                        className="btn-ghost btn-sm"
                                      >
                                        <FormGiornaliera
                                          userId={n.id}
                                          eventId={a.id}
                                          nome={n.nome}
                                          giorno={g.giorno}
                                        />
                                      </BottoneModale>
                                    )}
                                  </div>
                                ))}
                                {scoperto &&
                                  (blocco === 'incasso' ? (
                                    // niente pulsante e il motivo scritto: un pulsante che
                                    // rifiuta sempre insegna solo a premerlo di nuovo
                                    <span className="text-[11px] text-muted">
                                      si assicura dopo l’incasso
                                    </span>
                                  ) : blocco === 'dati' ? (
                                    <Link
                                      href={`/admin/operatori/${n.id}`}
                                      className="text-[11px] text-muted hover:text-nvg"
                                    >
                                      mancano data e luogo di nascita →
                                    </Link>
                                  ) : null)}
                              </div>
                            );
                          })()}
                        </div>
                      ))}
                    </div>
                  </div>
                  {conto.has(a.id) && (
                    <TappaPolizze
                      residuo={conto.get(a.id)!.residuo}
                      serve={conto.get(a.id)!.serve}
                    />
                  )}
                </Fragment>
              ))}
            </div>
          )}

          <p className="mt-4 text-xs text-muted">
            Compaiono solo le attività{' '}
            <strong className="text-ink">rilasciate e non ancora passate</strong>, e solo chi non è
            in squadra — i soci hanno la loro annuale — più chi è in squadra ma senza certificato,
            dove la tipologia ammette la polizza di ripiego. La polizza si attiva a quota saldata —
            la spende il club e non torna indietro — e chi è già coperto da una tessera federale
            valida quel giorno non ne ha bisogno.
          </p>
        </div>
      </div>
    </>
  );
}

/**
 * Una tappa della linea delle polizze: quante ce ne sono a quel punto.
 *
 * In cima, quelle in cassa con la data in cui il portale le ha contate; dopo
 * ogni giocata, quelle che restano con accanto quante se n'è mangiate. Verde
 * sopra la scorta, rosso da lì in giù; sotto zero sono finite, e lo
 * dice il punto esclamativo con quante ne mancano.
 */
function TappaPolizze({
  residuo,
  serve,
  lette,
}: {
  /** Nullo: il portale non ha ancora detto quante sono. */
  residuo: number | null;
  /** Quante ne consuma la giocata appena sopra: manca sulla prima tappa. */
  serve?: number;
  /** Sulla prima tappa: quando il portale le ha contate. */
  lette?: Date | null;
}) {
  const finite = residuo !== null && residuo < 0;
  const tono =
    residuo === null ? 'text-muted' : residuo <= SCORTA_POLIZZE ? 'text-danger' : 'text-nvg';
  const pallino =
    residuo === null ? 'bg-muted' : residuo <= SCORTA_POLIZZE ? 'bg-danger' : 'bg-nvg';
  return (
    <div className="relative flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
      <span
        aria-hidden
        className={`absolute -left-[34px] top-1/2 h-5 w-5 -translate-y-1/2 rounded-full border-4 border-bg ${pallino}`}
      />
      {residuo === null ? (
        <span className="text-sm text-muted">
          Polizze in cassa non ancora lette dal portale: aggiornale dal riquadro «Polizze prova».
        </span>
      ) : (
        <span className={`flex items-baseline gap-1.5 ${tono}`}>
          <span className="num text-2xl font-semibold leading-none">{finite ? 0 : residuo}</span>
          <span className="text-sm">{(finite ? 0 : residuo) === 1 ? 'polizza' : 'polizze'}</span>
        </span>
      )}
      {serve !== undefined && (
        <span className="num rounded-full border border-line bg-surface2 px-2 py-0.5 text-[11px] text-muted">
          −{serve === 1 ? '1 polizza' : `${serve} polizze`}
        </span>
      )}
      {finite && (
        <span className="num inline-flex items-center gap-1.5 rounded-full border border-danger/60 bg-danger/15 px-2 py-0.5 text-[11px] font-semibold text-danger">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-danger text-[11px] font-bold leading-none text-bg">
            !
          </span>
          finite: {residuo === -1 ? 'ne manca 1' : `ne mancano ${-residuo!}`}
        </span>
      )}
      {lette && residuo !== null && (
        <span className="text-xs text-muted">aggiornate al {fmtDate(lette)}</span>
      )}
    </div>
  );
}
