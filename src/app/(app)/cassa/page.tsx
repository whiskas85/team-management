import { BottoneVersamentoCredito } from '@/components/CreditiCassa';
import { daMostrare, perQuote, vistaArchivio } from '@/lib/archivio';
import { SceltaArchivio } from '@/components/SceltaArchivio';
import { Persona } from '@/components/Persona';
import Link from 'next/link';
import { AnnullaSegnalazione } from '@/components/AnnullaSegnalazione';
import { AnnullaIncasso } from '@/components/AnnullaIncasso';
import { LinkAllegatoPagamento } from '@/components/LinkAllegatoPagamento';
import { OspitiInCassa } from '@/components/OspitiInCassa';
import { notFound } from 'next/navigation';
import type { Prisma } from '@prisma/client';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { casseGestite } from '@/lib/casse';
import { numeroInternazionale } from '@/lib/messaggi';
import { Icona } from '@/components/Icona';
import { tonoPagamento } from '@/lib/domain';
import { fmtDate, fmtEuro, inputDate, nomeCompleto, perAvatar, umanizza } from '@/lib/format';
import { Badge, Campo, Elenco, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import {
  segnaNonGestito,
  segnaPagato,
  tornaDaGestire,
  trasformaInCredito,
} from '@/actions/pagamenti';
import { AzioneBottone } from '@/components/AzioneBottone';
import { gruppiDellaVista, TitoloGruppo } from '@/components/GruppiAttivita';
import { MetodiCassa } from '@/components/MetodiCassa';
import { CreditiCassa } from '@/components/CreditiCassa';
import { creditiDellaCassa, creditoInCassa } from '@/lib/credito';
import { elencoOperatori } from '@/lib/query';
import {
  ORIGINI,
  PulsantiMovimento,
  RegistroCassa,
  type Origine,
} from '@/components/RegistroCassa';
import { leggiRegistro, operatoriPerUscite } from '@/lib/registro-cassa';

export const dynamic = 'force-dynamic';

const FILTRI = {
  dagestire: 'Da confermare',
  aperti: 'Da incassare',
  pagati: 'Incassati',
  fuori: 'Gestiti fuori',
  tutti: 'Tutti',
} as const;

type Filtro = keyof typeof FILTRI;

/** Chi aspetta una mossa: ha detto di aver pagato, o c'è un rimborso da restituire. */
const DA_GESTIRE: Prisma.PaymentWhereInput = {
  OR: [
    { status: { in: ['DA_PAGARE', 'PARZIALE'] }, dichiaratoIl: { not: null } },
    { tipo: 'RIMBORSO', status: { notIn: ['PAGATO', 'ANNULLATO'] } },
  ],
};

/**
 * La cassa di chi non è la segreteria del club.
 *
 * Mario tiene un corso e incassa lui: qui trova **solo** i pagamenti che
 * finiscono nella sua cassa — chi deve pagare, chi dice di averlo fatto, chi
 * ha già pagato — e li conferma. Della cassa del club non vede niente, e la
 * pagina non esiste per chi non gestisce nessuna cassa.
 */
export default async function CassaPage({
  searchParams,
}: {
  searchParams: Promise<{ cassa?: string; filtro?: string; origine?: string; archivio?: string }>;
}) {
  const me = await requireUser();
  const casse = await casseGestite(me.id);
  if (casse.length === 0) notFound();

  const sp = await searchParams;
  // le stagioni chiuse: il saldo le conta, gli elenchi no (stanno nell'archivio)
  const arch = await vistaArchivio(sp.archivio);
  const cassa = casse.find((c) => c.id === sp.cassa) ?? casse[0];
  const dellaCassa = { cassaId: cassa.id };
  const origine = (
    Object.keys(ORIGINI).includes(sp.origine ?? '') ? sp.origine : 'tutte'
  ) as Origine;

  // il registro e il saldo, fatti come quelli della cassa del club
  const [registro, operatori] = await Promise.all([leggiRegistro(cassa.id), operatoriPerUscite()]);
  const voci = [
    ...(origine === 'attivita' ? [] : registro.daMano),
    ...(origine === 'mano' ? [] : registro.daAttivita),
  ]
    .filter((v) => daMostrare(v.data, arch))
    .sort((a, b) => b.data.getTime() - a.data.getTime());

  // si apre su quello che aspetta una conferma, se c'è
  const inSospeso = await prisma.payment.count({ where: { ...dellaCassa, ...DA_GESTIRE } });
  const filtro = (
    Object.keys(FILTRI).includes(sp.filtro ?? '')
      ? sp.filtro
      : inSospeso > 0
        ? 'dagestire'
        : 'aperti'
  ) as Filtro;

  const perData = filtro === 'pagati' || filtro === 'tutti';

  const dove: Prisma.PaymentWhereInput =
    filtro === 'dagestire'
      ? DA_GESTIRE
      : filtro === 'aperti'
        ? { status: { in: ['DA_PAGARE', 'PARZIALE'] }, tipo: { not: 'RIMBORSO' } }
        : filtro === 'pagati'
          ? { status: 'PAGATO' }
          : filtro === 'fuori'
            ? { status: 'NON_GESTITO' }
            : {};

  const [pagamenti, tutti, tuttiMetodi] = await Promise.all([
    prisma.payment.findMany({
      where: { AND: [dellaCassa, dove, perQuote(arch)] },
      // incassati e tutti per data di pagamento, dal più recente; le altre
      // viste per scadenza, che è quello che si guarda quando si sollecita
      orderBy: perData
        ? [{ pagatoIl: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }]
        : [{ scadenza: 'asc' }, { createdAt: 'desc' }],
      include: {
        user: {
          select: {
            nome: true,
            cognome: true,
            callsign: true,
            telefono: true,
            consensoComunicaz: true,
          },
        },
        // l'attività fa da titolo al gruppo: nome e data
        event: { select: { id: true, titolo: true, inizio: true } },
        metodo: { select: { nome: true } },
      },
    }),
    prisma.payment.findMany({
      where: dellaCassa,
      select: { importo: true, pagato: true, status: true, tipo: true, dichiaratoIl: true },
    }),
    // tutti, anche quelli spenti: qui chi gestisce la cassa li configura
    prisma.metodoPagamento.findMany({
      where: dellaCassa,
      // nell'ordine scelto trascinando, spenti compresi: è quello che si riordina
      orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
    }),
  ]);
  // per incassare e per il sollecito servono solo quelli accesi
  const metodi = tuttiMetodi.filter((m) => m.attivo);
  // chi può versare un credito, e quanto credito la cassa tiene già
  const [persone, credito, crediti] = await Promise.all([
    elencoOperatori(false),
    creditoInCassa(cassa.id),
    creditiDellaCassa(cassa.id),
  ]);
  const creditoDi = new Map(crediti.map((c) => [c.userId, c.credito] as const));

  const quote = tutti.filter((p) => p.tipo !== 'RIMBORSO');
  const aperte = quote.filter((p) => p.status === 'DA_PAGARE' || p.status === 'PARZIALE');
  const daIncassare = aperte.reduce((t, p) => t + Number(p.importo) - Number(p.pagato), 0);
  // i pagamenti delle squadre ospiti collegate che finiscono in questa cassa:
  // da confermare come le quote dei nostri, e confermati sono incassati
  const ospiti = await prisma.versamentoSquadra.findMany({
    where: { squadraOspite: { collegamentoId: { not: null }, event: { cassaOspitiId: cassa.id } } },
    select: { importo: true, confermatoIl: true },
  });
  const incassato =
    quote.reduce((t, p) => t + Number(p.pagato), 0) +
    ospiti.filter((v) => v.confermatoIl).reduce((t, v) => t + Number(v.importo), 0);
  const daConfermare =
    tutti.filter((p) => (p.status === 'DA_PAGARE' || p.status === 'PARZIALE') && p.dichiaratoIl)
      .length + ospiti.filter((v) => !v.confermatoIl).length;

  // come si paga, da mettere nel messaggio: i metodi che chi paga usa da sé
  const comePagare = metodi
    .filter((m) => m.selfService && m.istruzioni)
    .map((m) => `${m.nome}: ${m.istruzioni}`)
    .join('\n');

  /**
   * Il sollecito parte dal telefono di chi gestisce la cassa, con il suo
   * WhatsApp: il collegamento del gestionale è il numero del club, e una quota
   * del corso la ricorda chi lo tiene. Il messaggio arriva già scritto, e si
   * manda solo a chi ha dato il consenso alle comunicazioni, come fa il club.
   */
  const sollecito = (p: (typeof pagamenti)[number]) => {
    const aperta = p.status === 'DA_PAGARE' || p.status === 'PARZIALE';
    if (p.tipo === 'RIMBORSO' || !aperta || p.dichiaratoIl) return null;
    const numero = numeroInternazionale(p.user.telefono);
    if (!numero || !p.user.consensoComunicaz) return { link: null };
    const resto = Number(p.importo) - Number(p.pagato);
    const testo = [
      `Ciao ${p.user.nome}, ti ricordo la quota «${p.descrizione}» di ${fmtEuro(resto)}` +
        (p.scadenza ? `, in scadenza il ${fmtDate(p.scadenza)}.` : '.'),
      comePagare ? `Puoi pagare così:\n${comePagare}` : null,
      'Quando hai pagato, segnalalo nel gestionale da «I miei pagamenti». Grazie!',
    ]
      .filter(Boolean)
      .join('\n\n');
    return { link: `https://wa.me/${numero}?text=${encodeURIComponent(testo)}` };
  };

  const indirizzo = (f: Filtro) =>
    `/cassa?${new URLSearchParams({ ...(casse.length > 1 ? { cassa: cassa.id } : {}), filtro: f, ...(arch.periodo ? { archivio: arch.periodo.id } : {}) })}`;

  return (
    <>
      <Intestazione
        titolo={cassa.nome}
        sottotitolo="Cassa privata: i pagamenti che finiscono qui, le entrate e uscite a mano, il saldo. Quelli del club restano nella sua"
        azioni={
          <div className="flex flex-wrap items-center gap-2">
            <PulsantiMovimento cassaId={cassa.id} metodi={registro.metodi} operatori={operatori} />
            <BottoneVersamentoCredito
              cassaId={cassa.id}
              persone={persone}
              metodi={metodi}
              etichetta="Registra credito"
              className="btn-ghost"
            />
          </div>
        }
      />

      {/* I metodi li configura chi gestisce la cassa: l'IBAN è il suo, e sa
          lui dove vuole i soldi. In cima ma chiusi, con i loro nomi in vista:
          si toccano di rado, e se mancano lo dice la card stessa. */}
      <MetodiCassa cassa={cassa} metodi={tuttiMetodi} richiudibile />

      <SceltaArchivio
        vista={arch}
        percorso="/cassa"
        parametri={{ cassa: cassa.id, filtro: sp.filtro, origine: sp.origine }}
      />

      {!cassa.attiva && (
        <p className="mb-4 rounded-md border border-line bg-surface2 px-4 py-2.5 text-xs text-muted">
          Questa cassa è spenta: non riceve quote nuove, ma quelle che ci sono restano qui.
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica
          etichetta="Da incassare"
          valore={fmtEuro(daIncassare)}
          dettaglio={`${aperte.length} ${aperte.length === 1 ? 'quota aperta' : 'quote aperte'}`}
          tono={daIncassare > 0 ? 'warn' : 'ok'}
        />
        <Statistica
          etichetta="Da confermare"
          valore={daConfermare}
          dettaglio="hanno detto di aver pagato"
          tono={daConfermare > 0 ? 'warn' : 'neutro'}
        />
        <Statistica
          etichetta="Saldo di cassa"
          valore={fmtEuro(registro.conti.saldo)}
          dettaglio={`${fmtEuro(incassato)} incassati · entrate e uscite a mano comprese`}
          tono={registro.conti.saldo >= 0 ? 'ok' : 'danger'}
        />
        <Statistica
          etichetta="Crediti"
          valore={fmtEuro(credito)}
          dettaglio="versati e non ancora usati"
          tono={credito > 0 ? 'ok' : 'neutro'}
        />
      </div>

      <OspitiInCassa cassaId={cassa.id} />
      <CreditiCassa cassaId={cassa.id} persone={persone} metodi={metodi} />

      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(FILTRI) as Filtro[]).map((f) => (
          <Link
            key={f}
            href={indirizzo(f)}
            className={`rounded-md border px-3 py-1.5 text-xs ${
              filtro === f ? 'border-nvg/40 bg-nvg/10 text-nvg' : 'border-line text-muted'
            }`}
          >
            {FILTRI[f]}
            {f === 'dagestire' && inSospeso > 0 && (
              <span className="num ml-1.5 rounded-full bg-warn/25 px-1.5 text-[10px] text-warn">
                {inSospeso}
              </span>
            )}
          </Link>
        ))}
      </div>

      {pagamenti.length === 0 ? (
        <Vuoto testo="Nessun pagamento in questa vista." />
      ) : (
        // divisi per attività: «del Corso CQB chi manca?» si legge a colpo d'occhio
        <div className="space-y-6">
          {gruppiDellaVista(pagamenti, perData).map((g) => (
            <section key={g.chiave}>
              <TitoloGruppo gruppo={g} />
              <Elenco
                cards={g.righe.map((p) => (
                  <div key={p.id} className="card">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="break-words font-medium">
                          <Persona persona={perAvatar(p.user, p.userId)}>
                            {nomeCompleto(p.user)}
                          </Persona>
                        </h3>
                        <p className="break-words text-xs text-muted">{p.descrizione}</p>
                      </div>
                      <Stato pagamento={p} />
                    </div>
                    {/* sul telefono i pulsanti vanno a capo sotto l'importo invece di
                  uscire dalla card */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <span className="num text-sm">
                        {fmtEuro(Number(p.pagato))} / {fmtEuro(Number(p.importo))}
                      </span>
                      <span className="flex flex-wrap items-center justify-end gap-2">
                        <Sollecita invito={sollecito(p)} />
                        <FuoriGestionale pagamento={p} />
                        {(p.status === 'DA_PAGARE' || p.status === 'PARZIALE') &&
                          p.dichiaratoIl && (
                            <AnnullaSegnalazione id={p.id} descrizione={p.descrizione} />
                          )}
                        <AnnullaIncasso pagamento={p} />
                        <Incassa
                          pagamento={p}
                          metodi={metodi}
                          credito={creditoDi.get(p.userId) ?? 0}
                        />
                      </span>
                    </div>
                  </div>
                ))}
                tabella={
                  <table className="tabella">
                    <thead>
                      <tr>
                        <th>Chi</th>
                        <th>Voce</th>
                        <th>Scadenza</th>
                        <th>Importo</th>
                        <th>Incassato</th>
                        <th>Stato</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.righe.map((p) => (
                        <tr key={p.id}>
                          <td className="font-medium">
                            <Persona persona={perAvatar(p.user, p.userId)}>
                              {nomeCompleto(p.user)}
                            </Persona>
                          </td>
                          <td>
                            {p.descrizione}
                            {p.metodo && (
                              <span className="block text-[11px] text-muted">{p.metodo.nome}</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap text-muted num">
                            {fmtDate(p.scadenza)}
                          </td>
                          <td className="whitespace-nowrap num">{fmtEuro(Number(p.importo))}</td>
                          <td className="whitespace-nowrap num text-muted">
                            {fmtEuro(Number(p.pagato))}
                          </td>
                          <td>
                            <Stato pagamento={p} />
                          </td>
                          <td className="whitespace-nowrap text-right">
                            <span className="flex items-center justify-end gap-2">
                              <Sollecita invito={sollecito(p)} />
                              <FuoriGestionale pagamento={p} />
                              {(p.status === 'DA_PAGARE' || p.status === 'PARZIALE') &&
                                p.dichiaratoIl && (
                                  <AnnullaSegnalazione id={p.id} descrizione={p.descrizione} />
                                )}
                              <AnnullaIncasso pagamento={p} />
                              <Incassa
                                pagamento={p}
                                metodi={metodi}
                                credito={creditoDi.get(p.userId) ?? 0}
                              />
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                }
              />
            </section>
          ))}
        </div>
      )}

      {/* il registro di questa cassa: quote incassate e movimenti a mano */}
      <div className="mt-10">
        <RegistroCassa
          voci={voci}
        vuoto={
          arch.periodo
            ? `Nessun movimento nella stagione ${arch.periodo.nome}.`
            : arch.chiusi.length
              ? 'Nessun movimento dopo le stagioni chiuse: quelli di prima sono nell’archivio, qui sopra.'
              : undefined
        }
          origine={origine}
          indirizzo={(o) =>
            `/cassa?${new URLSearchParams({ cassa: cassa.id, ...(o === 'tutte' ? {} : { origine: o }), ...(arch.periodo ? { archivio: arch.periodo.id } : {}) })}`
          }
          modificabile
          metodi={registro.metodi}
          operatori={operatori}
        />
      </div>
    </>
  );
}

function Stato({
  pagamento,
}: {
  pagamento: {
    id: string;
    status: string;
    tipo: string;
    dichiaratoIl: Date | null;
    pagatoIl: Date | null;
    allegatoPath?: string | null;
    allegatoTitolo?: string | null;
  };
}) {
  if (
    (pagamento.status === 'DA_PAGARE' || pagamento.status === 'PARZIALE') &&
    pagamento.dichiaratoIl
  ) {
    return (
      <span className="text-right">
        <Badge tono="info">Da confermare</Badge>
        <span className="num mt-0.5 block text-[11px] text-muted">
          segnalato {fmtDate(pagamento.dichiaratoIl)}
        </span>
        <LinkAllegatoPagamento pagamento={pagamento} />
      </span>
    );
  }
  return (
    <span className="text-right">
      <Badge tono={tonoPagamento[pagamento.status] ?? 'neutro'}>
        {pagamento.tipo === 'RIMBORSO' && pagamento.status !== 'PAGATO'
          ? 'rimborso da erogare'
          : umanizza(pagamento.status)}
      </Badge>
      {pagamento.pagatoIl && (
        <span className="num mt-0.5 block text-[11px] text-muted">
          il {fmtDate(pagamento.pagatoIl)}
        </span>
      )}
    </span>
  );
}

/**
 * La conferma dell'incasso: importo, data e metodo, già compilati con quello
 * che ha dichiarato chi ha pagato. Niente «elimina»: una quota del corso non
 * sparisce con un clic, e quelle che non servono più le toglie l'attività da
 * sola quando uno smette di parteciparvi.
 */
function Incassa({
  pagamento,
  metodi,
  credito,
}: {
  pagamento: {
    id: string;
    tipo: string;
    status: string;
    importo: unknown;
    pagato: unknown;
    descrizione: string;
    dichiaratoIl: Date | null;
    allegatoPath?: string | null;
    allegatoTitolo?: string | null;
    metodoId: string | null;
  };
  metodi: { id: string; nome: string }[];
  /** Il credito della persona in questa cassa: all'incasso si propone per primo. */
  credito: number;
}) {
  const rimborso = pagamento.tipo === 'RIMBORSO';
  // una quota pagata che non serve più (attività annullata…) resta in cassa
  // come credito di chi l'ha pagata; da un rimborso, se preferisce tenerli
  const inCredito = (
    <AzioneBottone
      azione={trasformaInCredito}
      valori={{ id: pagamento.id }}
      conferma={
        rimborso
          ? 'Niente rimborso: i soldi restano in cassa come credito della persona. Procedere?'
          : 'Trasformare questa quota pagata in credito? La quota si chiude e i soldi restano alla persona, da spendere su un’altra attività.'
      }
      icona="freccia"
      className="btn-ghost btn-sm"
    >
      Credito
    </AzioneBottone>
  );

  if (
    pagamento.status === 'PAGATO' ||
    pagamento.status === 'ANNULLATO' ||
    pagamento.status === 'NON_GESTITO'
  ) {
    if (pagamento.status === 'PAGATO' && !rimborso && Number(pagamento.pagato) > 0) {
      return inCredito;
    }
    return <span className="text-xs text-muted">—</span>;
  }

  const dovuto = Number(pagamento.importo);

  return (
    <>
      <BottoneModale
        etichetta={rimborso ? 'Eroga' : 'Incassa'}
        icona="incassa"
        titolo={`${rimborso ? 'Eroga il rimborso' : 'Registra l’incasso'} · ${pagamento.descrizione}`}
        className="btn-ghost btn-sm"
      >
        <FormAzione azione={segnaPagato}>
          <input type="hidden" name="id" value={pagamento.id} />

          {pagamento.dichiaratoIl && (
            <p className="rounded-md border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
              Ha segnalato il pagamento il {fmtDate(pagamento.dichiaratoIl)}. Controlla che sia
              arrivato e conferma. <LinkAllegatoPagamento pagamento={pagamento} />
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Campo label={rimborso ? 'Erogato (€)' : 'Incassato (€)'}>
              <input
                name="pagato"
                type="number"
                step="0.01"
                min="0"
                max={dovuto}
                defaultValue={dovuto}
                className="input"
              />
            </Campo>

            <Campo label="Data">
              <input
                type="date"
                name="pagatoIl"
                defaultValue={inputDate(pagamento.dichiaratoIl ?? new Date())}
                className="input"
              />
            </Campo>

            <Campo label="Metodo">
              <select
                name="metodoId"
                // col credito già scelto, se ne ha e non ha segnalato un
                // pagamento fatto in un altro modo
                defaultValue={
                  credito > 0 && !rimborso && !pagamento.dichiaratoIl
                    ? 'CREDITO'
                    : (pagamento.metodoId ?? '')
                }
                className="input"
              >
                {credito > 0 && !rimborso && (
                  <option value="CREDITO">Credito · {fmtEuro(credito)} disponibili</option>
                )}
                <option value="">— non indicato —</option>
                {metodi.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </Campo>
          </div>

          <Campo label="Note" span>
            <input name="note" className="input" placeholder="Riferimento, numero ricevuta…" />
          </Campo>

          <Invia icona="incassa">{rimborso ? 'Registra l’erogazione' : 'Registra l’incasso'}</Invia>
          <p className="text-xs text-muted">
            Un importo inferiore al dovuto resta come acconto. Registrato per sbaglio? «Annulla
            incasso» lo riporta indietro.
          </p>
        </FormAzione>
      </BottoneModale>
      {rimborso && inCredito}
    </>
  );
}

/** Il sollecito dal WhatsApp di chi gestisce la cassa: si apre con il messaggio già scritto. */
function Sollecita({ invito }: { invito: { link: string | null } | null }) {
  if (!invito) return null;
  if (!invito.link) {
    return (
      <span
        className="text-[11px] text-muted"
        title="Senza numero in scheda o senza consenso alle comunicazioni"
      >
        non sollecitabile
      </span>
    );
  }
  return (
    <a href={invito.link} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
      <Icona nome="whatsapp" size={15} />
      Sollecita
    </a>
  );
}

/** «Non gestito» e il suo ripensamento, come in Pagamenti. */
function FuoriGestionale({
  pagamento,
}: {
  pagamento: { id: string; tipo: string; status: string; pagato: unknown };
}) {
  if (pagamento.status === 'NON_GESTITO') {
    return (
      <AzioneBottone
        azione={tornaDaGestire}
        valori={{ id: pagamento.id }}
        icona="riapri"
        className="btn-ghost btn-sm"
      >
        Torna da gestire
      </AzioneBottone>
    );
  }
  if (
    pagamento.status !== 'DA_PAGARE' ||
    pagamento.tipo === 'RIMBORSO' ||
    Number(pagamento.pagato) > 0
  ) {
    return null;
  }
  return (
    <AzioneBottone
      azione={segnaNonGestito}
      valori={{ id: pagamento.id }}
      conferma="Segnarla come gestita fuori dal gestionale? Conterà come pagata, ma in cassa non entrerà niente."
      icona="annulla"
      className="btn-ghost btn-sm"
    >
      Non gestito
    </AzioneBottone>
  );
}
