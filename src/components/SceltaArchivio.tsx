import Link from 'next/link';
import type { Vista } from '@/lib/archivio';
import { Icona } from './Icona';

/**
 * Le stagioni chiuse di una pagina: «Adesso» e, una per una, quelle in
 * archivio. Non c'è finché nessuna stagione è chiusa.
 */
export function SceltaArchivio({
  vista,
  percorso,
  parametri = {},
}: {
  vista: Vista;
  percorso: string;
  /** Gli altri parametri della pagina, che restano scegliendo. */
  parametri?: Record<string, string | undefined>;
}) {
  if (!vista.chiusi.length) return null;
  const link = (archivio?: string) => {
    const q = new URLSearchParams();
    for (const [k, val] of Object.entries(parametri)) if (val && k !== 'archivio') q.set(k, val);
    if (archivio) q.set('archivio', archivio);
    const s = q.toString();
    return s ? `${percorso}?${s}` : percorso;
  };
  const voce = (attiva: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition-colors ${
      attiva ? 'border-nvg bg-nvg/15 text-nvg' : 'border-line text-muted hover:border-nvgdim'
    }`;
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted">
          <Icona nome="bozza" size={12} /> Archivio
        </span>
        <Link href={link()} className={voce(!vista.periodo)}>
          Adesso
        </Link>
        {vista.chiusi.map((p) => (
          <Link key={p.id} href={link(p.id)} className={voce(vista.periodo?.id === p.id)}>
            {p.nome}
          </Link>
        ))}
      </div>
      {vista.periodo && (
        <p className="mt-2 text-[11px] text-warn">
          Stai guardando la stagione {vista.periodo.nome}, chiusa e archiviata: qui c&apos;è solo
          quello che è successo allora.
        </p>
      )}
    </div>
  );
}
