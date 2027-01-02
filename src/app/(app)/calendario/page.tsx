import { AzioneBottone } from '@/components/AzioneBottone';
import { segnaNuoveLette } from '@/actions/letture';
import { perData, vistaArchivio } from '@/lib/archivio';
import { SceltaArchivio } from '@/components/SceltaArchivio';
import { TipoColorato } from '@/components/CardEvento';
import { puo } from '@/lib/permessi';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { soloAtleti } from '@/lib/ruoli';
import { PagaEvento } from '@/components/PagaEvento';
import Link from 'next/link';
import { festivitaVicine } from '@/lib/festivita';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { giorniDi } from '@/lib/giorni';
import { conChat } from '@/lib/chat';
import { eventiPerLista, filtroVisibilita } from '@/lib/query';
import { STATI_SQUADRA, etichettaEvento, tonoEvento } from '@/lib/domain';
import { fmtDateLong, fmtDateTime, umanizza } from '@/lib/format';
import { Badge, Intestazione, Elenco, Vuoto } from '@/components/ui';
import {
  BadgeNuova,
  CardEvento,
  CardStorico,
  ContoAdesioni,
  RigaStorico,
  BadgeIscrizioniChiuse,
} from '@/components/CardEvento';
import { Naviga } from '@/components/Naviga';
import { AdesioneEvento } from '@/components/AdesioneEvento';
import { FormAzione, Fisarmonica } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { FormEvento } from '@/components/FormEvento';
import { AzioniEvento, EliminaEvento } from '@/components/AzioniEvento';
import { CalendarioMese, type GiornoEvento } from '@/components/CalendarioMese';
import { organizzatoreDi } from '@/lib/eventi-condivisi';
import { RispostaInvito } from '@/components/RispostaInvito';
import { InProgramma } from '@/components/InProgramma';
import { FiltriCalendario, LinkVista, SoloFiltrate } from '@/components/FiltriCalendario';
import type { DatiFiltro } from '@/lib/filtri-calendario';
import { salvaEvento } from '@/actions/eventi';
import { listinoAttivo } from '@/lib/quote';
import { stagioneAttiva, stagioniAperte } from '@/lib/stagioni';

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; rifiutato?: string; archivio?: string }>;
}) {
  const me = await requireUser();
  const { vista, rifiutato, archivio } = await searchParams;
  // le stagioni chiuse non si vedono nel mese e nello storico, se non scelte
  const arch = await vistaArchivio(archivio);
  // Si apre su quello che c'è da fare, non sulla griglia del mese: chi entra
  // nel calendario vuole sapere cosa viene, e il mese è la vista che si sceglie
  // quando si cerca una data precisa.
  // cosa può fare chi guarda, sul calendario
  const vedeBozze = puo(me, 'calendario.bozze');
  const gestisce = puo(me, 'calendario.gestisci');
  const inviti_ = puo(me, 'calendario.inviti');
  const attuale =
    vista === 'passati'
      ? 'passati'
      : vista === 'mese'
        ? 'mese'
        : vista === 'inviti' && inviti_
          ? 'inviti'
          : vista === 'nuove'
            ? 'nuove'
            : 'lista';
  // le attività nuove per me: rilasciate, ancora da fare, mai aperte
  const inizioOggi = new Date();
  inizioOggi.setHours(0, 0, 0, 0);
  const doveNuove = {
    status: 'RILASCIATA' as const,
    inizio: { gte: inizioOggi },
    origineNascosta: false,
    letture: { none: { userId: me.id } },
  };

  // il listino serve al modulo di creazione: le quote si compongono da lì
  const [campi, tipologie, listino, stagione, stagioni, casse] = gestisce
    ? await Promise.all([
        prisma.field.findMany({ where: { attivo: true }, orderBy: { nome: 'asc' } }),
        prisma.tipoAttivita.findMany({
          where: { attivo: true },
          orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
          select: { id: true, nome: true, soloInterno: true, descrizione: true, colore: true },
        }),
        listinoAttivo(),
        stagioneAttiva(),
        stagioniAperte(),
        // le casse a cui un'attività nuova può chiedere una quota
        prisma.cassa.findMany({
          where: { attiva: true },
          orderBy: { nome: 'asc' },
          select: { id: true, nome: true },
        }),
      ])
    : [[], [], [], null, [], []];

  // legenda dei colori: sempre visibile, anche a chi non gestisce il calendario
  const legenda = await prisma.tipoAttivita.findMany({
    where: { attivo: true },
    orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
    select: { nome: true, colore: true },
  });

  // il mese mostra tutto, le liste filtrano su futuro/passato
  const perMese =
    attuale === 'mese'
      ? await prisma.event.findMany({
          // gli inviti cancellati dalla vista non si vedono più da nessuna parte
          where: {
            AND: [
              filtroVisibilita(me.stato, vedeBozze, me.id),
              { origineNascosta: false },
              perData('inizio', arch),
            ],
          },
          orderBy: { inizio: 'asc' },
          select: {
            id: true,
            titolo: true,
            tipo: { select: { nome: true, colore: true } },
            status: true,
            visibilita: true,
            inizio: true,
            fine: true,
            rsvps: { where: { userId: me.id, sospesa: false }, select: { status: true } },
            origineCollegamento: {
              select: {
                profilo: true,
                squadra: { select: { id: true, nome: true, logoPath: true } },
              },
            },
          },
        })
      : [];

  const eventiMese: GiornoEvento[] = perMese.map((e) => ({
    id: e.id,
    titolo: e.titolo,
    tipo: e.tipo?.nome ?? 'Senza tipologia',
    colore: e.tipo?.colore ?? 'grigio',
    status: e.status,
    visibilita: e.visibilita,
    inizio: e.inizio.toISOString(),
    fine: e.fine ? e.fine.toISOString() : null,
    mioStato: e.rsvps[0]?.status ?? null,
    organizzatore: organizzatoreDi(e.origineCollegamento),
  }));

  // In programma ci sono anche le attività cominciate e non ancora chiuse: in
  // corso, o finite e da concludere. Stanno in cima, fra le correnti, finché
  // qualcuno non fa l'appello — e lo storico le lascia fuori, per non
  // mostrarle due volte.
  const trovate =
    attuale === 'mese'
      ? []
      : await eventiPerLista({
          stato: me.stato,
          userId: me.id,
          vedeBozze,
          admin: inviti_,
          dove:
            attuale === 'nuove'
              ? doveNuove
              : attuale === 'inviti'
                ? // gli inviti delle squadre collegate non ancora accettati
                  { status: 'INVITATA', origineNascosta: false }
                : attuale === 'passati'
                  ? {
                      AND: [
                        { inizio: { lt: new Date() }, status: { not: 'INVITATA' } },
                        perData('inizio', arch),
                      ],
                    }
                  : {
                      // Un'attività annullata non è più in programma: lasciarla fra
                      // quelle che verranno vuol dire farla contare nei piani di
                      // chi legge l'elenco di corsa. Resta nella griglia del mese,
                      // col suo bollino, e passata la data scende nello storico
                      // col motivo per cui è saltata.
                      // gli inviti hanno la loro vista: qui solo quello che è nostro
                      status: { notIn: ['ANNULLATA', 'INVITATA'] },
                      OR: [
                        { inizio: { gte: new Date() } },
                        { status: 'RILASCIATA', inizio: { lt: new Date() } },
                      ],
                    },
          ordine: attuale === 'passati' ? 'desc' : 'asc',
        });
  // nello storico e negli inviti il pulsante della chat non c'è
  const tutte =
    attuale === 'passati' || attuale === 'inviti' ? trovate : await conChat(trovate, me);

  // Una giornata finita e non chiusa la ritrova chi la può chiudere, admin e
  // team leader; agli altri non chiede niente, e per loro è già storico. Quelle
  // in corso invece le vedono tutti in cima.
  const chiude = puo(me, 'calendario.stato') || puo(me, 'calendario.appello');
  const corrente = (e: (typeof tutte)[number]) =>
    e.fase === 'in corso' || (e.fase === 'terminata' && chiude);
  const adesso = new Date();
  const lista = tutte.filter((e) =>
    attuale === 'inviti' || attuale === 'nuove'
      ? true
      : attuale === 'passati'
        ? !corrente(e)
        : e.inizio >= adesso || corrente(e),
  );

  // La colonna laterale ha senso solo nella vista mese, dove la griglia non
  // dice cosa viene adesso. In programma sarebbe la copia dell'elenco che si
  // sta già guardando.
  const prossimi =
    attuale === 'mese'
      ? await eventiPerLista({
          stato: me.stato,
          userId: me.id,
          vedeBozze,
          admin: inviti_,
          dove: { inizio: { gte: new Date() }, status: { notIn: ['ANNULLATA', 'INVITATA'] } },
          // se ne mostrano sei, ma dopo i filtri: ne servono di più
          limite: 40,
        })
      : [];

  // La rosa, per spuntare i referenti già mentre l'attività nasce: metterli
  // solo dopo vorrebbe dire rilasciarla senza un nome a cui chiedere. Solo
  // chi ha il ruolo atleta: il referente è il nome a cui si chiede com'è la
  // giornata, e lo sa chi in campo ci va.
  const rosa = gestisce
    ? await prisma.user.findMany({
        where: { stato: { in: STATI_SQUADRA }, ...soloAtleti },
        orderBy: [{ callsign: 'asc' }, { cognome: 'asc' }],
        select: { id: true, nome: true, cognome: true, callsign: true },
      })
    : [];

  // quello che serve ai filtri, uguale in tutte le viste
  const perFiltri = (e: DatiFiltro): DatiFiltro => ({
    status: e.status,
    visibilita: e.visibilita,
    tipo: e.tipo,
    colore: e.colore,
  });
  const vociFiltri = attuale === 'mese' ? eventiMese.map(perFiltri) : lista.map(perFiltri);

  const VISTE = [
    { chiave: 'lista', href: '/calendario', testo: 'In programma' },
    { chiave: 'mese', href: '/calendario?vista=mese', testo: 'Mese' },
    { chiave: 'passati', href: '/calendario?vista=passati', testo: 'Storico' },
  ];

  // Le bozze in programma: contate a parte e non dalla lista di turno, che
  // cambia con la vista — l'avviso deve dire la stessa cosa ovunque, perché
  // un'attività in bozza è invisibile alla squadra e va rilasciata.
  const bozze = vedeBozze
    ? await prisma.event.count({ where: { status: 'CREATA', inizio: { gte: new Date() } } })
    : 0;
  // gli inviti delle squadre collegate che aspettano una risposta: la vista
  // «Inviti» c'è solo per chi gestisce il calendario, col suo numero
  const inviti = inviti_
    ? await prisma.event.count({ where: { status: 'INVITATA', origineNascosta: false } })
    : 0;
  if (inviti_) VISTE.push({ chiave: 'inviti', href: '/calendario?vista=inviti', testo: 'Inviti' });
  // le nuove: quante, sulla scheda stessa
  const quanteNuove = await prisma.event.count({
    where: { AND: [filtroVisibilita(me.stato, vedeBozze, me.id), doveNuove] },
  });
  VISTE.splice(1, 0, {
    chiave: 'nuove',
    href: '/calendario?vista=nuove',
    testo: 'Nuove',
  });

  return (
    <>
      <Intestazione
        titolo="Calendario"
        sottotitolo={
          attuale === 'mese'
            ? gestisce
              ? 'Clicca un giorno per vedere le attività o aggiungerne una'
              : 'Clicca un giorno per vedere le attività'
            : attuale === 'passati'
              ? 'Attività già svolte'
              : attuale === 'inviti'
                ? 'Le attività a cui ci invitano le squadre collegate: accetta, rifiuta o cancella'
                : attuale === 'nuove'
                  ? 'Le attività uscite che non hai ancora aperto'
                  : 'Attività in programma: rispondi per far sapere se ci sei'
        }
        azioni={
          <div className="flex rounded-md border border-line p-0.5">
            {VISTE.map((v) => (
              <LinkVista
                key={v.chiave}
                href={v.href}
                className={`rounded px-3 py-1.5 text-xs ${
                  attuale === v.chiave ? 'bg-nvg/15 text-nvg' : 'text-muted'
                }`}
              >
                {v.testo}
                {v.chiave === 'nuove' && quanteNuove > 0 && (
                  <span className="num ml-1.5 rounded-full bg-nvg px-1.5 text-[10px] font-semibold text-bg">
                    {quanteNuove}
                  </span>
                )}
                {v.chiave === 'inviti' && inviti > 0 && (
                  <span className="num ml-1.5 rounded-full bg-nvg px-1.5 text-[10px] font-semibold text-bg">
                    {inviti}
                  </span>
                )}
              </LinkVista>
            ))}
          </div>
        }
      />

      {attuale === 'nuove' && lista.length > 0 && (
        <div className="mb-4 flex justify-end">
          <AzioneBottone
            azione={segnaNuoveLette}
            valori={{}}
            icona="approva"
            className="btn-ghost btn-sm"
          >
            Segna tutte come lette
          </AzioneBottone>
        </div>
      )}

      {(attuale === 'passati' || attuale === 'mese') && (
        <SceltaArchivio vista={arch} percorso="/calendario" parametri={{ vista: attuale }} />
      )}

      {rifiutato && (
        <div className="mb-4 rounded-md border border-line bg-surface2 px-4 py-2.5 text-sm text-muted">
          Invito rifiutato: {rifiutato} sa che non venite.
        </div>
      )}

      {vedeBozze && bozze > 0 && (
        <div className="mb-4 rounded-md border border-warn/40 bg-warn/10 px-4 py-2.5 text-sm text-warn">
          {bozze === 1 ? "C'è 1 attività in bozza" : `Ci sono ${bozze} attività in bozza`}: finché
          non le rilasci nessuno le vede.{' '}
          <Link href="/calendario?stato=bozze" className="underline underline-offset-2">
            Guardale
          </Link>
        </div>
      )}

      <div
        className={attuale === 'mese' ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]' : 'min-w-0'}
      >
        <div className="min-w-0">
          {attuale === 'mese' && <FiltriCalendario voci={vociFiltri} />}
          {attuale === 'mese' ? (
            <CalendarioMese
              eventi={eventiMese}
              legenda={legenda}
              festivita={await festivitaVicine()}
              nuovoEvento={
                gestisce ? (
                  <FormAzione azione={salvaEvento}>
                    <FormEvento
                      campi={campi}
                      tipologie={tipologie}
                      listino={listino}
                      stagioneId={stagione?.id ?? null}
                      stagioni={stagioni}
                      casse={casse}
                      compatto
                    />
                    <p className="text-xs text-muted">
                      Nasce in bozza: sceglierai dopo se rilasciarla alla squadra o a tutti.
                    </p>
                    <PiedeFinestra>
                      <Invia icona="aggiungi">Crea attività</Invia>
                    </PiedeFinestra>
                  </FormAzione>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* nello storico non si crea niente: quello che è passato è passato */}
              {gestisce && attuale === 'lista' && (
                <Fisarmonica titolo="Nuova attività">
                  <FormAzione azione={salvaEvento}>
                    <FormEvento
                      campi={campi}
                      tipologie={tipologie}
                      listino={listino}
                      stagioneId={stagione?.id ?? null}
                      stagioni={stagioni}
                      casse={casse}
                    />
                    <p className="text-xs text-muted">
                      Nasce in bozza: sceglierai dopo se rilasciarla alla squadra o a tutti.
                    </p>
                    <PiedeFinestra>
                      <Invia icona="aggiungi">Crea attività</Invia>
                    </PiedeFinestra>
                  </FormAzione>
                </Fisarmonica>
              )}

              {/* gli inviti hanno una vista loro, e niente da filtrare */}
              {attuale !== 'inviti' && lista.length > 0 && <FiltriCalendario voci={vociFiltri} />}

              {lista.length === 0 ? (
                <Vuoto
                  testo={
                    attuale === 'passati'
                      ? 'Nessuna attività nello storico.'
                      : attuale === 'inviti'
                        ? 'Nessun invito in attesa dalle squadre collegate.'
                        : attuale === 'nuove'
                          ? 'Niente di nuovo: le hai già viste tutte.'
                          : 'Nessuna attività in programma.'
                  }
                />
              ) : attuale === 'inviti' ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {lista.map((e) => (
                    <CardEvento
                      key={e.id}
                      e={e}
                      azioni={
                        <RispostaInvito
                          id={e.id}
                          organizzatore={e.organizzatore?.nome ?? 'l’altra squadra'}
                          tipologie={tipologie}
                          // senza una tipologia nostra, quella che si legge è la loro
                          tipoLoro={e.tipo !== 'Senza tipologia' ? e.tipo : null}
                          costo={e.costoChiesto}
                          casse={casse}
                          sondaggioId={e.sondaggioId}
                          listino={listino}
                          stagioneId={stagione?.id ?? null}
                          giorni={
                            giorniDi(new Date(e.inizio), e.fine ? new Date(e.fine) : null).length
                          }
                        />
                      }
                    />
                  ))}
                </div>
              ) : attuale === 'lista' || attuale === 'nuove' ? (
                /* Quello che deve ancora venire si guarda a card: c'è la quota
                   attaccata al pulsante con cui si risponde, e la tabella
                   quella riga non la può contenere. Lo storico invece resta
                   una tabella, perché lì si cercano i numeri.
                   Le card le disegna il server come sempre; la ricerca e la
                   divisione per anno le fa il browser, così filtrare non
                   ricarica la pagina a ogni lettera. */
                <InProgramma
                  annoCorrente={new Date().getFullYear()}
                  meseCorrente={new Date().getMonth()}
                  voci={lista.map((e) => ({
                    id: e.id,
                    filtri: perFiltri(e),
                    anno: e.inizio.getFullYear(),
                    mese: e.inizio.getMonth(),
                    // accanto al mese fermo in cima, mentre si scorre: «sab 27»
                    giorno: e.inizio.toLocaleDateString('it-IT', {
                      weekday: 'short',
                      day: 'numeric',
                    }),
                    // fra le correnti solo quelle che questa persona deve vedere lì
                    fase: corrente(e) ? e.fase : null,
                    // dove si cerca: titolo, tipologia, campo e data, anche per
                    // esteso — così «ottobre» trova quelle di ottobre. Lo stato
                    // solo se non è rilasciata: l'admin cerca «bozza»
                    cerca: [
                      e.titolo,
                      e.tipo,
                      e.campo,
                      e.indirizzo,
                      fmtDateTime(e.inizio),
                      fmtDateLong(e.inizio),
                      e.status !== 'RILASCIATA' ? etichettaEvento[e.status] : null,
                    ]
                      .filter(Boolean)
                      .join(' '),
                    card: (
                      <CardEvento
                        e={e}
                        puoChiudere={puo(me, 'calendario.stato')}
                        elimina={
                          puo(me, 'calendario.elimina') ? (
                            <EliminaEvento id={e.id} titolo={e.titolo} />
                          ) : undefined
                        }
                        paga={
                          e.quotaDovuta && !e.quotaSaldata ? (
                            <PagaEvento eventId={e.id} userId={me.id} titolo={e.titolo} />
                          ) : undefined
                        }
                        azioni={
                          /* solo la bozza porta pulsanti: sul resto il piede
                             resterebbe una fascia vuota */
                          puo(me, 'calendario.rilascia') && e.status === 'CREATA' ? (
                            <AzioniEvento
                              id={e.id}
                              titolo={e.titolo}
                              status={e.status}
                              visibilita={e.visibilita}
                              soloInterno={e.soloInterno}
                              compatto
                              soloRilascio
                            />
                          ) : undefined
                        }
                      />
                    ),
                  }))}
                />
              ) : (
                /* Storico: non si risponde e non si schiera più nessuno. Quello
                   che serve è chi c'era davvero, quanto è costata e com'è
                   andata a finire; i pulsanti di partecipazione e le azioni di
                   gestione, in fondo a una riga vecchia, si premono soltanto
                   per sbaglio. */
                <Elenco
                  cards={
                    <SoloFiltrate dati={vociFiltri}>
                      {lista.map((e) => (
                        <CardStorico key={e.id} e={e} />
                      ))}
                    </SoloFiltrate>
                  }
                  tabella={
                    <table className="tabella">
                      <thead>
                        <tr>
                          <th>Attività</th>
                          <th>Quando</th>
                          <th>Campo</th>
                          <th>Presenze</th>
                          <th>Quota</th>
                          <th>Tu</th>
                        </tr>
                      </thead>
                      <tbody>
                        <SoloFiltrate dati={vociFiltri}>
                          {lista.map((e) => (
                            <RigaStorico key={e.id} e={e} />
                          ))}
                        </SoloFiltrate>
                      </tbody>
                    </table>
                  }
                />
              )}
            </>
          )}
        </div>

        {/* ---------------------------------------------- prossimi eventi (desktop) */}
        {attuale === 'mese' && (
          <aside className="hidden lg:block">
            <div className="sticky top-6">
              <h2 className="titolo-sezione mb-3">Prossime attività</h2>
              {prossimi.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-xs text-muted">
                  Nessuna attività in programma.
                </p>
              ) : (
                <div className="space-y-2">
                  <SoloFiltrate dati={prossimi.map(perFiltri)} massimo={6}>
                    {prossimi.map((e) => (
                      <div
                        key={e.id}
                        className="rounded-lg border border-line bg-surface px-3 py-2.5 transition-colors hover:border-nvgdim"
                      >
                        <Link href={`/calendario/${e.id}`} className="block">
                          <div className="flex items-start justify-between gap-2">
                            <p className="min-w-0 flex-1 break-words text-sm font-medium">
                              {e.titolo}
                            </p>
                            {/* come nelle schede della home: niente «Rilasciata»,
                          ma «Nuova» finché non l'hai aperta */}
                            {e.status !== 'RILASCIATA' ? (
                              <Badge tono={tonoEvento[e.status] ?? 'neutro'}>
                                {etichettaEvento[e.status]}
                              </Badge>
                            ) : (
                              e.nuovo && <BadgeNuova />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted num">
                            {fmtDateTime(e.inizio)}
                          </p>
                          <p className="text-[11px] text-muted">
                            <TipoColorato tipo={e.tipo} colore={e.colore} />
                            {e.campo ? ` · ${e.campo}` : ''}
                          </p>
                          <div className="mt-1.5">
                            <ContoAdesioni e={e} size={13} />
                          </div>
                        </Link>

                        {((e.lat != null && e.lng != null) || e.indirizzo) && (
                          <div className="mt-2 border-t border-line pt-2">
                            <Naviga lat={e.lat} lng={e.lng} indirizzo={e.indirizzo} compatto />
                          </div>
                        )}

                        {e.iscrizioniChiuse && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
                            <BadgeIscrizioniChiuse />
                            {e.mioStato !== 'ASSENTE' && (
                              <AdesioneEvento
                                eventId={e.id}
                                scelta={e.mioStato}
                                nota={e.miaNota}
                                pieno={false}
                                compatta
                                soloNo
                              />
                            )}
                          </div>
                        )}
                        {e.iscrizioneMancante && (
                          <p className="mt-2 border-t border-line pt-2 text-xs text-warn">
                            Per segnarti completa l’iscrizione {e.iscrizioneMancante}.
                          </p>
                        )}
                        {e.adesioniAperte && (
                          <div className="mt-2 border-t border-line pt-2">
                            <AdesioneEvento
                              eventId={e.id}
                              scelta={e.mioStato}
                              nota={e.miaNota}
                              pieno={!!e.maxPartecipanti && e.presenti >= e.maxPartecipanti}
                              compatta
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </SoloFiltrate>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
