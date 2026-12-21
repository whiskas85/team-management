import { linkVedi } from '@/lib/vedi';
import { Persona } from '@/components/Persona';
import { puo } from '@/lib/permessi';
import { soloAtleti } from '@/lib/ruoli';
import Link from 'next/link';
import type { StatoOperatore } from '@prisma/client';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { elencoOperatori } from '@/lib/query';
import { GIORNI_PREAVVISO_SCADENZA, statoEffettivo, tonoCertificato } from '@/lib/domain';
import { fmtDate, giorniA, inputDate, nomeCompleto, perAvatar, umanizza } from '@/lib/format';
import { Badge, Campo, Elenco, Intestazione, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { DateCertificato } from '@/components/DateCertificato';
import { Icona } from '@/components/Icona';
import {
  approvaCertificato,
  correggiCertificato,
  caricaCertificato,
  eliminaCertificato,
  rifiutaCertificato,
} from '@/actions/certificati';
import { BottoneElimina, CardRiga } from '@/components/CardRiga';
import { BarraSchede, SchedaLog, SchedaMail, SchedaWhatsapp } from './schede';
import { CampoFile } from '@/components/CampoFile';
import {
  ACCETTA_CERTIFICATO,
  ESTENSIONI_CERTIFICATO,
  MAX_CERTIFICATO_BYTES,
  MEGA_CERTIFICATO,
} from '@/lib/certificato';
import { TendinaCerca } from '@/components/TendinaCerca';

const FILTRI = {
  // La vista d'ingresso: quello che chiede di fare qualcosa — da vagliare,
  // scaduti, in scadenza. Se non c'è niente, i prossimi a scadere.
  nota: 'Da guardare',
  attesa: 'Da vagliare',
  scadenza: 'In scadenza',
  scaduti: 'Scaduti',
  // Chi un certificato non l'ha mai caricato non ha una riga da nessuna parte,
  // e per questo da questa pagina era invisibile: si vedevano i certificati,
  // non le persone senza. Ma «non ce l'ha ancora» e «ce l'ha scaduto» sono lo
  // stesso problema per chi deve schierare — anzi il primo è peggio, perché
  // non se ne accorge nessuno.
  mancanti: 'Senza certificato',
  validi: 'Validi',
  tutti: 'Tutti',
} as const;

type Filtro = keyof typeof FILTRI;

function condizione(filtro: Filtro) {
  const ora = new Date();
  const limite = new Date(Date.now() + GIORNI_PREAVVISO_SCADENZA * 86400000);
  switch (filtro) {
    case 'nota':
      return {
        OR: [
          { status: 'IN_ATTESA' as const },
          { status: { in: ['VALIDO' as const, 'SCADUTO' as const] }, scadeIl: { lte: limite } },
        ],
      };
    case 'attesa':
      return { status: 'IN_ATTESA' as const };
    case 'scadenza':
      return { status: 'VALIDO' as const, scadeIl: { gte: ora, lte: limite } };
    case 'scaduti':
      return {
        OR: [{ status: 'SCADUTO' as const }, { status: 'VALIDO' as const, scadeIl: { lt: ora } }],
      };
    case 'validi':
      return { status: 'VALIDO' as const, scadeIl: { gte: ora } };
    default:
      return {};
  }
}

export default async function CertificatiPage({
  searchParams,
}: {
  searchParams: Promise<{ filtro?: string; scheda?: string; canale?: string; q?: string }>;
}) {
  const me = await requirePermesso('certificati.gestisci');
  const sp = await searchParams;

  // tre schede: i certificati, le email automatiche, i messaggi WhatsApp
  // (questi solo per l'admin, come la pagina Messaggi da cui vengono)
  const schede = [
    { chiave: 'certificati', titolo: 'Certificati' },
    { chiave: 'mail', titolo: 'Mail' },
    ...(puo(me, 'certificati.whatsapp') ? [{ chiave: 'whatsapp', titolo: 'WhatsApp' }] : []),
    { chiave: 'log', titolo: 'Log' },
  ];
  const scheda = schede.some((x) => x.chiave === sp.scheda) ? sp.scheda! : 'certificati';
  const barra = <BarraSchede schede={schede} attiva={scheda} />;

  if (scheda === 'mail') {
    return (
      <>
        <Intestazione titolo="Certificati medici" sottotitolo="Le email automatiche" />
        {barra}
        <SchedaMail />
      </>
    );
  }
  if (scheda === 'log') {
    return (
      <>
        <Intestazione titolo="Certificati medici" sottotitolo="Cosa è partito, e a chi" />
        {barra}
        <SchedaLog canale={sp.canale} cerca={sp.q} />
      </>
    );
  }
  if (scheda === 'whatsapp') {
    return (
      <>
        <Intestazione titolo="Certificati medici" sottotitolo="I messaggi WhatsApp" />
        {barra}
        <SchedaWhatsapp meId={me.id} />
      </>
    );
  }

  const filtro = (Object.keys(FILTRI).includes(sp.filtro ?? '') ? sp.filtro : 'nota') as Filtro;

  // Chi in rosa non ha **nessun** certificato caricato. Si conta sempre, anche
  // guardando un'altra vista: è il numero che nessuno andrebbe a cercare, e
  // messo sul filtro si vede senza doverci pensare. Solo gli atleti: agli
  // altri il certificato non si chiede, e in questo elenco sarebbero nomi da
  // saltare ogni volta (è la regola di `devePortareCertificato`).
  const senzaCertificato = {
    stato: { in: ['SQUADRA', 'SOSPESO'] as StatoOperatore[] },
    ...soloAtleti,
    certificates: { none: {} },
  };

  const [trovati, mancanti, operatori, inAttesa, ultimeScadenze] = await Promise.all([
    filtro === 'mancanti'
      ? []
      : prisma.medicalCertificate.findMany({
          where: condizione(filtro),
          orderBy: [{ status: 'asc' }, { scadeIl: 'asc' }],
          include: {
            user: { select: { id: true, nome: true, cognome: true, callsign: true } },
          },
        }),
    prisma.user.findMany({
      where: senzaCertificato,
      orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
      select: { id: true, nome: true, cognome: true, callsign: true, stato: true },
    }),
    elencoOperatori(true),
    prisma.medicalCertificate.count({ where: { status: 'IN_ATTESA' } }),
    // la scadenza più lontana fra i validi di ognuno: dice chi ha già rinnovato
    filtro === 'nota'
      ? prisma.medicalCertificate.groupBy({
          by: ['userId'],
          where: { status: 'VALIDO' },
          _max: { scadeIl: true },
        })
      : [],
  ]);

  /*
   * «Da guardare»: uno scaduto o in scadenza di chi ha già il nuovo non è
   * degno di nota — è storia. Restano quelli da vagliare e, per ognuno,
   * l'ultimo certificato se è scaduto o sta per scadere. I da vagliare in
   * cima, poi per scadenza.
   */
  let certificati = trovati;
  let prossimi = false;
  if (filtro === 'nota') {
    const ultima = new Map(ultimeScadenze.map((u) => [u.userId, u._max.scadeIl?.getTime() ?? 0]));
    certificati = trovati
      .filter(
        (c) =>
          c.status === 'IN_ATTESA' ||
          !c.scadeIl ||
          (ultima.get(c.userId) ?? 0) <= c.scadeIl.getTime(),
      )
      .sort(
        (a, b) =>
          Number(b.status === 'IN_ATTESA') - Number(a.status === 'IN_ATTESA') ||
          (a.scadeIl?.getTime() ?? 0) - (b.scadeIl?.getTime() ?? 0),
      );
    // niente da sistemare: si guarda avanti, ai prossimi a scadere
    if (certificati.length === 0) {
      prossimi = true;
      certificati = await prisma.medicalCertificate.findMany({
        where: { status: 'VALIDO', scadeIl: { gte: new Date() } },
        orderBy: { scadeIl: 'asc' },
        take: 15,
        include: { user: { select: { id: true, nome: true, cognome: true, callsign: true } } },
      });
    }
  }

  return (
    <>
      <Intestazione
        titolo="Certificati medici"
        sottotitolo={`${inAttesa} da approvare · preavviso scadenza ${GIORNI_PREAVVISO_SCADENZA} giorni`}
        azioni={
          <BottoneModale
            etichetta="Carica per un operatore"
            icona="carica"
            titolo="Carica certificato"
          >
            <FormAzione azione={caricaCertificato}>
              <Campo label="Operatore *">
                <TendinaCerca
                  name="userId"
                  required
                  cerca="Cerca una persona…"
                  opzioni={operatori.map((g) => ({
                    valore: g.id,
                    etichetta: `${g.cognome} ${g.nome}` + (g.callsign ? ` · ${g.callsign}` : ''),
                  }))}
                />
              </Campo>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Campo label="Tipo">
                  <select name="tipo" className="input" defaultValue="NON_AGONISTICO">
                    <option value="NON_AGONISTICO">Non agonistico</option>
                    <option value="AGONISTICO">Agonistico</option>
                  </select>
                </Campo>
                <DateCertificato />
              </div>
              <CampoFile
                label="File *"
                required
                accept={ACCETTA_CERTIFICATO}
                estensioni={ESTENSIONI_CERTIFICATO}
                maxBytes={MAX_CERTIFICATO_BYTES}
                aiuto={`PDF o foto, fino a ${MEGA_CERTIFICATO} MB.`}
              />
              <Invia icona="carica">Carica</Invia>
            </FormAzione>
          </BottoneModale>
        }
      />

      {barra}

      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(FILTRI) as Filtro[]).map((f) => (
          <Link
            key={f}
            href={`/admin/certificati?filtro=${f}`}
            className={`rounded-md border px-3 py-1.5 text-xs ${
              filtro === f ? 'border-nvg/40 bg-nvg/10 text-nvg' : 'border-line text-muted'
            }`}
          >
            {FILTRI[f]}
            {/* quanti sono si legge senza entrarci: un elenco che non si apre
                non avvisa nessuno */}
            {f === 'nota' && filtro === 'nota' && !prossimi && certificati.length > 0 && (
              <span className="num ml-1.5 rounded-full bg-warn/20 px-1.5 text-[10px] text-warn">
                {certificati.length}
              </span>
            )}
            {f === 'mancanti' && mancanti.length > 0 && (
              <span className="num ml-1.5 rounded-full bg-danger/20 px-1.5 text-[10px] text-danger">
                {mancanti.length}
              </span>
            )}
          </Link>
        ))}

        {/* Lo scarico in blocco segue la vista: chi ha in mente una selezione
            la fa con i filtri qui accanto, e il pulsante porta via esattamente
            quello che sta guardando. Sui «senza certificato» non compare: non
            c'è niente da portare via, è un elenco di persone, non di file. */}
        {filtro !== 'mancanti' && filtro !== 'nota' && certificati.length > 0 && (
          <a
            href={`/api/certificati/zip?filtro=${filtro}`}
            className="btn-ghost btn-sm ml-auto"
            download
          >
            <Icona nome="scarica" size={15} />
            Scarica tutti ({certificati.length})
          </a>
        )}
      </div>

      {filtro === 'mancanti' ? (
        mancanti.length === 0 ? (
          <Vuoto testo="Sono tutti coperti: fra gli atleti in rosa non c'è nessuno senza certificato caricato." />
        ) : (
          <>
            <div className="mb-4 rounded-md border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              <strong>
                {mancanti.length === 1
                  ? 'Un atleta in rosa non ha mai caricato un certificato'
                  : `${mancanti.length} atleti in rosa non hanno mai caricato un certificato`}
              </strong>
              . Senza, non si segnano alle attività che lo richiedono: se ne accorgono la domenica
              mattina, ed è tardi.
            </div>

            <Elenco
              cards={mancanti.map((o) => (
                <div key={o.id} className="card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="break-words font-medium">
                        <Persona persona={perAvatar(o)}>{nomeCompleto(o)}</Persona>
                      </h3>
                      <p className="text-xs text-muted">{umanizza(o.stato)}</p>
                    </div>
                    <Badge tono="danger">mancante</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                    <AzioniMancante operatore={o} />
                  </div>
                </div>
              ))}
              tabella={
                <table className="tabella">
                  <thead>
                    <tr>
                      <th>Operatore</th>
                      <th>Stato</th>
                      <th>Certificato</th>
                      <th>Azioni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mancanti.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Persona
                            persona={{
                              id: o.id,
                              nome: o.nome,
                              cognome: o.cognome,
                              callsign: o.callsign,
                            }}
                            size="sm"
                            soloAvatar
                            className="mr-2"
                          />
                          <Link
                            href={`/admin/operatori/${o.id}`}
                            className="font-medium hover:text-nvg"
                          >
                            {o.cognome} {o.nome}
                          </Link>
                          {o.callsign && (
                            <span className="num text-[11px] text-muted"> · {o.callsign}</span>
                          )}
                        </td>
                        <td className="text-muted">{umanizza(o.stato)}</td>
                        <td>
                          <Badge tono="danger">mai caricato</Badge>
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex gap-2">
                            <AzioniMancante operatore={o} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              }
            />
          </>
        )
      ) : certificati.length === 0 ? (
        <Vuoto testo="Nessun certificato in questa vista." />
      ) : (
        <>
          {filtro === 'nota' &&
            (prossimi ? (
              <div className="mb-4 rounded-md border border-nvg/40 bg-nvg/10 px-4 py-3 text-sm text-nvg">
                Tutto a posto: niente da vagliare, nessuno scaduto o in scadenza nei prossimi{' '}
                {GIORNI_PREAVVISO_SCADENZA} giorni. Questi sono i prossimi a scadere.
              </div>
            ) : (
              <p className="mb-3 text-xs text-muted">
                Da vagliare, scaduti e in scadenza nei prossimi {GIORNI_PREAVVISO_SCADENZA} giorni.
                Chi ha già rinnovato non compare.
              </p>
            ))}
          <Elenco
            cards={certificati.map((c) => {
              const stato = statoEffettivo(c);
              return (
                <CardRiga
                  key={c.id}
                  card
                  titolo={
                    <Persona persona={perAvatar(c.user, c.userId)}>{nomeCompleto(c.user)}</Persona>
                  }
                  sottotitolo={<span className="num">scade {fmtDate(c.scadeIl)}</span>}
                  elimina={<EliminaCertificato cert={c} stato={stato} />}
                  azioni={
                    <>
                      <Allegato cert={c} />
                      <Correggi cert={c} />
                    </>
                  }
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <TipoCertificato tipo={c.tipo} />
                      <Badge tono={tonoCertificato[stato]}>{umanizza(stato)}</Badge>
                    </div>
                    <Vaglio cert={c} stato={stato} />
                  </div>
                </CardRiga>
              );
            })}
            tabella={
              <table className="tabella">
                <thead>
                  <tr>
                    <th>Operatore</th>
                    <th>Tipo</th>
                    <th>Rilascio</th>
                    <th>Scadenza</th>
                    <th>Stato</th>
                    <th>Azioni</th>
                  </tr>
                </thead>
                <tbody>
                  {certificati.map((c) => {
                    const stato = statoEffettivo(c);
                    const g = giorniA(c.scadeIl);
                    return (
                      <tr key={c.id}>
                        <td>
                          <Link
                            href={`/admin/operatori/${c.user.id}`}
                            className="font-medium hover:text-nvg"
                          >
                            {c.user.cognome} {c.user.nome}
                          </Link>
                        </td>
                        <td>
                          <TipoCertificato tipo={c.tipo} />
                        </td>
                        <td className="whitespace-nowrap text-muted num">
                          {fmtDate(c.rilasciatoIl)}
                        </td>
                        <td className="whitespace-nowrap num">
                          {fmtDate(c.scadeIl)}
                          {stato === 'VALIDO' &&
                            g !== null &&
                            (prossimi || g <= GIORNI_PREAVVISO_SCADENZA) && (
                              <span
                                className={`block text-[11px] ${g <= GIORNI_PREAVVISO_SCADENZA ? 'text-warn' : 'text-muted'}`}
                              >
                                fra {g} giorni
                              </span>
                            )}
                        </td>
                        <td>
                          <Badge tono={tonoCertificato[stato]}>{umanizza(stato)}</Badge>
                        </td>
                        <td className="min-w-[320px]">
                          <Azioni cert={c} stato={stato} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            }
          />
        </>
      )}
    </>
  );
}

type CertInAzione = {
  id: string;
  tipo: string;
  rilasciatoIl: Date | null;
  scadeIl: Date | null;
  motivoRifiuto: string | null;
};

/** Nella tabella, su desktop: tutto in una cella, cestino compreso. */
function Azioni({ cert, stato }: { cert: CertInAzione; stato: string }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Allegato cert={cert} />
        <Correggi cert={cert} />
        <EliminaCertificato cert={cert} stato={stato} />
      </div>
      <Vaglio cert={cert} stato={stato} />
    </div>
  );
}

function Allegato({ cert }: { cert: CertInAzione }) {
  return (
    <>
      <a href={linkVedi(`/api/certificati/${cert.id}`, 'Certificato')} className="btn-ghost btn-sm">
        <Icona nome="apri" size={15} /> Apri allegato
      </a>

      {/* Aprire serve a guardare se è quello giusto — anche subito dopo
          averlo approvato — scaricare serve a tenerselo: il file esce col
          cognome, il nome e la scadenza nel titolo, non come IMG_4471. */}
      <a href={`/api/certificati/${cert.id}?scarica=1`} className="btn-ghost btn-sm" download>
        <Icona nome="scarica" size={15} /> Scarica
      </a>
    </>
  );
}

/**
 * Agonistico in verde, non agonistico in giallo: chi approva deve accorgersi
 * a colpo d'occhio di un non agonistico, che non basta per tutte le attività.
 */
function TipoCertificato({ tipo }: { tipo: string }) {
  return tipo === 'AGONISTICO' ? (
    <Badge tono="ok">Agonistico</Badge>
  ) : (
    <Badge tono="warn">Non agonistico</Badge>
  );
}

/**
 * Tipo e data scritti male da chi l'ha caricato («non agonistico» per un
 * agonistico): si correggono guardando il documento, anche dopo
 * l'approvazione, senza farlo ricaricare.
 */
function Correggi({ cert }: { cert: CertInAzione }) {
  return (
    <BottoneModale
      etichetta="Correggi"
      icona="modifica"
      titolo="Correggi il certificato"
      className="btn-ghost btn-sm"
    >
      <FormAzione azione={correggiCertificato}>
        <input type="hidden" name="id" value={cert.id} />
        <p className="text-sm text-muted">
          Se chi l’ha caricato ha sbagliato il tipo o la data, correggili qui guardando il
          documento. Lo stato non cambia: se era approvato, resta approvato.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Campo label="Tipo">
            <select name="tipo" className="input" defaultValue={cert.tipo}>
              <option value="NON_AGONISTICO">Non agonistico</option>
              <option value="AGONISTICO">Agonistico</option>
            </select>
          </Campo>
          <DateCertificato rilascioIniziale={inputDate(cert.rilasciatoIl)} />
        </div>
        <PiedeFinestra>
          <Invia icona="salva">Salva</Invia>
        </PiedeFinestra>
      </FormAzione>
    </BottoneModale>
  );
}

/**
 * Un doppione si toglie, non si boccia: rifiutarlo lascerebbe in elenco una
 * riga rossa che racconta una bocciatura mai avvenuta.
 */
function EliminaCertificato({ cert, stato }: { cert: CertInAzione; stato: string }) {
  return (
    <BottoneElimina
      azione={eliminaCertificato}
      valori={{ id: cert.id }}
      conferma={
        stato === 'VALIDO'
          ? 'Eliminare questo certificato? Era valido: se è l’unico, la persona risulterà scoperta.'
          : 'Eliminare questo certificato? Sparisce anche il file allegato.'
      }
      etichetta="Elimina il certificato"
    />
  );
}

/** Il motivo di un rifiuto, e — finché è da vagliare — approva o rifiuta. */
function Vaglio({ cert, stato }: { cert: CertInAzione; stato: string }) {
  return (
    <>
      {cert.motivoRifiuto && <p className="text-xs text-danger">Rifiutato: {cert.motivoRifiuto}</p>}

      {stato === 'IN_ATTESA' && (
        <div className="space-y-2">
          {/* prima di approvare: un non agonistico deve saltare all'occhio */}
          {cert.tipo !== 'AGONISTICO' && (
            <p className="rounded-md border border-warn/40 bg-warn/10 px-2.5 py-1.5 text-xs text-warn">
              È un certificato <strong>non agonistico</strong>: controlla che sia giusto prima di
              approvarlo. Se è sbagliato il tipo, usa «Correggi».
            </p>
          )}
          <FormAzione azione={approvaCertificato} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={cert.id} />
            <DateCertificato rilascioIniziale={inputDate(cert.rilasciatoIl)} compatto />
            <Invia className="btn-primary btn-sm" icona="approva">
              Approva
            </Invia>
          </FormAzione>

          <FormAzione azione={rifiutaCertificato} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={cert.id} />
            <input
              name="motivoRifiuto"
              className="input min-w-[160px] flex-1"
              placeholder="Motivo del rifiuto"
            />
            <Invia className="btn-danger btn-sm" icona="rifiuta">
              Rifiuta
            </Invia>
          </FormAzione>
        </div>
      )}
    </>
  );
}

/**
 * Cosa si può fare per chi il certificato non ce l'ha.
 *
 * Due strade, ed è giusto che siano due: **caricarlo qui** quando la persona
 * te l'ha mandato per messaggio — è il caso di gran lunga più frequente — o
 * aprire la sua scheda per il resto. La persona è già scelta: da un elenco di
 * chi manca, ricercarsi il nome in una tendina di venti è lavoro inutile.
 */
function AzioniMancante({
  operatore,
}: {
  operatore: { id: string; nome: string; cognome: string; callsign: string | null };
}) {
  return (
    <>
      <BottoneModale
        etichetta="Carica"
        icona="carica"
        titolo={`Certificato di ${nomeCompleto(operatore)}`}
        className="btn-primary btn-sm"
      >
        <FormAzione azione={caricaCertificato}>
          <input type="hidden" name="userId" value={operatore.id} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Campo label="Tipo">
              <select name="tipo" className="input" defaultValue="NON_AGONISTICO">
                <option value="NON_AGONISTICO">Non agonistico</option>
                <option value="AGONISTICO">Agonistico</option>
              </select>
            </Campo>
            <DateCertificato />
          </div>
          <CampoFile
            label="File *"
            required
            accept={ACCETTA_CERTIFICATO}
            estensioni={ESTENSIONI_CERTIFICATO}
            maxBytes={MAX_CERTIFICATO_BYTES}
            aiuto={`PDF o foto, fino a ${MEGA_CERTIFICATO} MB.`}
          />
          <Invia icona="carica">Carica</Invia>
        </FormAzione>
      </BottoneModale>

      <Link href={`/admin/operatori/${operatore.id}`} className="btn-ghost btn-sm">
        <Icona nome="apri" size={15} />
        Scheda
      </Link>
    </>
  );
}
