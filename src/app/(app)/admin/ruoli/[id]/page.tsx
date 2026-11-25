import { perAvatar } from '@/lib/format';
import { Persona } from '@/components/Persona';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { AZIONI } from '@/lib/permessi';
import { Campo, Intestazione } from '@/components/ui';
import { BadgeRuolo } from '@/components/BadgeRuolo';
import { FormAzione, Conferma } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { EditorRuolo } from '@/components/EditorRuolo';
import { eliminaRuolo, ripristinaRuolo, salvaRuolo } from '@/actions/ruoli';

export const dynamic = 'force-dynamic';

const TONI: [string, string][] = [
  ['ok', 'Verde'],
  ['info', 'Azzurro'],
  ['warn', 'Arancio'],
  ['danger', 'Rosso'],
  ['neutro', 'Grigio'],
];

/** Un ruolo: nome, colore, descrizione e l'albero delle azioni che permette. */
export default async function RuoloPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermesso('sistema.ruoli');
  const { id } = await params;
  const r = await prisma.ruolo.findUnique({
    where: { id },
    include: {
      persone: {
        where: { stato: { not: 'DISABILITATO' } },
        orderBy: [{ cognome: 'asc' }, { nome: 'asc' }],
        select: { id: true, nome: true, cognome: true, callsign: true },
      },
    },
  });
  if (!r) notFound();
  const admin = r.chiave === 'ADMIN';
  const permessi = admin ? AZIONI.filter((a) => !a.attributo).map((a) => a.chiave) : r.permessi;

  return (
    <>
      <Intestazione
        titolo={r.nome}
        sottotitolo={
          admin
            ? 'Può sempre tutto: non si modifica e non si elimina'
            : r.chiave
              ? 'Ruolo di fabbrica: si modifica e si riporta com’era'
              : 'Ruolo creato dalla squadra'
        }
        azioni={
          <Link href="/admin/ruoli" className="btn-ghost btn-sm">
            ← Ruoli
          </Link>
        }
      />

      <FormAzione azione={salvaRuolo} className="space-y-6">
        <input type="hidden" name="id" value={r.id} />
        <div className="card grid gap-4 sm:grid-cols-3">
          <Campo label="Nome *">
            <input
              name="nome"
              required
              maxLength={40}
              defaultValue={r.nome}
              disabled={admin}
              className="input"
            />
          </Campo>
          <Campo label="Colore">
            <select name="tono" defaultValue={r.tono} disabled={admin} className="input">
              {TONI.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </Campo>
          <div className="flex items-end">
            <BadgeRuolo ruolo={r} />
          </div>
          <Campo label="Descrizione" span>
            <input
              name="descrizione"
              maxLength={200}
              defaultValue={r.descrizione ?? ''}
              disabled={admin}
              className="input"
            />
          </Campo>
        </div>

        <div>
          <h2 className="titolo-sezione mb-3">Cosa può fare</h2>
          <EditorRuolo iniziali={permessi} solaLettura={admin} />
        </div>

        {!admin && <Invia icona="salva">Salva il ruolo</Invia>}
      </FormAzione>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="titolo-sezione mb-2">
            Chi ce l’ha · <span className="num">{r.persone.length}</span>
          </h2>
          {r.persone.length === 0 ? (
            <p className="text-sm text-muted">Nessuno, per ora.</p>
          ) : (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
              {r.persone.map((p) => (
                <li key={p.id}>
                  <Persona persona={perAvatar(p)} href={`/admin/operatori/${p.id}`} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-muted">
            I ruoli si danno dalla scheda della persona, o a più persone insieme da Operatori →
            Tutti.
          </p>
        </div>

        {!admin && (
          <div className="card space-y-3">
            {r.chiave ? (
              <FormAzione azione={ripristinaRuolo}>
                <input type="hidden" name="id" value={r.id} />
                <p className="text-sm text-muted">
                  Riporta nome, colore, descrizione e azioni a come erano all’inizio. Le persone che
                  hanno il ruolo lo tengono.
                </p>
                <Conferma
                  className="btn-ghost btn-sm"
                  icona="riapri"
                  messaggio={`Riportare «${r.nome}» alle impostazioni di fabbrica? Le modifiche fatte si perdono.`}
                >
                  Ripristina le impostazioni di fabbrica
                </Conferma>
              </FormAzione>
            ) : (
              <FormAzione azione={eliminaRuolo}>
                <input type="hidden" name="id" value={r.id} />
                <p className="text-sm text-muted">
                  Eliminandolo, chi lo aveva lo perde
                  {r.persone.length > 0 ? ` (${r.persone.length} persone)` : ''}: restano i suoi
                  altri ruoli.
                </p>
                <Conferma
                  className="btn-ghost btn-sm text-danger"
                  icona="elimina"
                  messaggio={`Eliminare il ruolo «${r.nome}»?`}
                >
                  Elimina il ruolo
                </Conferma>
              </FormAzione>
            )}
          </div>
        )}
      </div>
    </>
  );
}
