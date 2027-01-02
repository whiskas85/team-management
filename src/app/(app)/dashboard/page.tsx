import { puo } from '@/lib/permessi';
import { PagaEvento } from '@/components/PagaEvento';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { stagioneAttiva } from '@/lib/stagioni';
import { conChat } from '@/lib/chat';
import { eventiPerLista } from '@/lib/query';
import { GIORNI_PREAVVISO_SCADENZA, statoEffettivo, tonoCertificato, vedeAreaTesseramento, devePortareCertificato } from '@/lib/domain';
import { fmtDate, fmtEuro, giorniA, umanizza } from '@/lib/format';
import { Badge, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { StatistichePersona } from '@/components/StatistichePersona';
import { quadroPersona } from '@/lib/statistiche';
import { CardEvento } from '@/components/CardEvento';
import { daSaldare } from '@/lib/da-saldare';
import { RiquadroNotifiche } from '@/components/RiquadroNotifiche';
import { InstallaApp } from '@/components/InstallaApp';
import { RiquadroIscrizione } from '@/components/RiquadroIscrizione';

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ benvenuto?: string; errore?: string }>;
}) {
  const me = await requireUser();
  const sp = await searchParams;
  const tesserato = vedeAreaTesseramento(me.stato);

  // da mezzanotte, non da adesso: un'attività cominciata stamattina è ancora
  // quella di oggi, e toglierla dalla dashboard proprio mentre si sta giocando
  // sarebbe il momento peggiore per farlo
  const inizioOggi = new Date();
  inizioOggi.setHours(0, 0, 0, 0);
  const domani = new Date(inizioOggi);
  domani.setDate(domani.getDate() + 1);

  const [prossimi, certificati, pagamenti, iscrizione, tessera, quadro] = await Promise.all([
    eventiPerLista({
      stato: me.stato,
      userId: me.id,
      admin: puo(me, 'calendario.inviti'),
      // chiusa (conclusa) è storia: anche se era stamattina, da «oggi» sparisce
      dove: { inizio: { gte: inizioOggi }, status: { notIn: ['ANNULLATA', 'CONCLUSA'] } },
      limite: 6,
    }).then((lista) => conChat(lista, me)),
    tesserato
      ? prisma.medicalCertificate.findMany({
          where: { userId: me.id },
          orderBy: { createdAt: 'desc' },
          take: 3,
        })
      : Promise.resolve([]),
    prisma.payment.findMany({
      where: { userId: me.id, status: { in: ['DA_PAGARE', 'PARZIALE'] } },
      orderBy: { scadenza: 'asc' },
    }),
    // L'iscrizione **della stagione in corso**, non la più recente che sia
    // stata inserita. Prima si ordinava per data di invito, e bastava caricare
    // lo storico di due anni fa perché quello risultasse l'ultimo: la tile
    // diceva "attiva nel 2024" a chi è iscritto per il 2026. Se per la
    // stagione in corso non c'è, "Nessuna" è la risposta giusta — è proprio
    // quello che bisogna sapere.
    prisma.membership.findFirst({
      where: { userId: me.id, stagione: { corrente: true } },
      include: { stagione: { select: { nome: true } } },
    }),
    tesserato
      ? // stessa storia della tessera: quella di quest'anno, non l'ultima
        // caricata in ordine di tempo
        prisma.figtCard.findFirst({
          where: { userId: me.id, stagione: { corrente: true } },
          include: { stagione: { select: { nome: true } } },
        })
      : Promise.resolve(null),
    // come sta andando: le sue partecipazioni e quante giornate ci sono
    // state, contate nello stesso modo (lib/statistiche)
    quadroPersona(me.id, me.stato, me.permessi),
  ]);

  const oggi = prossimi.filter((e) => e.inizio < domani);
  const altri = prossimi.filter((e) => e.inizio >= domani).slice(0, 4);

  const certAttuale = certificati[0];
  const statoCert = certAttuale ? statoEffettivo(certAttuale) : null;
  // Chi non è atleta il certificato non lo deve portare: se non ce l'ha, non
  // gli si dice che manca. Se l'ha caricato lo stesso, lo vede come tutti.
  const chiediCertificato = devePortareCertificato(me) || !!certAttuale;
  // Una quota che ho già segnalato come pagata aspetta la cassa, non me: non
  // conta in «Da saldare» né nell'avviso in cima, e il riquadro la mostra a
  // parte come «in verifica» (lib/da-saldare)
  const conto = daSaldare(pagamenti);

  // riquadri di back office, in base agli incarichi
  const certificatiDaGestire = puo(me, 'certificati.gestisci');
  const iscrizioni = puo(me, 'nuovi.iscrizioni');
  const amministra = certificatiDaGestire || iscrizioni;
  const cassa = puo(me, 'pagamenti.gestisci');
  const admin = puo(me, 'persone.tabella');
  // i contatti li seguono anche amministrazione e segreteria
  const contatti = puo(me, 'nuovi.vedi');

  const limite = new Date(Date.now() + GIORNI_PREAVVISO_SCADENZA * 86400000);
  const [
    certDaVagliare,
    certInScadenza,
    richieste,
    invitiAperti,
    nuovi,
    apertiTutti,
    squadra,
    daConfermare,
    rimborsiAperti,
  ] = await Promise.all([
      certificatiDaGestire ? prisma.medicalCertificate.count({ where: { status: 'IN_ATTESA' } }) : 0,
      certificatiDaGestire
        ? prisma.medicalCertificate.count({
            where: { status: 'VALIDO', scadeIl: { gte: new Date(), lte: limite } },
          })
        : 0,
      iscrizioni ? prisma.membership.count({ where: { status: 'COMPILATA' } }) : 0,
      iscrizioni ? prisma.membership.count({ where: { status: 'INVITATA' } }) : 0,
      contatti ? prisma.user.count({ where: { stato: 'NUOVO' } }) : 0,
      cassa
        ? prisma.payment.findMany({
            where: { status: { in: ['DA_PAGARE', 'PARZIALE'] }, cassaId: null },
            select: { importo: true, pagato: true },
          })
        : [],
      admin ? prisma.user.count({ where: { stato: { in: ['SQUADRA', 'DA_RICONFERMARE'] } } }) : 0,
      cassa
        ? Promise.all([
            prisma.payment.count({
              where: { status: { in: ['DA_PAGARE', 'PARZIALE'] }, dichiaratoIl: { not: null }, cassaId: null },
            }),
            // e quelli delle squadre ospiti collegate, che finiscono nel club
            prisma.versamentoSquadra.count({
              where: {
                confermatoIl: null,
                squadraOspite: { collegamentoId: { not: null }, event: { cassaOspitiId: null } },
              },
            }),
            // i versamenti a credito segnalati da chi ha pagato
            prisma.versamentoCredito.count({ where: { cassaId: null, confermatoIl: null } }),
          ]).then(([a, b, c]) => a + b + c)
        : 0,
      cassa
        ? prisma.payment.findMany({
            where: { tipo: 'RIMBORSO', status: { notIn: ['PAGATO', 'ANNULLATO'] }, cassaId: null },
            select: { importo: true, pagato: true },
          })
        : [],
    ]);

  const incassiAperti = apertiTutti.reduce((t, p) => t + Number(p.importo) - Number(p.pagato), 0);
  const daRimborsare = rimborsiAperti.reduce(
    (t, p) => t + Number(p.importo) - Number(p.pagato),
    0,
  );

  // il nome della stagione lo decide chi l'ha aperta, non il calendario:
  // calcolarlo qui vorrebbe dire scrivere "2026/2027" dove la squadra legge "2026"
  const stagione = await stagioneAttiva();

  return (
    <>
      {/* il callsign e' come si chiamano fra loro: se ce l'ha, vince sul nome */}
      <Intestazione
        titolo={`Ciao ${me.callsign || me.nome}`}
        sottotitolo={
          tesserato
            ? `Situazione operativa · stagione ${stagione.nome}`
            : 'Sei un contatto del team: qui trovi gli eventi aperti a cui puoi partecipare.'
        }
      />

      {sp.errore === 'permessi' && (
        <div className="mb-5 rounded-md border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          Non hai i permessi per accedere a quella sezione.
        </div>
      )}

      {/* dal browser del telefono: installare l'app (su iPhone è l'unica strada
          per le notifiche) */}
      <InstallaApp forma="riquadro" />
      {/* le notifiche spente su questo dispositivo: in cima, finché non si accendono */}
      <RiquadroNotifiche />
      {/* l'iscrizione dell'anno: il riquadro d'oro, finché non è completata */}
      <RiquadroIscrizione userId={me.id} />

      {/* ------------------------------------------------ avvisi personali */}
      <div className="mb-6 space-y-3">
        {iscrizione?.status === 'INVITATA' && (
          <Avviso
            tono="info"
            testo="Hai ricevuto una richiesta di iscrizione: compila il modulo per inviarla in valutazione."
            href="/profilo"
            azione="Compila ora"
          />
        )}
        {iscrizione?.status === 'COMPILATA' && (
          <Avviso
            tono="warn"
            testo={`Modulo inviato il ${fmtDate(iscrizione.compilataIl)}: la richiesta è in valutazione.`}
            href="/profilo"
            azione="Dettagli"
          />
        )}

        {tesserato && !certAttuale && chiediCertificato && (
          <Avviso
            tono="warn"
            testo="Non hai ancora caricato un certificato medico."
            href="/certificati"
            azione="Carica ora"
          />
        )}
        {statoCert === 'SCADUTO' && (
          <Avviso
            tono="danger"
            testo="Il tuo certificato medico è scaduto: non puoi scendere in campo."
            href="/certificati"
            azione="Carica il rinnovo"
          />
        )}
        {statoCert === 'IN_ATTESA' && (
          <Avviso
            tono="warn"
            testo="Il tuo certificato è in attesa di approvazione dall’amministrazione."
            href="/certificati"
            azione="Vedi"
          />
        )}
        {statoCert === 'VALIDO' &&
          certAttuale?.scadeIl &&
          (giorniA(certAttuale.scadeIl) ?? 999) <= GIORNI_PREAVVISO_SCADENZA && (
            <Avviso
              tono="warn"
              testo={`Il certificato scade fra ${giorniA(certAttuale.scadeIl)} giorni (${fmtDate(certAttuale.scadeIl)}).`}
              href="/certificati"
              azione="Rinnova"
            />
          )}
        {conto.importo > 0 && (
          <Avviso
            tono="warn"
            testo={`Hai ${fmtEuro(conto.importo)} da saldare su ${conto.voci} ${conto.voci === 1 ? 'voce' : 'voci'}.`}
            href="/pagamenti"
            azione="Vedi"
          />
        )}
      </div>

      {/* ------------------------------------------------ com'e' andata */}
      {/* I numeri stanno qui e non nel profilo: questa e' la pagina che si
          apre entrando, e «come sto andando» e' una cosa che si guarda di
          passaggio -- non una che si va a cercare dentro una pagina di
          moduli da compilare. */}
      {tesserato && (
        <StatistichePersona
          righe={quadro.righe}
          svolteTotali={quadro.svolteTotali}
          stagione={quadro.stagione}
          anno={quadro.anno}
          tu
          grafici
        />
      )}

      {/* ------------------------------------------------ riepilogo personale */}
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tesserato && (
          <>
            {chiediCertificato && (
              <Statistica
                etichetta="Certificato"
                valore={statoCert ? umanizza(statoCert) : 'Assente'}
                dettaglio={
                  certAttuale?.scadeIl ? `scade il ${fmtDate(certAttuale.scadeIl)}` : undefined
                }
                tono={statoCert ? tonoCertificato[statoCert] : 'danger'}
                href="/certificati"
              />
            )}
            <Statistica
              etichetta="Iscrizione"
              valore={iscrizione ? umanizza(iscrizione.status) : 'Nessuna'}
              dettaglio={iscrizione?.stagione.nome}
              tono={iscrizione?.status === 'ATTIVA' ? 'ok' : 'warn'}
            />
            <Statistica
              etichetta="Tessera FIGT"
              valore={tessera?.codice ?? (tessera ? 'Da recuperare' : 'Nessuna')}
              dettaglio={tessera?.stagione.nome}
              tono={tessera?.status === 'ATTIVA' ? 'ok' : 'warn'}
            />
          </>
        )}
        {!tesserato && (
          <Statistica
            etichetta="Eventi aperti"
            valore={prossimi.length}
            dettaglio="a cui puoi partecipare"
            tono="info"
          />
        )}
        <Statistica
          etichetta="Da saldare"
          valore={fmtEuro(conto.importo)}
          dettaglio={
            conto.inVerifica > 0
              ? `${fmtEuro(conto.inVerifica)} in verifica`
              : `${conto.voci} ${conto.voci === 1 ? 'voce aperta' : 'voci aperte'}`
          }
          tono={conto.importo > 0 ? 'warn' : conto.inVerifica > 0 ? 'info' : 'ok'}
          href="/pagamenti"
        />
      </div>

      {/* ------------------------------------------------ back office */}
      {(amministra || cassa || admin) && (
        <section className="mb-8">
          <h2 className="titolo-sezione mb-3">Da gestire</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {iscrizioni && (
              <>
                <Link href="/admin/richieste">
                  <Statistica
                    etichetta="Richieste da valutare"
                    valore={richieste}
                    tono={richieste ? 'warn' : 'ok'}
                  />
                </Link>
                <Link href="/admin/inviti">
                  <Statistica etichetta="Inviti non compilati" valore={invitiAperti} tono="info" />
                </Link>
              </>
            )}
            {certificatiDaGestire && (
              <>
                <Link href="/admin/certificati">
                  <Statistica
                    etichetta="Certificati da vagliare"
                    valore={certDaVagliare}
                    tono={certDaVagliare ? 'warn' : 'ok'}
                  />
                </Link>
                <Link href="/admin/certificati?filtro=scadenza">
                  <Statistica
                    etichetta="Certificati in scadenza"
                    valore={certInScadenza}
                    dettaglio={`entro ${GIORNI_PREAVVISO_SCADENZA} giorni`}
                    tono={certInScadenza ? 'warn' : 'ok'}
                  />
                </Link>
              </>
            )}
            {cassa && (
              <>
                <Link href="/admin/pagamenti?filtro=dagestire">
                  <Statistica
                    etichetta="Pagamenti da confermare"
                    valore={daConfermare}
                    dettaglio="segnalati dagli operatori"
                    tono={daConfermare ? 'warn' : 'ok'}
                  />
                </Link>
                <Link href="/admin/pagamenti?filtro=rimborsi">
                  <Statistica
                    etichetta="Rimborsi da erogare"
                    valore={rimborsiAperti.length}
                    dettaglio={fmtEuro(daRimborsare)}
                    tono={rimborsiAperti.length ? 'warn' : 'ok'}
                  />
                </Link>
                <Link href="/admin/pagamenti">
                  <Statistica
                    etichetta="Incassi aperti"
                    valore={fmtEuro(incassiAperti)}
                    tono={incassiAperti > 0 ? 'warn' : 'ok'}
                  />
                </Link>
              </>
            )}
            {contatti && (
              <Link href="/admin/nuovi">
                <Statistica etichetta="Nuovi contatti" valore={nuovi} tono="info" />
              </Link>
            )}
            {admin && (
              <Link href="/admin/operatori">
                <Statistica etichetta="Operatori in squadra" valore={squadra} />
              </Link>
            )}
          </div>
        </section>
      )}

      {/* ---------------------------------------------------- oggi */}
      {oggi.length > 0 && (
        <section className="mb-8">
          <h2 className="titolo-sezione mb-3 text-nvg">
            {oggi.length === 1 ? 'Oggi' : `Oggi · ${oggi.length} attività`}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {oggi.map((e) => (
              <CardEvento
                key={e.id}
                e={e}
                puoChiudere={puo(me, 'calendario.stato')}
                paga={
                  e.quotaDovuta && !e.quotaSaldata ? (
                    <PagaEvento eventId={e.id} userId={me.id} titolo={e.titolo} />
                  ) : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------ prossimi eventi */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="titolo-sezione">{oggi.length > 0 ? 'Poi' : 'Prossimi eventi'}</h2>
          <Link href="/calendario" className="text-xs text-nvg hover:underline">
            Calendario completo →
          </Link>
        </div>

        {altri.length === 0 ? (
          <Vuoto
            testo={
              oggi.length > 0
                ? 'Dopo oggi non c’è ancora niente in programma.'
                : 'Nessun evento in programma.'
            }
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {altri.map((e) => (
              <CardEvento
                key={e.id}
                e={e}
                puoChiudere={puo(me, 'calendario.stato')}
                paga={
                  e.quotaDovuta && !e.quotaSaldata ? (
                    <PagaEvento eventId={e.id} userId={me.id} titolo={e.titolo} />
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
      </section>

    </>
  );
}

function Avviso({
  tono,
  testo,
  href,
  azione,
}: {
  tono: 'warn' | 'danger' | 'info';
  testo: string;
  href: string;
  azione: string;
}) {
  const stili = {
    warn: 'border-warn/40 bg-warn/10 text-warn',
    danger: 'border-danger/40 bg-danger/10 text-danger',
    info: 'border-info/40 bg-info/10 text-info',
  }[tono];

  return (
    <div
      className={`flex flex-col gap-2 rounded-md border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between ${stili}`}
    >
      <span>{testo}</span>
      <Link href={href} className="shrink-0 font-medium underline underline-offset-4">
        {azione} →
      </Link>
    </div>
  );
}
