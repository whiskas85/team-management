import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { nomeCompleto } from '@/lib/format';
import { puo } from '@/lib/permessi';
import { FORNITORI_CASELLE, TIPI_AUTOMATICI } from '@/lib/posta-domini';
import { linkPosta } from '@/lib/posta-link';
import { mieCaselle, type MiaCasella } from '@/lib/posta-casella';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { BottoneModale } from '@/components/Modale';
import { EditoreMarkdown, STRUMENTI_EMAIL } from '@/components/EditoreMarkdown';
import { FormAzione } from '@/components/Form';
import { Icona } from '@/components/Icona';
import { Invia } from '@/components/Bottone';
import { MittentiAutomatici } from '@/components/MittentiAutomatici';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { salvaMiaEmail } from '@/actions/caselle';

export const dynamic = 'force-dynamic';

function Modulo({ c }: { c: MiaCasella }) {
  const nota = FORNITORI_CASELLE.find((f) => f.id === c.dominio.fornitore && f.id !== 'aruba')?.nota;
  return (
    <FormAzione azione={salvaMiaEmail}>
      <input type="hidden" name="id" value={c.id} />
      <div className="space-y-4">
        {c.accesso.leggere && (
          <Campo
            label={
              c.passwordCifrata && !c.errore
                ? 'Password (vuota: resta quella salvata)'
                : 'Password della casella *'
            }
          >
            <input
              name="password"
              type="password"
              required={!c.passwordCifrata || !!c.errore}
              autoComplete="new-password"
              className="input"
            />
            <p className="mt-1 text-[11px] text-muted">
              È quella della casella, non del gestionale. Si prova subito e si salva cifrata, per
              tutti quelli che usano questo account.{nota && ` ${nota}`}
            </p>
          </Campo>
        )}
        <div>
          <span className="label">La tua firma, in fondo alle email</span>
          <EditoreMarkdown
            nome="firma"
            valore={c.accesso.firma}
            righe={3}
            strumenti={STRUMENTI_EMAIL}
            aiuto={false}
          />
        </div>
        {c.accesso.leggere && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="avvisi"
              defaultChecked={c.accesso.avvisi}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
            />
            <span>
              Avvisami quando arriva posta
              <span className="block text-[11px] text-muted">
                Con una notifica, sui dispositivi dove le hai accese.
              </span>
            </span>
          </label>
        )}
      </div>
      <PiedeFinestra>
        <Invia icona="salva">Salva</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}

/** Gli account email assegnati a chi guarda, e i mittenti delle funzioni che gestisce. */
export default async function MieEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ mandata?: string }>;
}) {
  const me = await requireUser();
  const mie = await mieCaselle(me.id);
  if (mie.length === 0) redirect('/dashboard');
  const tipi = TIPI_AUTOMATICI.filter((t) => puo(me, t.permesso));
  const [lettori, mittenti] = await Promise.all([
    prisma.accessoCasella.findMany({
      where: { casellaId: { in: mie.map((c) => c.id) }, leggere: true, userId: { not: me.id } },
      select: {
        casellaId: true,
        user: { select: { nome: true, cognome: true, callsign: true } },
      },
    }),
    prisma.mittenteAutomatico.findMany({
      select: { tipo: true, casella: { select: { id: true, email: true } } },
    }),
  ]);
  const { mandata } = await searchParams;

  return (
    <>
      <Intestazione
        titolo="Le mie email"
        sottotitolo="Gli account della squadra che puoi usare: te li assegna l’admin"
        azioni={
          mie.some((c) => c.accesso.leggere) && (
            <Link href="/posta" prefetch={false} className="btn-ghost btn-sm">
              Vai alla posta
            </Link>
          )
        }
      />
      {mandata && (
        <p
          role="status"
          className="mb-4 rounded-md border border-nvg/40 bg-nvg/10 px-3 py-2 text-sm text-nvg"
        >
          Email mandata.
        </p>
      )}
      <div className="space-y-3">
        {mie.map((c) => {
          const altri = lettori.filter((l) => l.casellaId === c.id).map((l) => nomeCompleto(l.user));
          const pronta = !!c.passwordCifrata && !c.errore;
          return (
            <div key={c.id} className="card">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="flex flex-wrap items-center gap-2 break-all font-medium">
                    {c.email}
                    {!c.passwordCifrata ? (
                      <Badge tono="warn">da collegare</Badge>
                    ) : (
                      c.errore && <Badge tono="danger">password da riscrivere</Badge>
                    )}
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {c.accesso.leggere
                      ? `Leggi e rispondi · notifiche ${c.accesso.avvisi ? 'accese' : 'spente'}`
                      : 'Puoi mandare, non leggere'}
                    {altri.length > 0 && ` · la legge anche ${altri.join(', ')}`}
                  </p>
                  {!pronta && !c.accesso.leggere && (
                    <p className="mt-1 text-xs text-warn">
                      La password la mette l’admin: finché manca non si può mandare.
                    </p>
                  )}
                </div>
                {!me.vistoDa && (
                  <BottoneModale
                    etichetta={`Modifica ${c.email}`}
                    titolo={c.email}
                    className="btn-ghost btn-sm"
                  >
                    <Modulo c={c} />
                  </BottoneModale>
                )}
              </div>
              {!me.vistoDa && (
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {pronta ? (
                    <>
                      {c.accesso.leggere && (
                        <Link
                          href={linkPosta('', { c: c.id })}
                          prefetch={false}
                          className="btn-ghost btn-sm"
                        >
                          Leggi
                        </Link>
                      )}
                      <Link
                        href={linkPosta('/scrivi', { c: c.id })}
                        prefetch={false}
                        className="btn-primary btn-sm"
                      >
                        <Icona nome="email" size={15} /> Scrivi
                      </Link>
                    </>
                  ) : (
                    c.accesso.leggere && (
                      <BottoneModale
                        etichetta="Metti la password"
                        titolo={c.email}
                        className="btn-primary btn-sm"
                      >
                        <Modulo c={c} />
                      </BottoneModale>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {tipi.length > 0 && !me.vistoDa && (
        <div className="mt-6">
          <MittentiAutomatici
            tipi={tipi}
            scelte={Object.fromEntries(mittenti.map((m) => [m.tipo, m.casella]))}
            account={mie
              .filter((c) => c.passwordCifrata)
              .map((c) => ({ id: c.id, email: c.email }))}
          />
        </div>
      )}
    </>
  );
}
