import { inDemo } from '@/lib/ambiente';
import { headers } from 'next/headers';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDate, fmtDateTime, nomeCompleto } from '@/lib/format';
import { elencoLeggibile } from '@/lib/mcp/strumenti';

import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import { creaChiaveMcp, revocaChiaveMcp } from '@/actions/mcp';
import { togliConsenso } from '@/actions/oidc';
import { CopiaTesto } from '@/components/CopiaTesto';
import { Icona } from '@/components/Icona';
import { marchio } from '@/lib/mia-squadra';
import { BottoneElimina, CardRiga } from '@/components/CardRiga';

export const dynamic = 'force-dynamic';

/**
 * Le chiavi con cui un assistente lavora al posto tuo.
 *
 * La pagina è di tutti, non solo dell'admin: una chiave non dà poteri, li
 * eredita. Chi è atleta collega un assistente che vede il calendario e risponde
 * alle attività; chi tiene la segreteria ne collega uno che vede anche le
 * quote. Per questo l'elenco degli strumenti qui sotto è calcolato sui ruoli di
 * chi guarda: è la risposta onesta alla domanda "cosa gli sto dando".
 */
export default async function AssistentePage() {
  const me = await requireUser();

  // nel portale demo nessun assistente si collega: le chiavi e il connettore
  // lavorerebbero su un account di tutti i visitatori
  if (inDemo) {
    return (
      <>
        <Intestazione
          titolo="Assistente"
          sottotitolo="Claude e gli altri assistenti, al lavoro nel gestionale"
        />
        <div className="card text-sm">
          <p>
            Nel gestionale vero ognuno può collegare un assistente come Claude, anche dall’app sul
            telefono: vede quello che vedi tu, e fa per te quello che puoi fare tu (rispondere alle
            attività, registrare un incasso, scrivere in bacheca).
          </p>
          <p className="mt-2 text-muted">
            Nel portale demo non si collega: l’account è condiviso con gli altri visitatori.
          </p>
        </div>
      </>
    );
  }

  const intestazioni = await headers();
  const host = intestazioni.get('host');
  const indirizzo = host
    ? `${intestazioni.get('x-forwarded-proto') ?? 'http'}://${host}`
    : undefined;

  const chiavi = await prisma.tokenMcp.findMany({
    where: { userId: me.id, revocatoIl: null },
    orderBy: { creatoIl: 'desc' },
  });

  // gli assistenti collegati con OAuth (Claude dal web e dal telefono)
  const collegati = await prisma.consensoApp.findMany({
    where: { userId: me.id, app: { assistente: true } },
    orderBy: { usatoIl: 'desc' },
    include: { app: { select: { nome: true, redirectUris: true } } },
  });

  const strumenti = await elencoLeggibile(me);
  const indirizzoMcp = `${indirizzo ?? 'https://il-tuo-indirizzo'}/api/mcp`;
  const m = await marchio();
  const scrivono = strumenti.filter((s) => s.scrive);

  return (
    <>
      <Intestazione
        titolo="Assistente"
        sottotitolo="Collega un assistente al gestionale: farà quello che potresti fare tu, e nient’altro"
        azioni={
          <BottoneModale etichetta="Nuova chiave" icona="chiave" titolo="Nuova chiave" larga>
            <FormAzione azione={creaChiaveMcp} indirizzo={indirizzo} restaAperto>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Campo label="Come la chiami">
                  <input
                    name="nome"
                    className="input"
                    placeholder="Claude sul portatile"
                    maxLength={60}
                  />
                </Campo>
                <Campo label="Scade fra (giorni)">
                  <input
                    name="giorni"
                    type="number"
                    min={1}
                    max={730}
                    className="input"
                    placeholder="vuoto = non scade"
                  />
                </Campo>
              </div>
              <Invia icona="chiave">Crea la chiave</Invia>
            </FormAzione>
          </BottoneModale>
        }
      />

      <div className="mb-6 rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
        Una chiave <strong>è come la tua password</strong>: chi ce l’ha lavora a nome tuo, e quello
        che fa risulta fatto da te. Non passarla a nessuno, e se un computer non è più tuo revoca la
        chiave che ci gira sopra invece di cambiarla.
      </div>

      {/* ---------------------------------------------------- le mie chiavi */}
      <div className="card mb-6">
        <p className="titolo-sezione mb-3">Le tue chiavi</p>

        {chiavi.length === 0 ? (
          <Vuoto testo="Nessuna chiave attiva. Finché non ne crei una, nessun assistente entra." />
        ) : (
          <div className="space-y-2">
            {chiavi.map((c) => {
              const scaduta = c.scadeIl != null && c.scadeIl < new Date();
              return (
                <CardRiga
                  key={c.id}
                  titolo={
                    <span className="flex flex-wrap items-center gap-2">
                      {c.nome}
                      <code className="num rounded bg-surface2 px-1.5 py-0.5 text-[11px] font-normal text-muted">
                        {c.prefisso}…
                      </code>
                    </span>
                  }
                  sottotitolo={
                    <span className="num">
                      creata {fmtDate(c.creatoIl)}
                      {c.scadeIl ? ` · scade ${fmtDate(c.scadeIl)}` : ''}
                      {c.ultimoUsoIl ? ` · usata ${fmtDateTime(c.ultimoUsoIl)}` : ' · mai usata'}
                    </span>
                  }
                  elimina={
                    <BottoneElimina
                      azione={revocaChiaveMcp}
                      valori={{ id: c.id }}
                      conferma="Revocare questa chiave? L’assistente che la usa smetterà subito di funzionare."
                      etichetta={`Revoca la chiave ${c.nome}`}
                    />
                  }
                >
                  {scaduta && <Badge tono="danger">scaduta</Badge>}
                </CardRiga>
              );
            })}
          </div>
        )}
      </div>

      {/* ------------------------------------------- Claude, anche dal telefono */}
      <div className="card mb-6">
        <p className="titolo-sezione mb-2">Claude, anche dal telefono</p>
        <p className="mb-2 text-sm text-muted">
          Senza chiave: Claude ti fa entrare qui e ti chiede il permesso. Si fa una volta sola, dal
          sito di Claude, e poi il gestionale c’è anche nell’app sul telefono.
        </p>
        {/* Tre passi, ognuno col suo gesto: copiare, aprire, collegare. Scritto
            e basta, l'indirizzo andava selezionato a mano e Claude cercato
            fra le impostazioni. */}
        <ol className="mb-4 space-y-3 text-sm">
          <li className="flex gap-3">
            <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-nvg/15 text-xs text-nvg">
              1
            </span>
            <div className="min-w-0 flex-1">
              <p>Copia l’indirizzo del gestionale.</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="num min-w-0 select-all break-all rounded bg-surface2 px-2.5 py-1.5 text-ink">
                  {indirizzoMcp}
                </code>
                <CopiaTesto testo={indirizzoMcp} etichetta="Copia l’indirizzo" />
              </div>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-nvg/15 text-xs text-nvg">
              2
            </span>
            <div className="min-w-0 flex-1">
              <p>
                Apri i connettori di Claude, poi{' '}
                <strong>Aggiungi → Connettore personalizzato</strong>: come nome{' '}
                <strong>{m.nomeGestionale}</strong>, come indirizzo incolla quello copiato.
              </p>
              <a
                href="https://claude.ai/settings/connectors"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost btn-sm mt-1.5"
              >
                <Icona nome="apri" size={14} />
                Apri i connettori di Claude
              </a>
            </div>
          </li>
          <li className="flex gap-3">
            <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-nvg/15 text-xs text-nvg">
              3
            </span>
            <p className="min-w-0 flex-1">
              Premi <strong>Collega</strong>: si apre il gestionale, entri e dici «Va bene,
              collega». Da lì Claude c’è anche nell’app sul telefono.
            </p>
          </li>
        </ol>

        {collegati.length > 0 && (
          <div className="space-y-2">
            {collegati.map((c) => (
              <CardRiga
                key={c.id}
                titolo={c.app.nome}
                sottotitolo={
                  <span className="num">
                    collegato {fmtDate(c.il)} · usato {fmtDateTime(c.usatoIl)}
                  </span>
                }
                elimina={
                  <BottoneElimina
                    azione={togliConsenso}
                    valori={{ appId: c.appId }}
                    conferma={`Scollegare «${c.app.nome}»? Smette subito di lavorare a nome tuo.`}
                    etichetta={`Scollega ${c.app.nome}`}
                  />
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* ---------------------------------------------------- come si collega */}
      <div className="card mb-6">
        <p className="titolo-sezione mb-2">Con una chiave</p>
        <p className="mb-3 text-sm text-muted">
          Quando crei una chiave trovi già il comando pronto da copiare. In alternativa, l’indirizzo
          da dare a mano a un assistente che parla MCP è questo, con la chiave nell’intestazione{' '}
          <code className="num text-ink">Authorization: Bearer</code>:
        </p>
        <code className="num block select-all break-all rounded bg-surface2 px-3 py-2 text-sm text-ink">
          {indirizzo ?? 'https://il-tuo-indirizzo'}/api/mcp
        </code>
        <p className="mt-2 text-[11px] text-muted">
          L’indirizzo è pubblico: funziona da qualunque computer o servizio, dentro o fuori da
          ZeroTier.
        </p>
      </div>

      {/* ---------------------------------------------------- cosa può fare */}
      <div className="card">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <p className="titolo-sezione">Cosa potrà fare</p>
          <span className="text-[11px] text-muted">
            {nomeCompleto(me)} ·{' '}
            {me.ruoli.length > 0 ? me.ruoli.map((r) => r.nome).join(' · ') : 'nessun ruolo'}
          </span>
        </div>
        <p className="mb-3 text-xs text-muted">
          Questo elenco è calcolato sui tuoi ruoli adesso. Se domani ne guadagni o ne perdi uno, le
          chiavi che hai già cambiano con te: non c’è un secondo elenco di permessi da tenere
          allineato.{' '}
          {scrivono.length > 0 && (
            <>
              Le voci in <span className="text-warn">ambra</span> modificano i dati.
            </>
          )}
        </p>

        <div className="space-y-1.5">
          {strumenti.map((s) => (
            <div key={s.nome} className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <code className={`num text-xs ${s.scrive ? 'text-warn' : 'text-nvg'}`}>{s.nome}</code>
              <span className="min-w-0 flex-1 text-muted">{s.descrizione}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
