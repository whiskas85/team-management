import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, fmtEuro, inputDate } from '@/lib/format';
import {
  CAMPI_DATI,
  ETICHETTA_TAPPA,
  SELEZIONE_SEGNAPOSTI,
  avanzamento,
  campiDi,
  compila,
  includePratica,
  passoFatto,
  valoriSegnaposti,
  verificaPratica,
} from '@/lib/rinnovi';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { AzioneBottone } from '@/components/AzioneBottone';
import { BottoneModale } from '@/components/Modale';
import { FirmaDito } from '@/components/FirmaDito';
import { Rifiuta } from '@/components/RiquadroIscrizione';
import {
  accettaPratica,
  caricaFirmato,
  rifaiFirma,
  rispondiLettura,
  saltaFirma,
  salvaDatiPratica,
} from '@/actions/rinnovi';

export const dynamic = 'force-dynamic';

/**
 * La pratica di iscrizione, per chi si iscrive: quattro parti in ordine —
 * i dati, le letture, i documenti, la quota — con quella da fare in evidenza.
 * Il riquadro d'oro della pagina iniziale porta sempre qui, al punto giusto.
 */
export default async function PraticaPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  const { id } = await params;
  await verificaPratica(id).catch(() => null);
  const pr = await prisma.praticaIscrizione.findUnique({ where: { id }, include: includePratica });
  if (!pr || pr.userId !== me.id) notFound();
  const u = await prisma.user.findUnique({
    where: { id: me.id },
    select: {
      ...SELEZIONE_SEGNAPOSTI,
      emergenzaNome: true,
      emergenzaTel: true,
      gruppoSanguigno: true,
      allergie: true,
    },
  });
  if (!u) notFound();
  const valori = await valoriSegnaposti(u, pr.stagione.nome);
  const a = avanzamento(pr);
  const campi = campiDi(pr.modello.campi);
  const risposta = (passoId: string) => pr.risposte.find((r) => r.passoId === passoId);
  const letture = pr.modello.passi.filter((p) => p.tipo === 'LETTURA');
  const firme = pr.modello.passi.filter((p) => p.tipo === 'FIRMA');
  const titolo = `${pr.modello.tipo === 'ISCRIZIONE' ? 'Iscrizione' : 'Reiscrizione'} ${pr.stagione.nome}`;
  const aperta = pr.stato === 'ACCETTATA';

  return (
    <>
      <Link href="/dashboard" className="mb-4 inline-block text-xs text-muted hover:text-nvg">
        ← Home
      </Link>
      <Intestazione
        titolo={titolo}
        sottotitolo={pr.modello.nome}
        azioni={
          pr.stato === 'INVIATA' || pr.stato === 'ACCETTATA' ? (
            <Rifiuta id={pr.id} className="btn-ghost btn-sm" />
          ) : undefined
        }
      />

      {pr.stato === 'COMPLETATA' && (
        <div className="lingotto mb-6">
          <div className="lingotto-luce" aria-hidden />
          <p className="relative text-lg font-bold text-[#2b1f00]">
            Fatto: sei in squadra per il {pr.stagione.nome}.
          </p>
          <p className="relative text-sm text-[#3d2c00]">
            Completata il {fmtDate(pr.completataIl)}.
          </p>
        </div>
      )}
      {pr.stato === 'RIFIUTATA' && (
        <div className="card mb-6">
          <p className="text-sm">Hai rifiutato questa iscrizione il {fmtDate(pr.rifiutataIl)}.</p>
          <FormAzione azione={accettaPratica} className="mt-3">
            <input type="hidden" name="id" value={pr.id} />
            <Invia icona="approva">Ci ho ripensato: la accetto</Invia>
          </FormAzione>
        </div>
      )}
      {pr.stato === 'INVIATA' && (
        <div className="card mb-6">
          <p className="text-sm">Prima di tutto: la accetti?</p>
          <FormAzione azione={accettaPratica} className="mt-3">
            <input type="hidden" name="id" value={pr.id} />
            <Invia icona="approva">Accetta l’iscrizione</Invia>
          </FormAzione>
        </div>
      )}

      {aperta && (
        <div className="mb-5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface2">
            <div className="h-full rounded-full bg-nvg" style={{ width: `${a.percento}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {a.percento}% · ora: <span className="text-ink">{ETICHETTA_TAPPA[a.tappa]}</span>
          </p>
        </div>
      )}

      <div className="space-y-4">
        {/* ------------------------------------------------ 1. i dati */}
        <Parte
          id="dati"
          numero={1}
          titolo="I tuoi dati"
          fatto={a.dati}
          attiva={aperta && a.tappa === 'dati'}
        >
          {aperta ? (
            <FormAzione azione={salvaDatiPratica} restaAperto>
              <input type="hidden" name="id" value={pr.id} />
              <p className="text-[11px] text-muted">
                Già compilati con quelli che abbiamo: controllali e completa quelli che mancano.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {CAMPI_DATI.filter((c) => campi[c.chiave]).map((c) => {
                  const v = (u as Record<string, unknown>)[c.chiave];
                  const obbl = campi[c.chiave] === 'obbligatorio';
                  return (
                    <Campo key={c.chiave} label={`${c.etichetta}${obbl ? ' *' : ''}`}>
                      <input
                        name={c.chiave}
                        required={obbl}
                        type={c.tipo === 'data' ? 'date' : c.tipo === 'tel' ? 'tel' : 'text'}
                        defaultValue={
                          c.tipo === 'data'
                            ? inputDate(v as Date | null)
                            : ((v as string | null) ?? '')
                        }
                        maxLength={c.tipo === 'cf' ? 16 : c.tipo === 'prov' ? 2 : undefined}
                        className={`input ${c.tipo === 'cf' || c.tipo === 'prov' ? 'uppercase' : ''}`}
                      />
                    </Campo>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <Invia icona="salva">{a.dati ? 'Aggiorna i dati' : 'Conferma i dati'}</Invia>
              </div>
            </FormAzione>
          ) : (
            <p className="text-sm text-muted">
              {a.dati ? `Confermati il ${fmtDate(pr.datiIl)}.` : 'Da fare.'}
            </p>
          )}
        </Parte>

        {/* ------------------------------------------------ 2. le letture */}
        {letture.length > 0 && (
          <Parte
            id="letture"
            numero={2}
            titolo="Da leggere"
            fatto={a.letture.fatte === a.letture.totale}
            attiva={aperta && a.tappa === 'letture'}
            conto={`${a.letture.fatte}/${a.letture.totale}`}
          >
            <div className="space-y-4">
              {letture.map((p) => {
                const r = risposta(p.id);
                return (
                  <div key={p.id} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{p.titolo}</p>
                      {r?.accettato === true && <Badge tono="ok">Accettato</Badge>}
                      {r?.accettato === false && <Badge>Non accettato</Badge>}
                      {!r && !p.obbligatorio && <Badge>Facoltativo</Badge>}
                    </div>
                    <div className="mt-2 text-sm">
                      <Markdown testo={compila(p.testo, valori)} />
                    </div>
                    {aperta && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <AzioneBottone
                          azione={rispondiLettura}
                          valori={{ id: pr.id, passoId: p.id, accetto: '1' }}
                          icona="approva"
                          className={
                            r?.accettato === true ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'
                          }
                        >
                          {p.obbligatorio ? 'Ho letto e accetto' : 'Sì, acconsento'}
                        </AzioneBottone>
                        {!p.obbligatorio && (
                          <AzioneBottone
                            azione={rispondiLettura}
                            valori={{ id: pr.id, passoId: p.id, accetto: '0' }}
                            icona="rifiuta"
                            className="btn-ghost btn-sm"
                          >
                            No, non acconsento
                          </AzioneBottone>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Parte>
        )}

        {/* ------------------------------------------------ 3. i documenti */}
        {firme.length > 0 && (
          <Parte
            id="firme"
            numero={letture.length > 0 ? 3 : 2}
            titolo="Documenti da firmare"
            fatto={a.firme.fatte === a.firme.totale}
            attiva={aperta && a.tappa === 'firme'}
            conto={`${a.firme.fatte}/${a.firme.totale}`}
          >
            <p className="mb-3 text-[11px] text-muted">
              Per ognuno scegli: <strong>firma col dito</strong> qui, e il PDF lo facciamo noi;
              oppure <strong>scarica il PDF</strong> già compilato, firmalo a mano e ricarica la
              foto o la scansione.
            </p>
            <div className="space-y-3">
              {firme.map((p) => {
                const r = risposta(p.id);
                const fatto = passoFatto(p, r);
                const pdf = `/api/rinnovi/${pr.id}/${p.id}`;
                return (
                  <div key={p.id} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{p.titolo}</p>
                      {r?.filePath ? (
                        <Badge tono="ok">
                          {r.modo === 'DITO' ? 'Firmato col dito' : 'Caricato'}
                        </Badge>
                      ) : fatto ? (
                        <Badge>Non firmato</Badge>
                      ) : (
                        !p.obbligatorio && <Badge>Facoltativo</Badge>
                      )}
                    </div>
                    {r?.filePath ? (
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                        <a
                          href={`${pdf}?firmato=1`}
                          target="_blank"
                          className="text-nvg underline underline-offset-2"
                        >
                          Vedi il documento firmato
                        </a>
                        <span className="text-[11px] text-muted">{fmtDateTime(r.fattoIl)}</span>
                        {aperta && (
                          <AzioneBottone
                            azione={rifaiFirma}
                            valori={{ id: pr.id, passoId: p.id }}
                            conferma="Rifare questo documento? La firma di adesso si toglie."
                            icona="annulla"
                            className="btn-ghost btn-sm"
                          >
                            Rifai
                          </AzioneBottone>
                        )}
                      </div>
                    ) : aperta && !fatto ? (
                      <div className="mt-3 space-y-3">
                        <a
                          href={pdf}
                          target="_blank"
                          className="text-sm text-nvg underline underline-offset-2"
                        >
                          Leggi il documento (PDF)
                        </a>
                        <div className="flex flex-wrap gap-2">
                          <BottoneModale
                            etichetta="Firma col dito"
                            icona="modifica"
                            titolo={p.titolo}
                            className="btn-primary btn-sm"
                          >
                            <FirmaDito
                              praticaId={pr.id}
                              passoId={p.id}
                              chi={`${u.nome} ${u.cognome}`}
                            />
                          </BottoneModale>
                          <BottoneModale
                            etichetta="Firmo su carta"
                            icona="scarica"
                            titolo={p.titolo}
                            className="btn-ghost btn-sm"
                          >
                            <FormAzione azione={caricaFirmato}>
                              <input type="hidden" name="id" value={pr.id} />
                              <input type="hidden" name="passoId" value={p.id} />
                              <ol className="list-decimal space-y-1 pl-5 text-sm">
                                <li>
                                  <a
                                    href={pdf}
                                    download
                                    className="text-nvg underline underline-offset-2"
                                  >
                                    Scarica il PDF
                                  </a>{' '}
                                  già compilato coi tuoi dati.
                                </li>
                                <li>Stampalo e firmalo.</li>
                                <li>Fai una foto o una scansione e caricala qui.</li>
                              </ol>
                              <Campo label="Il documento firmato (PDF o foto)">
                                <input
                                  type="file"
                                  name="file"
                                  required
                                  accept="application/pdf,image/*"
                                  className="input"
                                />
                              </Campo>
                              <div className="flex justify-end">
                                <Invia icona="carica">Carica</Invia>
                              </div>
                            </FormAzione>
                          </BottoneModale>
                          {!p.obbligatorio && (
                            <AzioneBottone
                              azione={saltaFirma}
                              valori={{ id: pr.id, passoId: p.id }}
                              icona="rifiuta"
                              className="btn-ghost btn-sm"
                            >
                              Non lo firmo
                            </AzioneBottone>
                          )}
                        </div>
                      </div>
                    ) : fatto && aperta ? (
                      <div className="mt-2">
                        <AzioneBottone
                          azione={rifaiFirma}
                          valori={{ id: pr.id, passoId: p.id }}
                          icona="annulla"
                          className="btn-ghost btn-sm"
                        >
                          Ci ho ripensato: lo firmo
                        </AzioneBottone>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Parte>
        )}

        {/* ------------------------------------------------ 4. la quota */}
        {a.quota > 0 && (
          <Parte
            id="pagamento"
            numero={1 + (letture.length > 0 ? 1 : 0) + (firme.length > 0 ? 1 : 0) + 1}
            titolo="Le quote"
            fatto={a.pagato}
            attiva={aperta && a.tappa === 'pagamento'}
          >
            {pr.stato === 'INVIATA' ? (
              <p className="text-sm">
                <span className="num text-lg font-semibold">{fmtEuro(a.quota)}</span>
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {pr.quote
                  .filter((q) => q.status !== 'ANNULLATO')
                  .map((q) => (
                    <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0">
                        <span className="block">{q.descrizione}</span>
                        <span className="block text-[11px] text-muted">
                          {!q.cassa
                            ? 'Cassa del club'
                            : /^cassa/i.test(q.cassa.nome)
                              ? q.cassa.nome
                              : `Cassa ${q.cassa.nome}`}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="num">{fmtEuro(Number(q.importo))}</span>
                        {q.status === 'PAGATO' || q.status === 'NON_GESTITO' ? (
                          <Badge tono="ok">Pagata</Badge>
                        ) : q.dichiaratoIl ? (
                          <Badge tono="warn">Da confermare</Badge>
                        ) : (
                          <Badge>Da pagare</Badge>
                        )}
                      </span>
                    </li>
                  ))}
                <li className="flex justify-between py-2 text-sm font-semibold">
                  <span>Totale</span>
                  <span className="num">{fmtEuro(a.quota)}</span>
                </li>
              </ul>
            )}
            <p className="mt-1 text-sm text-muted">
              {a.pagato
                ? 'Pagata: grazie.'
                : a.dichiarato
                  ? 'Hai segnalato il pagamento: appena la cassa lo conferma, l’iscrizione si completa da sola.'
                  : 'Pagala dai tuoi pagamenti: appena la cassa conferma l’incasso, l’iscrizione si completa da sola.'}
            </p>
            {!a.pagato && (
              <Link href="/pagamenti" className="btn-primary btn-sm mt-3">
                Vai a pagare
              </Link>
            )}
          </Parte>
        )}
      </div>
    </>
  );
}

function Parte({
  id,
  numero,
  titolo,
  fatto,
  attiva,
  conto,
  children,
}: {
  id: string;
  numero: number;
  titolo: string;
  fatto: boolean;
  attiva: boolean;
  conto?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`card scroll-mt-24 ${attiva ? 'ring-2 ring-nvg/60' : ''}`}>
      <div className="mb-3 flex items-center gap-3">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            fatto
              ? 'bg-nvg text-bg'
              : attiva
                ? 'border-2 border-nvg text-nvg'
                : 'border border-line text-muted'
          }`}
        >
          {fatto ? '✓' : numero}
        </span>
        <p className="titolo-sezione flex-1">{titolo}</p>
        {conto && <span className="num text-xs text-muted">{conto}</span>}
      </div>
      {children}
    </section>
  );
}
