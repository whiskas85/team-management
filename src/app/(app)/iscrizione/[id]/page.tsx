import { linkVedi } from '@/lib/vedi';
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
  messaggioFine,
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
import { PrimaApri } from '@/components/PrimaApri';
import { SceltaMerchandising, type ArticoloScelta } from '@/components/SceltaMerchandising';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { articoliProposti } from '@/lib/merch-iscrizione';
import { ordiniPronti, PRONTO } from '@/lib/ordini';
import { ETICHETTA_ORDINE } from '@/lib/mercatino';
import { Rifiuta } from '@/components/RiquadroIscrizione';
import {
  accettaPratica,
  ordinaDaPratica,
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
export default async function PraticaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ p?: string; firmato?: string }>;
}) {
  const sp = await searchParams;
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
  // appena firmato: lo si dice in cima, col nome, prima di passare al prossimo.
  // Le pagine dei documenti si somigliano, e chi ne firmava uno credeva di
  // ritrovarsi davanti lo stesso, come se la firma non fosse stata presa
  const appenaFirmato = firme.find((p) => p.id === sp.firmato && !!risposta(p.id)?.filePath);
  const daFirmare = firme.filter((p) => !passoFatto(p, risposta(p.id)));

  // una pagina per cosa da fare: i dati, ogni testo, ogni documento, le quote
  type Pagina = {
    chiave: string;
    etichetta: string;
    gruppo: string;
    fatto: boolean;
    contenuto: React.ReactNode;
  };
  const pagine: Pagina[] = [
    {
      chiave: 'dati',
      etichetta: 'I tuoi dati',
      gruppo: 'I tuoi dati',
      fatto: a.dati,
      contenuto: (
        <>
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
        </>
      ),
    },
    ...letture.map((p): Pagina => {
      const r = risposta(p.id);
      return {
        chiave: p.id,
        etichetta: p.titolo,
        gruppo: 'Da leggere',
        fatto: passoFatto(p, r),
        contenuto: (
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
              <div className="mt-3 flex flex-wrap justify-end gap-2">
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
                <AzioneBottone
                  azione={rispondiLettura}
                  valori={{ id: pr.id, passoId: p.id, accetto: '1' }}
                  icona="approva"
                  className={r?.accettato === true ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}
                >
                  {p.obbligatorio ? 'Ho letto e accetto' : 'Sì, acconsento'}
                </AzioneBottone>
              </div>
            )}
          </div>
        ),
      };
    }),
    ...firme.map((p, n): Pagina => {
      const r = risposta(p.id);
      const fatto = passoFatto(p, r);
      const pdf = `/api/rinnovi/${pr.id}/${p.id}`;
      return {
        chiave: p.id,
        etichetta: p.titolo,
        gruppo: firme.length > 1 ? `Documento ${n + 1} di ${firme.length}` : 'Da firmare',
        fatto,
        contenuto: (
          <>
            {firme.length > 1 && (
              <>
                <p className="mb-2 text-sm">
                  I documenti sono {firme.length}, e ognuno ha la sua firma.
                </p>
                <ol className="mb-4 space-y-1 text-sm">
                  {firme.map((d, i) => {
                    const f = passoFatto(d, risposta(d.id));
                    return (
                      <li
                        key={d.id}
                        className={
                          d.id === p.id ? 'font-semibold text-ink' : f ? 'text-nvg' : 'text-muted'
                        }
                      >
                        {f ? '✓' : `${i + 1}.`} {d.titolo}
                        <span className="text-xs font-normal text-muted">
                          {' · '}
                          {risposta(d.id)?.filePath
                            ? 'firmato'
                            : f
                              ? 'non firmato'
                              : d.id === p.id
                                ? 'da firmare adesso'
                                : 'da firmare'}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </>
            )}
            {!fatto && (
              <p className="mb-3 text-[11px] text-muted">
                Apri il documento e leggilo: in fondo c&apos;è <strong>Firma</strong>, col dito, e
                il PDF lo facciamo noi. Dopo averlo aperto puoi anche scaricarlo, firmarlo a mano e
                ricaricare la foto o la scansione.
              </p>
            )}
            <div key={p.id} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{p.titolo}</p>
                {r?.filePath ? (
                  <Badge tono="ok">{r.modo === 'DITO' ? 'Firmato col dito' : 'Caricato'}</Badge>
                ) : fatto ? (
                  <Badge>Non firmato</Badge>
                ) : (
                  !p.obbligatorio && <Badge>Facoltativo</Badge>
                )}
              </div>
              {r?.filePath ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                  <a
                    href={linkVedi(`${pdf}?firmato=1`, p.titolo)}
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
                <PrimaApri
                  href={`/iscrizione/${pr.id}/leggi/${p.id}`}
                  chiave={`${pr.id}-${p.id}`}
                  prima={
                    !p.obbligatorio && (
                      <AzioneBottone
                        azione={saltaFirma}
                        valori={{ id: pr.id, passoId: p.id }}
                        icona="rifiuta"
                        className="btn-ghost btn-sm"
                      >
                        Non lo firmo
                      </AzioneBottone>
                    )
                  }
                >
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
                          <a href={pdf} download className="text-nvg underline underline-offset-2">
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
                  <BottoneModale
                    etichetta="Firma col dito"
                    icona="modifica"
                    titolo={p.titolo}
                    className="btn-primary btn-sm"
                  >
                    <FirmaDito praticaId={pr.id} passoId={p.id} chi={`${u.nome} ${u.cognome}`} />
                  </BottoneModale>
                </PrimaApri>
              ) : fatto && aperta ? (
                <div className="mt-2 flex justify-end">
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
          </>
        ),
      };
    }),
    ...(a.quota > 0
      ? [
          {
            chiave: 'quote',
            etichetta: 'Le quote',
            gruppo: 'Le quote',
            fatto: a.pagato,
            contenuto: (
              <>
                {pr.stato === 'INVIATA' ? (
                  <p className="text-sm">
                    <span className="num text-lg font-semibold">{fmtEuro(a.quota)}</span>
                  </p>
                ) : (
                  <ul className="divide-y divide-line">
                    {pr.quote
                      .filter((q) => q.status !== 'ANNULLATO')
                      .map((q) => (
                        <li
                          key={q.id}
                          className="flex items-center justify-between gap-3 py-2 text-sm"
                        >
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
                  <div className="mt-3 flex justify-end">
                    <Link href="/pagamenti" className="btn-primary btn-sm">
                      Vai a pagare
                    </Link>
                  </div>
                )}
              </>
            ),
          },
        ]
      : []),
  ];
  // la pagina chiesta, se no la prima ancora da fare
  const chiesta = pagine.findIndex((pg) => pg.chiave === sp.p);
  const daFare = pagine.findIndex((pg) => !pg.fatto);
  const qui = chiesta >= 0 ? chiesta : daFare >= 0 ? daFare : pagine.length - 1;
  const pagina = pagine[qui];

  // il merchandising che il modello propone, e quello già ordinato da qui
  const [proposti, ordinati] = await Promise.all([
    articoliProposti(pr.modelloId),
    prisma.ordine.findMany({
      where: { praticaId: pr.id, stato: { not: 'ANNULLATO' } },
      orderBy: { creatoIl: 'asc' },
      include: { righe: true, payment: { select: { status: true, dichiaratoIl: true } } },
    }),
  ]);
  const pronti = ordinati.length > 0 ? await ordiniPronti() : new Set<string>();
  const articoli: ArticoloScelta[] = proposti.map((v) => ({
    id: v.id,
    articolo: v.annuncio.titolo,
    titolo: v.titolo,
    prezzo: Number(v.prezzo),
    descrizione: v.descrizione,
  }));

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
          <div className="relative text-[#2b1f00]">
            <Markdown testo={await messaggioFine(pr)} />
          </div>
          <p className="relative text-sm text-[#3d2c00]">
            Completata il {fmtDate(pr.completataIl)}.
          </p>
        </div>
      )}
      {(ordinati.length > 0 || (pr.stato === 'COMPLETATA' && articoli.length > 0)) && (
        <div className="card mb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="titolo-sezione">Merchandising</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {ordinati.length
                  ? 'Ordinato da qui: le quote sono fra i tuoi pagamenti.'
                  : 'Facoltativo: se vuoi qualcosa, spuntalo e ordinalo.'}
              </p>
            </div>
            {pr.stato === 'COMPLETATA' && articoli.length > 0 && (
              <BottoneModale
                etichetta={ordinati.length ? 'Aggiungi' : 'Scegli'}
                icona="carrello"
                titolo="Merchandising"
                className="btn-primary btn-sm ml-auto"
              >
                <FormAzione azione={ordinaDaPratica}>
                  <input type="hidden" name="id" value={pr.id} />
                  <p className="mb-3 text-sm text-muted">
                    Spunta quello che vuoi: diventa un ordine, con la sua quota fra i pagamenti.
                  </p>
                  <SceltaMerchandising articoli={articoli} />
                  <PiedeFinestra>
                    <Invia icona="carrello">Ordina</Invia>
                  </PiedeFinestra>
                </FormAzione>
              </BottoneModale>
            )}
          </div>
          {ordinati.length > 0 && (
            <ul className="mt-2 divide-y divide-line text-sm">
              {ordinati.flatMap((o) =>
                o.righe.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      {r.quantita}× {r.titolo}
                      <span className="block text-[11px] text-muted">
                        ordine {o.numero} ·{' '}
                        {pronti.has(o.id) ? PRONTO : (ETICHETTA_ORDINE[o.stato] ?? o.stato)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="num">{fmtEuro(Number(r.prezzo) * r.quantita)}</span>
                      {o.payment?.status === 'PAGATO' ? (
                        <Badge tono="ok">Pagato</Badge>
                      ) : o.payment?.dichiaratoIl ? (
                        <Badge tono="warn">Da confermare</Badge>
                      ) : (
                        <Badge>Da pagare</Badge>
                      )}
                    </span>
                  </li>
                )),
              )}
            </ul>
          )}
        </div>
      )}

      {pr.stato === 'RIFIUTATA' && (
        <div className="card mb-6">
          <p className="text-sm">Hai rifiutato questa iscrizione il {fmtDate(pr.rifiutataIl)}.</p>
          <FormAzione azione={accettaPratica} className="mt-3 flex justify-end">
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
            {articoli.length > 0 && (
              <div className="mb-4">
                <p className="titolo-sezione">Vuoi anche…</p>
                <p className="mb-2 mt-0.5 text-[11px] text-muted">
                  Facoltativo: spunta quello che vuoi del merchandising, diventa un ordine con la
                  sua quota. Puoi aggiungere altro anche alla fine.
                </p>
                <SceltaMerchandising articoli={articoli} />
              </div>
            )}
            <div className="flex justify-end">
              <Invia icona="approva">Accetta l’iscrizione</Invia>
            </div>
          </FormAzione>
        </div>
      )}

      {pagine.length > 0 && (
        <>
          {/* il percorso: un pallino per pagina, fatto o no, e dove sei */}
          <nav aria-label="Passi dell’iscrizione" className="mb-4">
            <ol className="flex flex-wrap items-center gap-1.5">
              {pagine.map((pg, i) => (
                <li key={pg.chiave}>
                  <Link
                    href={`/iscrizione/${pr.id}?p=${pg.chiave}`}
                    scroll={false}
                    title={pg.etichetta}
                    aria-current={i === qui ? 'step' : undefined}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-xs font-bold ${
                      i === qui
                        ? 'bg-nvg text-bg'
                        : pg.fatto
                          ? 'border border-nvg/50 text-nvg'
                          : 'border border-line text-muted hover:text-ink'
                    }`}
                  >
                    {pg.fatto && i !== qui ? '✓' : i + 1}
                  </Link>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-muted">
              Passo {qui + 1} di {pagine.length}
              {aperta && ` · ${a.percento}% fatto`}
            </p>
          </nav>

          {appenaFirmato && (
            <div
              role="status"
              className="mb-4 rounded-lg border border-nvg/50 bg-nvg/10 px-4 py-3 text-sm"
            >
              <p className="font-semibold text-nvg">✓ «{appenaFirmato.titolo}» è firmato.</p>
              <p className="mt-0.5">
                {daFirmare.length === 0
                  ? firme.length > 1
                    ? 'Era l’ultimo: i documenti sono a posto.'
                    : 'I documenti sono a posto.'
                  : daFirmare.length === 1
                    ? `Ne manca ancora uno, diverso: «${daFirmare[0].titolo}».`
                    : `Ne mancano ancora ${daFirmare.length}, diversi: adesso tocca a «${daFirmare[0].titolo}».`}
              </p>
            </div>
          )}

          <section className="card">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="titolo-sezione">{pagina.gruppo}</p>
              {pagina.fatto && <Badge tono="ok">Fatto</Badge>}
            </div>
            {pagina.contenuto}

            {/* Indietro e Avanti, in basso a destra (Avanti per ultimo) */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
              {qui > 0 && (
                <Link
                  href={`/iscrizione/${pr.id}?p=${pagine[qui - 1].chiave}`}
                  scroll={false}
                  className="btn-ghost btn-sm"
                >
                  ← Indietro
                </Link>
              )}
              {qui < pagine.length - 1 && (
                <Link
                  href={`/iscrizione/${pr.id}?p=${pagine[qui + 1].chiave}`}
                  scroll={false}
                  className={pagina.fatto ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                >
                  {pagina.fatto ? 'Avanti →' : 'Salta per ora →'}
                </Link>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
