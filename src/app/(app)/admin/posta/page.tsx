import Link from 'next/link';
import { SceltaIndirizzi } from '@/components/SceltaIndirizzi';
import { leggiRubrica } from '@/lib/rubrica';
import { DominiPosta } from '@/components/DominiPosta';
import { dominioDi } from '@/lib/posta-domini';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime } from '@/lib/format';
import { ARUBA, FORNITORI } from '@/lib/posta';
import { SceltaFornitorePosta } from '@/components/SceltaFornitorePosta';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { AzioneBottone } from '@/components/AzioneBottone';
import { provaEmail, salvaServerPosta, togliServerPosta } from '@/actions/posta';

export const dynamic = 'force-dynamic';

/**
 * Il server di posta della squadra: da qui partono le email del gestionale.
 *
 * Si parte dai dati di Aruba, che è dove sta la casella del dominio: basta
 * scrivere la casella e la sua password. Salvando si prova il collegamento,
 * e una prova vera — un'email a sé stessi — dice se arriva.
 */
export default async function PostaPage() {
  await requirePermesso('sistema.posta');
  const [s, rubrica] = await Promise.all([
    prisma.serverPosta.findUnique({ where: { id: 'unico' }, include: { mittente: true } }),
    leggiRubrica(),
  ]);
  const mittente = s?.mittente?.email ?? s?.utente;

  return (
    <>
      <Intestazione
        titolo="Impostazioni email"
        sottotitolo="Due cose separate: la casella da cui scrive il gestionale, e quelle con cui scrivono le persone"
      />

      <h2 className="text-lg font-semibold">Email automatiche</h2>
      <p className="mb-4 mt-1 text-sm text-muted">
        La casella da cui il gestionale manda da solo, per esempio noreply@: password, verifiche,
        certificati, iscrizioni. Da qui si manda soltanto: nessuno ci legge o risponde.
      </p>

      {s && (
        <div className="card mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <p className="titolo-sezione">Collegato</p>
            {s.erroreProva ? (
              <Badge tono="danger">Non funziona</Badge>
            ) : (
              <Badge tono="ok">Funziona</Badge>
            )}
          </div>
          <p className="mt-2 text-sm">
            {s.nomeMittente ? `${s.nomeMittente} <${mittente}>` : mittente} · {s.host}:{s.porta}
          </p>
          {s.provatoIl && (
            <p className="text-xs text-muted">
              Ultima prova: {fmtDateTime(s.provatoIl)}
              {s.erroreProva ? ` — ${s.erroreProva}` : ', andata bene.'}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <AzioneBottone
              azione={provaEmail}
              valori={{}}
              icona="email"
              className="btn-primary btn-sm"
            >
              Mandami un’email di prova
            </AzioneBottone>
            <AzioneBottone
              azione={togliServerPosta}
              valori={{}}
              conferma="Scollegare il server di posta? Le credenziali si cancellano."
              icona="elimina"
              className="btn-ghost btn-sm"
            >
              Scollega
            </AzioneBottone>
          </div>
        </div>
      )}

      <div className="card">
        <p className="titolo-sezione mb-1">{s ? 'Cambia i dati' : 'Collega il server'}</p>
        <p className="mb-4 text-xs text-muted">
          Scegli il fornitore della casella: server, porta e SSL si scrivono da soli, e bastano
          indirizzo e password. Va bene qualsiasi fornitore che offra l’invio SMTP: con «Altro» i
          dati si scrivono a mano.
        </p>
        <FormAzione azione={salvaServerPosta} restaAperto>
          <div className="grid gap-4 sm:grid-cols-2">
            <SceltaFornitorePosta
              fornitori={FORNITORI}
              iniziale={s ? (FORNITORI.find((f) => f.host === s.host)?.id ?? 'altro') : ARUBA.id}
            />
            <Campo label="Casella (utente) *">
              <input
                name="utente"
                type="email"
                required
                defaultValue={s?.utente ?? ''}
                className="input"
                placeholder="es. info@lamiasquadra.it"
                autoComplete="off"
              />
            </Campo>
            <Campo label={s ? 'Password (vuota: resta quella salvata)' : 'Password *'}>
              <input
                name="password"
                type="password"
                required={!s}
                className="input"
                autoComplete="new-password"
              />
            </Campo>
            <div>
              <span className="label">Mittente</span>
              <SceltaIndirizzi
                name="mittenteId"
                rubrica={rubrica}
                scelti={s?.mittenteId ? [s.mittenteId] : []}
                uno
                vuota="La casella stessa"
                etichetta="Mittente"
              />
            </div>
            <Campo label="Nome del mittente">
              <input
                name="nomeMittente"
                defaultValue={s?.nomeMittente ?? ''}
                className="input"
                placeholder="es. La mia squadra"
              />
            </Campo>
            <Campo label="Server SMTP *">
              <input name="host" required defaultValue={s?.host ?? ARUBA.host} className="input" />
            </Campo>
            <div className="grid grid-cols-[1fr_auto] items-end gap-3">
              <Campo label="Porta">
                <input
                  name="porta"
                  type="number"
                  defaultValue={s?.porta ?? ARUBA.porta}
                  className="input"
                />
              </Campo>
              <label className="mb-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="sicuro"
                  defaultChecked={s?.sicuro ?? ARUBA.sicuro}
                  className="h-4 w-4 accent-nvg"
                />
                SSL
              </label>
            </div>
          </div>
          <p className="text-xs text-muted">
            Porta 465 con SSL (Aruba), oppure 587 senza SSL: allora la connessione passa a TLS dopo
            il saluto. La password si salva cifrata e non si rimostra.
          </p>
          <Invia icona="salva">Salva e prova il collegamento</Invia>
        </FormAzione>
      </div>

      <h2 className="mt-10 text-lg font-semibold">Caselle delle persone</h2>
      <p className="mt-1 text-sm text-muted">
        Quelle del segretario, del presidente e di chi deve leggere e rispondere. Qui si dice solo
        su quale dominio stanno; ognuno collega la sua dal{' '}
        <Link href="/profilo#posta" className="text-nvg hover:underline">
          profilo
        </Link>{' '}
        e la usa da «Posta», nel menu.
      </p>
      <DominiPosta proposto={dominioDi(s?.utente ?? '')} />
    </>
  );
}
