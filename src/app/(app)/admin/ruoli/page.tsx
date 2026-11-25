import { Persona } from '@/components/Persona';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { AZIONI, CATALOGO, PROPRIE, permessiDaRuoli } from '@/lib/permessi';
import { fmtDateTime } from '@/lib/format';
import { Campo, Intestazione } from '@/components/ui';
import { BadgeRuolo } from '@/components/BadgeRuolo';
import { BottoneModale } from '@/components/Modale';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { creaRuolo } from '@/actions/ruoli';

export const dynamic = 'force-dynamic';

/**
 * I ruoli della squadra: chi può fare cosa.
 *
 * Ogni ruolo è un elenco di azioni prese dal catalogo (lib/permessi), che
 * segue le pagine del gestionale. Una persona può avere più ruoli: le azioni si
 * sommano. Tre viste: i ruoli, «chi può cosa» (le azioni contro i ruoli) e il
 * registro delle modifiche.
 */
export default async function RuoliPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  await requirePermesso('sistema.ruoli');
  const { vista } = await searchParams;

  const ruoli = await prisma.ruolo.findMany({
    orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
    include: {
      _count: { select: { persone: { where: { stato: { not: 'DISABILITATO' } } } } },
    },
  });

  const viste = [
    { chiave: 'ruoli', testo: 'Ruoli' },
    { chiave: 'matrice', testo: 'Chi può cosa' },
    { chiave: 'registro', testo: 'Registro' },
  ];
  const attuale = viste.some((v) => v.chiave === vista) ? vista! : 'ruoli';

  return (
    <>
      <Intestazione
        titolo="Ruoli"
        sottotitolo="Chi può fare cosa. Una persona può avere più ruoli: le azioni si sommano"
        azioni={
          <BottoneModale etichetta="Nuovo ruolo" icona="aggiungi" titolo="Nuovo ruolo">
            <FormAzione azione={creaRuolo}>
              <Campo label="Nome *">
                <input name="nome" required maxLength={40} className="input" />
              </Campo>
              <Campo label="Descrizione">
                <input name="descrizione" maxLength={200} className="input" />
              </Campo>
              <Campo label="Parti da">
                <select name="daRuoloId" defaultValue="" className="input">
                  <option value="">— nessuna azione —</option>
                  {ruoli.map((r) => (
                    <option key={r.id} value={r.id}>
                      Copia di {r.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Invia icona="aggiungi">Crea e apri</Invia>
            </FormAzione>
          </BottoneModale>
        }
      />

      <nav className="mb-5 flex gap-2" aria-label="Viste">
        {viste.map((v) => (
          <Link
            key={v.chiave}
            href={v.chiave === 'ruoli' ? '/admin/ruoli' : `/admin/ruoli?vista=${v.chiave}`}
            className={attuale === v.chiave ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
            aria-current={attuale === v.chiave ? 'page' : undefined}
          >
            {v.testo}
          </Link>
        ))}
      </nav>

      {attuale === 'ruoli' && <ElencoRuoli ruoli={ruoli} />}
      {attuale === 'matrice' && <Matrice ruoli={ruoli} />}
      {attuale === 'registro' && <Registro />}
    </>
  );
}

type RuoloRiga = {
  id: string;
  chiave: string | null;
  nome: string;
  tono: string;
  descrizione: string | null;
  permessi: string[];
  _count: { persone: number };
};

const totale = AZIONI.filter((a) => !a.attributo).length;

function ElencoRuoli({ ruoli }: { ruoli: RuoloRiga[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {ruoli.map((r) => {
        const accese = permessiDaRuoli([r]).length;
        return (
          <Link
            key={r.id}
            href={`/admin/ruoli/${r.id}`}
            className="card block transition-colors hover:border-nvgdim"
          >
            <div className="flex items-start justify-between gap-3">
              <BadgeRuolo ruolo={r} />
              <span className="num text-xs text-muted">
                {r._count.persone} {r._count.persone === 1 ? 'persona' : 'persone'}
              </span>
            </div>
            {r.descrizione && <p className="mt-2 text-sm">{r.descrizione}</p>}
            <p className="mt-2 text-xs text-muted">
              {r.chiave === 'ADMIN' ? (
                'Tutte le azioni, sempre. Non si modifica.'
              ) : (
                <>
                  <span className="num">{accese}</span> azioni su{' '}
                  <span className="num">{totale}</span>
                  {r.chiave ? ' · ruolo di fabbrica' : ''}
                </>
              )}
            </p>
          </Link>
        );
      })}
    </div>
  );
}

/** Le azioni contro i ruoli: «chi può cosa», a colpo d'occhio. */
function Matrice({ ruoli }: { ruoli: RuoloRiga[] }) {
  const permessi = new Map(ruoli.map((r) => [r.id, new Set(permessiDaRuoli([r]))]));
  return (
    <div className="overflow-x-auto">
      <table className="tabella text-xs">
        <thead>
          <tr>
            <th className="min-w-[14rem]">Azione</th>
            {ruoli.map((r) => (
              <th key={r.id} className="whitespace-nowrap text-center">
                <Link href={`/admin/ruoli/${r.id}`} className="hover:text-nvg">
                  {r.nome}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CATALOGO.map((area) => (
            <Righe key={area.chiave} area={area} ruoli={ruoli} permessi={permessi} />
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-muted">● su tutto · ◐ solo le sue · vuoto: no</p>
    </div>
  );
}

function Righe({
  area,
  ruoli,
  permessi,
}: {
  area: (typeof CATALOGO)[number];
  ruoli: RuoloRiga[];
  permessi: Map<string, Set<string>>;
}) {
  return (
    <>
      <tr>
        <td colSpan={ruoli.length + 1} className="bg-surface2 font-semibold">
          {area.titolo}
        </td>
      </tr>
      {area.pagine.flatMap((p) =>
        p.azioni.map((a) => (
          <tr key={a.chiave}>
            <td>{a.titolo}</td>
            {ruoli.map((r) => {
              const s = permessi.get(r.id)!;
              const segno = s.has(a.chiave) ? '●' : s.has(a.chiave + PROPRIE) ? '◐' : '';
              return (
                <td key={r.id} className="text-center text-nvg">
                  {segno}
                </td>
              );
            })}
          </tr>
        )),
      )}
    </>
  );
}

async function Registro() {
  const modifiche = await prisma.modificaRuolo.findMany({
    orderBy: { quando: 'desc' },
    take: 100,
    include: { chi: { select: { id: true, nome: true, cognome: true, callsign: true } } },
  });
  if (modifiche.length === 0) {
    return <p className="text-sm text-muted">Nessuna modifica ai ruoli, finora.</p>;
  }
  return (
    <ul className="space-y-2">
      {modifiche.map((m) => (
        <li key={m.id} className="card py-3 text-sm">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <strong>{m.nomeRuolo}</strong>
            <span className="num text-xs text-muted">{fmtDateTime(m.quando)}</span>
            {m.chi && (
              <span className="text-xs text-muted">
                · <Persona persona={m.chi} size="xs" />
              </span>
            )}
          </p>
          <p className="mt-1 break-words text-xs text-muted">{m.cosa}</p>
        </li>
      ))}
    </ul>
  );
}
