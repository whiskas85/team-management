import { SceltaIndirizzi } from '@/components/SceltaIndirizzi';
import { leggiRubrica } from '@/lib/rubrica';
import { requireUser } from '@/lib/auth';
import { puo } from '@/lib/permessi';
import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, inputDate } from '@/lib/format';
import {
  DESTINATARI,
  OGGETTO_PARTENZA,
  SEGNAPOSTI_SAFEGUARDING,
  TESTO_PARTENZA,
  destinatari,
  leggiSafeguarding,
} from '@/lib/safeguarding';
import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { BottoneModale } from '@/components/Modale';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { EditoreMarkdown, STRUMENTI_EMAIL } from '@/components/EditoreMarkdown';
import { CampoConDati, EditoreConDati } from '@/components/EditoreConDati';
import { Icona } from '@/components/Icona';
import { inviaSafeguarding, salvaSafeguarding } from '@/actions/safeguarding';

export const dynamic = 'force-dynamic';

/**
 * Il safeguarding: il modello contro abusi, violenze e discriminazioni e il
 * Responsabile a cui rivolgersi. Lo legge chiunque abbia un account (la legge
 * chiede che ogni tesserato lo conosca); chi lo gestisce lo aggiorna e lo
 * manda a tutti per email.
 */
export default async function SafeguardingPage() {
  const me = await requireUser();
  const gestisce = puo(me, 'safeguarding.gestisci');
  const [sg, rubrica] = await Promise.all([leggiSafeguarding(), gestisce ? leggiRubrica() : []]);
  const [invii, quanti] = gestisce
    ? await Promise.all([
        prisma.invioSafeguarding.findMany({ orderBy: { il: 'desc' }, take: 10 }),
        Promise.all([destinatari('SQUADRA'), destinatari('TUTTI')]).then(([s, t]) => ({
          SQUADRA: s.length,
          TUTTI: t.length,
        })),
      ])
    : [[], { SQUADRA: 0, TUTTI: 0 }];
  const pronto = !!sg?.modello.trim() && !!sg.responsabileNome && !!sg.responsabileEmail;

  return (
    <>
      <Intestazione
        titolo="Safeguarding"
        sottotitolo="Tutela contro abusi, violenze e discriminazioni"
        descrizione="Il modello che l'associazione ha adottato per proteggere tutti i tesserati, e la persona a cui rivolgersi, anche in modo riservato."
        azioni={
          gestisce ? (
            <BottoneModale
              etichetta="Modifica"
              icona="modifica"
              titolo="Safeguarding"
              className="btn-ghost"
              larga
            >
              <FormAzione azione={salvaSafeguarding}>
                <p className="titolo-sezione">Il Responsabile</p>
                <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Campo label="Nome e cognome">
                    <input
                      name="responsabileNome"
                      defaultValue={sg?.responsabileNome}
                      className="input"
                      maxLength={120}
                      placeholder="Sig.ra Laura Rossi"
                    />
                  </Campo>
                  <div>
                    <span className="label">Email</span>
                    <SceltaIndirizzi
                      name="responsabileEmailId"
                      rubrica={rubrica}
                      scelti={sg?.responsabileEmailId ? [sg.responsabileEmailId] : []}
                      uno
                      etichetta="Email del Responsabile"
                    />
                  </div>
                  <Campo label="Telefono">
                    <input
                      name="responsabileTelefono"
                      type="tel"
                      defaultValue={sg?.responsabileTelefono}
                      className="input"
                      maxLength={40}
                    />
                  </Campo>
                </div>
                <p className="titolo-sezione mt-5">Il modulo di segnalazione</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  Quello dell&apos;associazione, in PDF o Word: nella pagina si scarica sotto i
                  contatti del Responsabile.
                </p>
                <div className="mt-2 space-y-2">
                  {sg?.moduloNome && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                      <a
                        href="/api/safeguarding/modulo"
                        className="min-w-0 truncate text-nvg underline underline-offset-2"
                      >
                        {sg.moduloNome}
                      </a>
                      <label className="flex items-center gap-2 text-xs text-muted">
                        <input type="checkbox" name="togliModulo" /> Toglilo
                      </label>
                    </div>
                  )}
                  <Campo label={sg?.moduloNome ? 'Sostituiscilo con' : 'Carica il modulo'}>
                    <input
                      type="file"
                      name="modulo"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      className="input"
                    />
                  </Campo>
                </div>
                <p className="titolo-sezione mt-5">Il modello organizzativo</p>
                <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Campo label="Adottato il">
                    <input
                      name="adottatoIl"
                      type="date"
                      defaultValue={inputDate(sg?.adottatoIl)}
                      className="input"
                    />
                  </Campo>
                </div>
                <div className="mt-3">
                  <Campo label="Testo del modello" span>
                    <EditoreMarkdown
                      nome="modello"
                      valore={sg?.modello}
                      righe={22}
                      segnaposto={
                        '# MODELLO ORGANIZZATIVO E DI CONTROLLO\n\nIncolla qui il testo del modello…'
                      }
                    />
                  </Campo>
                </div>
                <PiedeFinestra>
                  <Invia icona="salva">Salva</Invia>
                </PiedeFinestra>
              </FormAzione>
            </BottoneModale>
          ) : undefined
        }
      />

      <div className="space-y-4">
        <div className="card">
          <p className="titolo-sezione">A chi rivolgersi</p>
          {sg?.responsabileNome ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{sg.responsabileNome}</p>
                <p className="text-[11px] text-muted">
                  Responsabile contro abusi, violenze e discriminazioni
                </p>
                <div className="mt-1 space-y-0.5 text-sm">
                  {sg.responsabileEmail && <p className="break-all">{sg.responsabileEmail}</p>}
                  {sg.responsabileTelefono && <p className="num">{sg.responsabileTelefono}</p>}
                </div>
              </div>
              <div className="ml-auto flex flex-wrap justify-end gap-2">
                {sg.responsabileTelefono && (
                  <a
                    href={`tel:${sg.responsabileTelefono.replace(/\s+/g, '')}`}
                    className="btn-ghost btn-sm"
                  >
                    <Icona nome="telefono" size={14} /> Chiama
                  </a>
                )}
                {sg.responsabileEmail && (
                  <a href={`mailto:${sg.responsabileEmail}`} className="btn-primary btn-sm">
                    <Icona nome="email" size={14} /> Scrivi
                  </a>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Il Responsabile non è ancora stato indicato.</p>
          )}
          {sg?.moduloPath && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">Modulo di segnalazione</p>
                <p className="text-[11px] text-muted">
                  Per mettere tutto per iscritto: compilalo e mandalo al Responsabile. Non è
                  obbligatorio: va bene anche a voce o con una email.
                </p>
              </div>
              <a href="/api/safeguarding/modulo" className="btn-ghost btn-sm ml-auto">
                <Icona nome="scarica" size={14} /> Scarica
              </a>
            </div>
          )}
          <p className="mt-3 text-[11px] text-muted">
            Puoi rivolgerti al Responsabile per qualsiasi abuso, molestia o discriminazione che hai
            subito o visto, a voce o per email: la segnalazione resta riservata.
          </p>
        </div>

        {gestisce && (
          <div className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="titolo-sezione">Email a tutti</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {invii[0]
                    ? `Ultimo invio il ${fmtDateTime(invii[0].il)} a ${invii[0].totale} persone`
                    : 'Quando il modello si adotta o cambia, va mandato a tutti i soci e tesserati.'}
                </p>
              </div>
              <BottoneModale
                etichetta="Manda a tutti"
                icona="email"
                titolo="Manda il modello a tutti"
                className="btn-primary btn-sm"
                larga
              >
                {pronto ? (
                  <FormAzione azione={inviaSafeguarding}>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <Campo label="A chi">
                        <select name="a" defaultValue="SQUADRA" className="input">
                          {(Object.keys(DESTINATARI) as (keyof typeof DESTINATARI)[]).map((k) => (
                            <option key={k} value={k}>
                              {DESTINATARI[k]} · {quanti[k]}
                            </option>
                          ))}
                        </select>
                      </Campo>
                      <Campo label="Oggetto">
                        <CampoConDati
                          nome="oggetto"
                          valore={sg?.emailOggetto || OGGETTO_PARTENZA}
                          segnaposti={SEGNAPOSTI_SAFEGUARDING}
                          maxLength={200}
                        />
                      </Campo>
                    </div>
                    <div className="mt-3">
                      <Campo label="Testo" span>
                        <EditoreConDati
                          nome="testo"
                          valore={sg?.emailTesto || TESTO_PARTENZA}
                          righe={14}
                          segnaposti={SEGNAPOSTI_SAFEGUARDING}
                          strumenti={STRUMENTI_EMAIL}
                        />
                      </Campo>
                    </div>
                    <p className="mt-2 text-[11px] text-muted">
                      Si riempiono da soli:{' '}
                      {SEGNAPOSTI_SAFEGUARDING.map((s, i) => (
                        <span key={s.chiave}>
                          {i > 0 && ' · '}
                          <code>{`{${s.chiave}}`}</code> {s.spiega}
                        </span>
                      ))}
                      . L&apos;email parte con lo stile della squadra, una per persona.
                    </p>
                    <PiedeFinestra>
                      <Invia icona="email">Manda</Invia>
                    </PiedeFinestra>
                  </FormAzione>
                ) : (
                  <p className="text-sm text-warn">
                    Prima scrivi il modello e nome ed email del Responsabile, con la matita in cima
                    alla pagina: sono quello che l&apos;email fa conoscere.
                  </p>
                )}
              </BottoneModale>
            </div>
            {invii.length > 0 && (
              <ul className="mt-3 divide-y divide-line text-sm">
                {invii.map((v) => (
                  <li key={v.id} className="py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0 truncate">{v.oggetto}</span>
                      {v.finitoIl ? (
                        v.fallite ? (
                          <Badge tono="warn">
                            {v.partite} partite · {v.fallite} non partite
                          </Badge>
                        ) : (
                          <Badge tono="ok">{v.partite} partite</Badge>
                        )
                      ) : (
                        <Badge>In invio · {v.totale}</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted">
                      {fmtDateTime(v.il)} · {v.da} ·{' '}
                      {DESTINATARI[v.a as keyof typeof DESTINATARI] ?? v.a}
                    </p>
                    {v.errori && (
                      <details className="mt-1 text-[11px] text-muted">
                        <summary className="cursor-pointer">Perché non sono partite</summary>
                        <pre className="mt-1 whitespace-pre-wrap break-all">{v.errori}</pre>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="card">
          <p className="titolo-sezione">Il modello organizzativo</p>
          {sg?.modello.trim() ? (
            <>
              <p className="mt-0.5 text-[11px] text-muted">
                {sg.adottatoIl ? `Adottato il ${fmtDate(sg.adottatoIl)} · ` : ''}
                aggiornato il {fmtDate(sg.aggiornatoIl)}
              </p>
              <div className="mt-3">
                <Markdown testo={sg.modello} />
              </div>
            </>
          ) : (
            <Vuoto
              testo={
                gestisce
                  ? 'Il modello non è ancora scritto: aprilo con la matita e incollalo.'
                  : 'Il modello non è ancora stato pubblicato.'
              }
            />
          )}
        </div>
      </div>
    </>
  );
}
