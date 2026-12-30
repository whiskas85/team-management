import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { elencoOperatori } from '@/lib/query';
import { nomeCompleto, perAvatar } from '@/lib/format';
import { leggiRubrica, type VoceRubrica } from '@/lib/rubrica';
import { TIPI_AUTOMATICI } from '@/lib/posta-domini';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { AzioneBottone } from '@/components/AzioneBottone';
import { BottoneElimina } from '@/components/CardRiga';
import { BottoneModale } from '@/components/Modale';
import { CampiAssegna } from '@/components/CampiAssegna';
import { DominiPosta } from '@/components/DominiPosta';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { MittentiAutomatici } from '@/components/MittentiAutomatici';
import { Persona } from '@/components/Persona';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { SceltaIndirizzi } from '@/components/SceltaIndirizzi';
import {
  assegnaAccount,
  eliminaAccount,
  provaAccount,
  salvaAccount,
  togliAccesso,
} from '@/actions/caselle';

export const dynamic = 'force-dynamic';

/** Un account nuovo, o quello che c'è: la password non si rimostra mai. */
function CampiAccount({
  account,
  rubrica,
  dominio,
}: {
  account?: {
    id: string;
    nomeMittente: string;
    mittenteId: string | null;
    passwordCifrata: string | null;
  };
  rubrica: VoceRubrica[];
  dominio?: string;
}) {
  return (
    <FormAzione azione={salvaAccount}>
      {account && <input type="hidden" name="id" value={account.id} />}
      <div className="space-y-4">
        {!account && (
          <Campo label="Indirizzo *">
            <input
              name="email"
              type="email"
              required
              maxLength={200}
              autoComplete="off"
              placeholder={`segreteria@${dominio ?? 'lamiasquadra.it'}`}
              className="input"
            />
          </Campo>
        )}
        <Campo
          label={account?.passwordCifrata ? 'Password (vuota: resta quella salvata)' : 'Password'}
        >
          <input name="password" type="password" autoComplete="new-password" className="input" />
          <p className="mt-1 text-[11px] text-muted">
            Quella della casella. Si prova subito e si salva cifrata. Se non la sai, lasciala vuota:
            la mette chi leggerà la posta, da «Le mie email».
          </p>
        </Campo>
        <Campo label="Nome che vede chi riceve">
          <input
            name="nomeMittente"
            defaultValue={account?.nomeMittente}
            maxLength={100}
            placeholder="es. Segreteria"
            className="input"
          />
        </Campo>
        <div>
          <span className="label">Mittente, se diverso dall’indirizzo</span>
          <SceltaIndirizzi
            name="mittenteId"
            rubrica={rubrica}
            scelti={account?.mittenteId ? [account.mittenteId] : []}
            uno
            vuota="L’indirizzo stesso"
            etichetta="Mittente"
          />
        </div>
      </div>
      <PiedeFinestra>
        <Invia icona="salva">{account ? 'Salva' : 'Aggiungi'}</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}

/**
 * Gli account email della squadra: quali sono, chi li usa e da quale partono
 * le email automatiche. Qui si gestiscono, non si leggono: la posta la vede
 * solo chi ce l'ha assegnata, da «Posta».
 */
export default async function EmailSquadraPage() {
  const me = await requirePermesso('sistema.posta');
  const [account, mittenti, persone, rubrica, dominio] = await Promise.all([
    prisma.casellaPosta.findMany({
      orderBy: { email: 'asc' },
      include: {
        dominio: { select: { imapHost: true } },
        automatici: { select: { tipo: true } },
        accessi: {
          orderBy: [{ leggere: 'desc' }, { user: { cognome: 'asc' } }],
          include: { user: { select: { id: true, nome: true, cognome: true, callsign: true } } },
        },
      },
    }),
    prisma.mittenteAutomatico.findMany({
      select: { tipo: true, casella: { select: { id: true, email: true } } },
    }),
    elencoOperatori(false),
    leggiRubrica(),
    prisma.dominioPosta.findFirst({ orderBy: { creatoIl: 'asc' }, select: { dominio: true } }),
  ]);
  const collegati = account.filter((c) => c.passwordCifrata);

  return (
    <>
      <Intestazione
        titolo="Email della squadra"
        sottotitolo="Gli account, chi li usa e da quale partono le email automatiche"
      />

      <div className="space-y-6">
        {dominio && (
          <section>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="titolo-sezione">Account</h2>
                <p className="mt-1 text-xs text-muted">
                  {account.length === 0
                    ? 'Aggiungi gli indirizzi della squadra e assegnali a chi li usa'
                    : `${account.length} account. La posta la legge solo chi ce l’ha assegnata`}
                </p>
              </div>
              <BottoneModale
                etichetta="Aggiungi"
                icona="aggiungi"
                titolo="Nuovo account"
                className="btn-ghost btn-sm shrink-0"
              >
                <CampiAccount rubrica={rubrica} dominio={dominio.dominio} />
              </BottoneModale>
            </div>
            <div className="space-y-3">
              {account.map((c) => {
                const usi = TIPI_AUTOMATICI.filter((t) =>
                  c.automatici.some((a) => a.tipo === t.tipo),
                );
                return (
                  <div key={c.id} className="card">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="flex flex-wrap items-center gap-2 break-all font-medium">
                          {c.email}
                          {!c.passwordCifrata ? (
                            <Badge tono="warn">da collegare</Badge>
                          ) : c.errore ? (
                            <Badge tono="danger">password da riscrivere</Badge>
                          ) : (
                            <Badge tono="ok">collegato</Badge>
                          )}
                        </h3>
                        <p className="mt-1 text-xs text-muted">
                          {[
                            c.nomeMittente,
                            usi.length > 0 &&
                              `Email automatiche: ${usi.map((t) => t.nome.toLowerCase()).join(', ')}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <BottoneElimina
                        azione={eliminaAccount}
                        valori={{ id: c.id }}
                        conferma={`Togliere ${c.email}? ${
                          usi.some((t) => t.tipo === 'predefinita')
                            ? 'È l’account predefinito: le email automatiche si fermano finché non ne scegli un altro. '
                            : ''
                        }La password si cancella, le email restano dal fornitore.`}
                        etichetta={`Togli ${c.email}`}
                      />
                      <BottoneModale
                        etichetta={`Modifica ${c.email}`}
                        titolo={c.email}
                        className="btn-ghost btn-sm"
                      >
                        <CampiAccount
                          account={{
                            id: c.id,
                            nomeMittente: c.nomeMittente,
                            mittenteId: c.mittenteId,
                            passwordCifrata: c.passwordCifrata && 'sì',
                          }}
                          rubrica={rubrica}
                        />
                      </BottoneModale>
                    </div>

                    <div className="mt-3 border-t border-line pt-3">
                      {c.accessi.length === 0 ? (
                        <p className="text-xs text-muted">
                          Non è assegnato a nessuno
                          {usi.length > 0 ? ': serve solo per le email automatiche.' : '.'}
                        </p>
                      ) : (
                        <ul className="flex flex-wrap gap-2">
                          {c.accessi.map((a) => (
                            <li
                              key={a.id}
                              className="flex items-center gap-1.5 rounded-md border border-line bg-surface2 py-0.5 pl-2.5 pr-1 text-sm"
                            >
                              <Persona persona={perAvatar(a.user)}>{nomeCompleto(a.user)}</Persona>
                              <span className="text-[11px] text-muted">
                                {a.leggere ? 'legge e risponde' : 'manda soltanto'}
                              </span>
                              <BottoneElimina
                                piccolo
                                azione={togliAccesso}
                                valori={{ id: a.id }}
                                conferma={`Togliere ${c.email} a ${nomeCompleto(a.user)}?`}
                                etichetta={`Togli ${c.email} a ${nomeCompleto(a.user)}`}
                              />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      {c.passwordCifrata && (
                        <AzioneBottone
                          azione={provaAccount}
                          valori={{ id: c.id }}
                          className="btn-ghost btn-sm"
                        >
                          Mandami una prova
                        </AzioneBottone>
                      )}
                      <BottoneModale
                        etichetta="Assegna"
                        icona="aggiungi"
                        titolo={`Chi usa ${c.email}`}
                        className="btn-primary btn-sm"
                      >
                        <FormAzione azione={assegnaAccount}>
                          <input type="hidden" name="id" value={c.id} />
                          <CampiAssegna
                            io={me.id}
                            soloMandare={!c.dominio.imapHost}
                            collegata={
                              !!c.passwordCifrata &&
                              !c.accessi.some((a) => a.leggere && a.userId === me.id)
                            }
                            persone={persone.map((p) => ({
                              id: p.id,
                              nome:
                                `${p.cognome} ${p.nome}` + (p.callsign ? ` · ${p.callsign}` : ''),
                            }))}
                          />
                          <PiedeFinestra>
                            <Invia icona="salva">Assegna</Invia>
                          </PiedeFinestra>
                        </FormAzione>
                      </BottoneModale>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {collegati.length > 0 && (
          <MittentiAutomatici
            tipi={[...TIPI_AUTOMATICI]}
            scelte={Object.fromEntries(mittenti.map((m) => [m.tipo, m.casella]))}
            account={collegati.map((c) => ({ id: c.id, email: c.email }))}
          />
        )}

        <DominiPosta proposto="" />
      </div>
    </>
  );
}
