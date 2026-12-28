import { SceltaIndirizzi } from '@/components/SceltaIndirizzi';
import { leggiRubrica } from '@/lib/rubrica';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { readFile } from 'fs/promises';
import { requirePermesso } from '@/lib/auth';
import { percorsoAssoluto } from '@/lib/storage';
import { campiDelPdf } from '@/lib/rinnovi-pdf';
import { prisma } from '@/lib/db';
import { CAMPI_DATI, SEGNAPOSTI, campiDi, importoVoce, stagioneIscrizioni } from '@/lib/rinnovi';
import { fmtEuro } from '@/lib/format';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { FormVoceQuota, type VoceListino } from '@/components/FormVoceQuota';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { BottoneModale } from '@/components/Modale';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { AzioneBottone } from '@/components/AzioneBottone';
import { ElencoOrdinabile } from '@/components/ElencoOrdinabile';
import { STRUMENTI_EMAIL } from '@/components/EditoreMarkdown';
import { CampoConDati, EditoreConDati, TestoConDati } from '@/components/EditoreConDati';
import { FormPasso } from '@/components/FormPasso';
import {
  eliminaModello,
  eliminaVoceQuota,
  rinominaModello,
  eliminaPasso,
  riordinaPassi,
  salvaModello,
  copiaPassi,
  salvaArticoliModello,
} from '@/actions/rinnovi';
import { articoliProposti } from '@/lib/merch-iscrizione';
import { ordinabile } from '@/lib/mercatino';

export const dynamic = 'force-dynamic';

/** Un modello di iscrizione: cosa chiede, cosa fa leggere e firmare, quanto costa, a chi inoltra. */
export default async function ModelloPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermesso('nuovi.iscrizioni');
  const { id } = await params;
  const m = await prisma.modelloIscrizione.findUnique({
    where: { id },
    include: {
      passi: { orderBy: { ordine: 'asc' } },
      quote: {
        orderBy: { ordine: 'asc' },
        include: { tariffa: { include: { cassa: true } }, cassa: true },
      },
      _count: { select: { pratiche: true } },
      inoltroA: { select: { id: true } },
      inoltroCc: { select: { id: true } },
      inoltroCcn: { select: { id: true } },
    },
  });
  if (!m) notFound();
  const rubrica = await leggiRubrica();
  const campi = campiDi(m.campi);
  const anno = await stagioneIscrizioni();
  // il merchandising: quello proposto, e tutta la vetrina ordinabile fra cui scegliere
  const [proposti, vetrinaTutta] = await Promise.all([
    articoliProposti(m.id),
    prisma.voceAnnuncio.findMany({
      where: { annuncio: { ufficiale: true, stato: 'PUBBLICATO' } },
      orderBy: [{ annuncio: { titolo: 'asc' } }, { ordine: 'asc' }],
      include: { annuncio: { select: { titolo: true } } },
    }),
  ]);
  const vetrina = vetrinaTutta.filter(ordinabile);
  // gli altri modelli coi loro passi, per «Copia da un altro modello»
  const altri = await prisma.modelloIscrizione.findMany({
    where: { id: { not: m.id }, passi: { some: {} } },
    select: {
      id: true,
      nome: true,
      passi: { orderBy: { ordine: 'asc' }, select: { id: true, titolo: true, tipo: true } },
    },
    orderBy: { ordine: 'asc' },
  });
  const [tariffe, casse] = await Promise.all([
    prisma.tariffa.findMany({
      where: { attiva: true, OR: [{ stagioneId: null }, { stagioneId: anno.id }] },
      include: { cassa: { select: { nome: true } }, stagione: { select: { nome: true } } },
      orderBy: { nome: 'asc' },
    }),
    prisma.cassa.findMany({
      where: { attiva: true },
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    }),
  ]);
  // in cima le tariffe d'iscrizione e di rinnovo, quella del tipo del modello prima
  const uso = m.tipo;
  const listino: VoceListino[] = tariffe
    .map((t) => ({
      id: t.id,
      nome: t.nome,
      importo: fmtEuro(Number(t.importo)),
      cassa: t.cassa?.nome ?? '',
      anno: t.stagione?.nome ?? null,
      proposta: t.usi.includes('ISCRIZIONE') || t.usi.includes('REISCRIZIONE'),
      peso:
        (t.usi.includes(uso) ? 0 : 1) +
        (t.usi.includes('ISCRIZIONE') || t.usi.includes('REISCRIZIONE') ? 0 : 2),
    }))
    .sort((x, y) => x.peso - y.peso)
    .map(({ peso: _p, ...v }) => v);
  const totale = m.quote.reduce((t, v) => t + importoVoce(v), 0);
  const pdf = new Map(
    await Promise.all(
      m.passi
        .filter((p) => p.pdfPath)
        .map(
          async (p) =>
            [
              p.id,
              await campiDelPdf(await readFile(percorsoAssoluto(p.pdfPath!))).catch(() => []),
            ] as const,
        ),
    ),
  );

  const riga = (p: (typeof m.passi)[number], i: number) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {i + 1}. {p.titolo}
        </p>
        <p className="text-[11px] text-muted">
          {p.tipo === 'LETTURA'
            ? 'Da leggere e accettare'
            : p.pdfPath
              ? 'Da firmare · PDF con i campi'
              : 'Da firmare'}
          {p.obbligatorio ? ' · obbligatorio' : ' · facoltativo'}
          {p.inoltra && ' · da inoltrare'}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <BottoneModale
          etichetta="Modifica"
          icona="modifica"
          titolo={p.titolo}
          className="btn-ghost btn-sm"
          soloIcona
          larga
        >
          <FormPasso
            modelloId={m.id}
            segnaposti={SEGNAPOSTI}
            campiPdf={pdf.get(p.id) ?? []}
            passo={{
              id: p.id,
              tipo: p.tipo,
              titolo: p.titolo,
              testo: p.testo,
              obbligatorio: p.obbligatorio,
              inoltra: p.inoltra,
              pdfNome: p.pdfNome,
              mappaCampi: (p.mappaCampi ?? {}) as Record<string, string>,
            }}
          />
        </BottoneModale>
        <AzioneBottone
          azione={eliminaPasso}
          valori={{ id: p.id }}
          conferma={`Togliere «${p.titolo}»?`}
          icona="elimina"
          className="btn-ghost btn-sm"
        >
          <span className="sr-only">Togli</span>
        </AzioneBottone>
      </div>
    </div>
  );

  return (
    <>
      <Link
        href="/admin/rinnovi?scheda=modelli"
        className="mb-4 inline-block text-xs text-muted hover:text-nvg"
      >
        ← Modelli
      </Link>
      <Intestazione
        titolo={m.nome}
        sottotitolo={`${m.tipo === 'ISCRIZIONE' ? 'Per i nuovi' : 'Per chi è in squadra'} · ${m._count.pratiche} pratiche`}
        etichette={!m.attivo ? <Badge>Disattivato</Badge> : undefined}
        azioni={
          <BottoneModale
            etichetta="Rinomina"
            icona="modifica"
            titolo="Nome e descrizione"
            className="btn-ghost btn-sm"
          >
            <FormAzione azione={rinominaModello}>
              <input type="hidden" name="id" value={m.id} />
              <Campo label="Nome *">
                <input name="nome" required defaultValue={m.nome} className="input" />
              </Campo>
              <Campo label="Descrizione">
                <input
                  name="descrizione"
                  defaultValue={m.descrizione ?? ''}
                  className="input"
                  placeholder="Si legge nel riquadro d’oro e nell’email d’invito"
                />
              </Campo>
              <PiedeFinestra>
                <Invia icona="salva">Salva</Invia>
              </PiedeFinestra>
            </FormAzione>
          </BottoneModale>
        }
      />

      <div className="space-y-4">
        <div className="card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="titolo-sezione">Passi</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {m.passi.length === 0
                  ? 'I testi da accettare e i documenti da firmare, in ordine.'
                  : `${m.passi.filter((p) => p.tipo === 'LETTURA').length} da leggere · ${m.passi.filter((p) => p.tipo === 'FIRMA').length} da firmare`}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {altri.length > 0 && (
                <BottoneModale
                  etichetta="Copia da un altro modello"
                  icona="duplica"
                  titolo="Copia passi da un altro modello"
                  className="btn-ghost btn-sm"
                >
                  <FormAzione azione={copiaPassi}>
                    <input type="hidden" name="modelloId" value={m.id} />
                    <p className="text-sm text-muted">
                      Spunta i passi da copiare: vanno in fondo a questo modello, coi loro testi e i
                      PDF. Poi si possono cambiare qui senza toccare l&apos;originale.
                    </p>
                    <div className="mt-3 space-y-4">
                      {altri.map((a) => (
                        <fieldset key={a.id}>
                          <legend className="titolo-sezione">{a.nome}</legend>
                          <div className="mt-1 space-y-1">
                            {a.passi.map((p) => (
                              <label
                                key={p.id}
                                className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                              >
                                <input type="checkbox" name="passo" value={p.id} />
                                <span className="min-w-0 flex-1 truncate">{p.titolo}</span>
                                <Badge>{p.tipo === 'FIRMA' ? 'Da firmare' : 'Da leggere'}</Badge>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ))}
                    </div>
                    <PiedeFinestra>
                      <Invia icona="duplica">Copia</Invia>
                    </PiedeFinestra>
                  </FormAzione>
                </BottoneModale>
              )}
              <BottoneModale
                etichetta="Aggiungi"
                icona="aggiungi"
                titolo="Nuovo passo"
                className="btn-primary btn-sm"
                larga
              >
                <FormPasso modelloId={m.id} segnaposti={SEGNAPOSTI} />
              </BottoneModale>
            </div>
          </div>
          {m.passi.length > 0 && (
            <div className="mt-2">
              {m.passi.length > 1 ? (
                <ElencoOrdinabile
                  azione={riordinaPassi}
                  valori={{ id: m.id }}
                  elementi={m.passi.map((p, i) => ({ id: p.id, contenuto: riga(p, i) }))}
                />
              ) : (
                riga(m.passi[0], 0)
              )}
            </div>
          )}
        </div>

        <div className="card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="titolo-sezione">Quote obbligatorie</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {m.quote.length === 0
                  ? 'Niente da pagare. Aggiungi le voci: dal listino o a mano, ognuna nella sua cassa.'
                  : `${m.quote.length} ${m.quote.length === 1 ? 'voce' : 'voci'} · totale ${fmtEuro(totale)} · accettando nascono le quote, una per voce`}
              </p>
            </div>
            <BottoneModale
              etichetta="Aggiungi"
              icona="aggiungi"
              titolo="Una voce della quota"
              className="btn-primary btn-sm"
            >
              <FormVoceQuota modelloId={m.id} listino={listino} casse={casse} />
            </BottoneModale>
          </div>
          {m.quote.length > 0 && (
            <ul className="mt-3 divide-y divide-line">
              {m.quote.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block">{v.tariffa?.nome ?? v.nome}</span>
                    <span className="block text-[11px] text-muted">
                      {v.tariffa
                        ? v.tariffa.attiva
                          ? 'dal listino'
                          : 'dal listino (tariffa spenta: vale l’importo salvato)'
                        : 'scritta a mano'}
                      {' · '}
                      {(v.tariffa ? v.tariffa.cassa?.nome : v.cassa?.nome) ?? 'cassa del club'}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="num">{fmtEuro(importoVoce(v))}</span>
                    <AzioneBottone
                      azione={eliminaVoceQuota}
                      valori={{ id: v.id }}
                      conferma={`Togliere «${v.tariffa?.nome ?? v.nome}» dalla quota?`}
                      icona="elimina"
                      className="btn-ghost btn-sm"
                    >
                      <span className="sr-only">Togli</span>
                    </AzioneBottone>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-muted">
            Il passo «quota» è fatto quando la cassa conferma l’incasso di tutte le voci. Le tariffe
            si preparano nel{' '}
            <Link href="/admin/tariffe" className="underline">
              listino
            </Link>
            .
          </p>
        </div>

        <div className="card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="titolo-sezione">Merchandising facoltativo</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {proposti.length === 0
                  ? 'Niente da proporre. Scegli gli articoli della vetrina che chi si iscrive può spuntare, accettando o alla fine: diventano un ordine.'
                  : `${proposti.length} ${proposti.length === 1 ? 'articolo proposto' : 'articoli proposti'} · chi li spunta li trova fra gli ordini, con la loro quota`}
              </p>
            </div>
            <BottoneModale
              etichetta="Scegli"
              icona="carrello"
              titolo="Merchandising da proporre"
              className="btn-primary btn-sm ml-auto"
            >
              {vetrina.length === 0 ? (
                <p className="text-sm text-muted">
                  Nella vetrina del merchandising non c&apos;è niente in vendita da ordinare: prima
                  si mette l&apos;articolo nel{' '}
                  <Link href="/merchandising" className="underline">
                    merchandising
                  </Link>
                  .
                </p>
              ) : (
                <FormAzione azione={salvaArticoliModello}>
                  <input type="hidden" name="modelloId" value={m.id} />
                  <p className="mb-3 text-sm text-muted">
                    Spunta quello che chi si iscrive potrà ordinare. Non è obbligatorio per nessuno:
                    chi non spunta niente non paga niente in più.
                  </p>
                  <div className="space-y-4">
                    {[...new Set(vetrina.map((v) => v.annuncio.titolo))].map((art) => (
                      <fieldset key={art}>
                        <legend className="titolo-sezione">{art}</legend>
                        <div className="mt-1 space-y-1">
                          {vetrina
                            .filter((v) => v.annuncio.titolo === art)
                            .map((v) => (
                              <label
                                key={v.id}
                                className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                              >
                                <input
                                  type="checkbox"
                                  name="voce"
                                  value={v.id}
                                  defaultChecked={proposti.some((p) => p.id === v.id)}
                                />
                                <span className="min-w-0 flex-1 truncate">{v.titolo}</span>
                                <span className="num text-muted">{fmtEuro(Number(v.prezzo))}</span>
                              </label>
                            ))}
                        </div>
                      </fieldset>
                    ))}
                  </div>
                  <PiedeFinestra>
                    <Invia icona="salva">Salva</Invia>
                  </PiedeFinestra>
                </FormAzione>
              )}
            </BottoneModale>
          </div>
          {proposti.length > 0 && (
            <ul className="mt-2 divide-y divide-line text-sm">
              {proposti.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">
                    {v.annuncio.titolo} · {v.titolo}
                  </span>
                  <span className="num shrink-0">{fmtEuro(Number(v.prezzo))}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <FormAzione azione={salvaModello} restaAperto>
          <input type="hidden" name="id" value={m.id} />
          <div className="card space-y-4">
            <p className="titolo-sezione">Il modello</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo label="Nome *">
                <input name="nome" required defaultValue={m.nome} className="input" />
              </Campo>
              <Campo label="Per chi">
                <select name="tipo" defaultValue={m.tipo} className="input">
                  <option value="REISCRIZIONE">Chi è già in squadra (reiscrizione)</option>
                  <option value="ISCRIZIONE">I nuovi (prima iscrizione)</option>
                </select>
              </Campo>
              <Campo label="Descrizione" span>
                <input
                  name="descrizione"
                  defaultValue={m.descrizione ?? ''}
                  className="input"
                  placeholder="Si legge nel riquadro d’oro, sotto il nome"
                />
              </Campo>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="attivo"
                  defaultChecked={m.attivo}
                  className="h-4 w-4 accent-nvg"
                />
                Attivo (si può mandare)
              </label>
            </div>
          </div>

          <div className="card space-y-3">
            <p className="titolo-sezione">Dati personali</p>
            <p className="text-[11px] text-muted">
              Quali chiedere e quali sono obbligatori. Si presentano già compilati con quelli che ci
              sono.
            </p>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {CAMPI_DATI.map((c) => (
                <label key={c.chiave} className="flex items-center justify-between gap-3 text-sm">
                  <span>{c.etichetta}</span>
                  <select
                    name={`campo_${c.chiave}`}
                    defaultValue={campi[c.chiave] ?? ''}
                    className="input h-8 w-40 py-0 text-xs"
                  >
                    <option value="">Non chiedere</option>
                    <option value="facoltativo">Facoltativo</option>
                    <option value="obbligatorio">Obbligatorio</option>
                  </select>
                </label>
              ))}
            </div>
          </div>

          <div className="card space-y-3">
            <p className="titolo-sezione">Intestazione dei documenti</p>
            <p className="text-[11px] text-muted">
              In cima a ogni documento da firmare: il logo dell’associazione e, accanto, le sue
              righe (la prima in grassetto). Vuota: il nome della squadra.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="label">Logo (PNG o JPG)</span>
                {m.logoPath && (
                  <div className="mt-1 flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/rinnovi/logo/${m.id}?v=${m.aggiornatoIl.getTime()}`}
                      alt="Logo dell’intestazione"
                      className="h-12 max-w-[180px] rounded bg-white object-contain p-1"
                    />
                    <label className="flex items-center gap-2 text-xs text-muted">
                      <input type="checkbox" name="togliLogo" className="h-4 w-4 accent-nvg" />{' '}
                      Toglilo
                    </label>
                  </div>
                )}
                <input
                  type="file"
                  name="logo"
                  accept="image/png,image/jpeg"
                  className="input mt-1"
                />
              </div>
              <Campo label="Righe accanto al logo">
                <TestoConDati
                  nome="intestazione"
                  righe={4}
                  valore={m.intestazione ?? ''}
                  segnaposti={SEGNAPOSTI}
                  segnaposto={
                    'A.S.D. La Tua Associazione\nVia Roma 1 · 00100 Roma (RM)\ninfo@associazione.it · Tel. 333 123 4567'
                  }
                />
              </Campo>
            </div>
          </div>

          <div className="card space-y-3">
            <p className="titolo-sezione">Causale del bonifico</p>
            <p className="text-[11px] text-muted">
              Vale solo per le quote di questa iscrizione: chi paga con bonifico la trova accanto
              all’IBAN, già compilata, con «Copia causale». Con «Inserisci un dato» ci metti nome e
              cognome, anno e gli altri dati di chi paga. Vuota: nessuna causale.
            </p>
            <CampoConDati
              nome="causale"
              valore={m.causale ?? ''}
              segnaposti={SEGNAPOSTI}
              maxLength={140}
              segnaposto="Quota associativa {anno} {nomeCompleto}"
            />
          </div>

          <div className="card space-y-3">
            <p className="titolo-sezione">Messaggio di ringraziamento</p>
            <p className="text-[11px] text-muted">
              Si legge nel riquadro d’oro quando l’iscrizione è andata a buon fine. Vuoto: «Fatto:
              sei in squadra per il {'{anno}'}.»
            </p>
            <EditoreConDati
              nome="messaggioFine"
              valore={m.messaggioFine ?? ''}
              righe={5}
              segnaposti={SEGNAPOSTI}
              strumenti={STRUMENTI_EMAIL}
              segnaposto="Grazie {nome}! Sei in squadra per il {anno}: ci vediamo in campo."
            />
          </div>

          <div className="card space-y-3">
            <p className="titolo-sezione">Inoltro dei documenti</p>
            <p className="text-[11px] text-muted">
              Quando chi si iscrive ha firmato tutti i documenti segnati «da inoltrare», partono
              insieme in una mail a questi indirizzi, presi dalla rubrica della squadra. Vuoto «A»:
              non si inoltra.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <span className="label">A</span>
                <SceltaIndirizzi
                  name="inoltroA"
                  rubrica={rubrica}
                  scelti={m.inoltroA.map((v) => v.id)}
                  etichetta="A: a chi inoltrare"
                />
              </div>
              <div>
                <span className="label">Cc</span>
                <SceltaIndirizzi
                  name="inoltroCc"
                  rubrica={rubrica}
                  scelti={m.inoltroCc.map((v) => v.id)}
                  etichetta="Cc: chi mettere in copia"
                />
              </div>
              <div>
                <span className="label">Ccn</span>
                <SceltaIndirizzi
                  name="inoltroCcn"
                  rubrica={rubrica}
                  scelti={m.inoltroCcn.map((v) => v.id)}
                  etichetta="Ccn: chi mettere in copia nascosta"
                />
              </div>
            </div>
            <Campo label="Oggetto">
              <CampoConDati
                nome="inoltroOggetto"
                valore={m.inoltroOggetto ?? ''}
                segnaposti={SEGNAPOSTI}
                segnaposto="Documenti di {nomeCompleto} · {anno}"
              />
            </Campo>
            <div>
              <span className="label">Messaggio</span>
              <EditoreConDati
                nome="inoltroTesto"
                valore={m.inoltroTesto ?? ''}
                righe={6}
                segnaposti={SEGNAPOSTI}
                strumenti={STRUMENTI_EMAIL}
                segnaposto="In allegato i documenti firmati da {nomeCompleto} per l’iscrizione {anno} a {squadra}."
              />
              <p className="mt-1 text-[11px] text-muted">
                Con «Inserisci un dato» metti i dati di chi si iscrive; anche nell’oggetto si
                possono scrivere a mano, es. {'{nomeCompleto}'}.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <AzioneBottone
              azione={eliminaModello}
              valori={{ id: m.id }}
              conferma={
                m._count.pratiche > 0
                  ? 'Ha già delle pratiche: lo disattivo invece di cancellarlo. Procedo?'
                  : `Cancellare il modello «${m.nome}»?`
              }
              icona="elimina"
              className="btn-ghost btn-sm"
            >
              {m._count.pratiche > 0 ? 'Disattiva' : 'Cancella il modello'}
            </AzioneBottone>
            <Invia icona="salva">Salva il modello</Invia>
          </div>
        </FormAzione>
      </div>
    </>
  );
}
