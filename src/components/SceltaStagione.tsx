'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { TendinaCerca } from './TendinaCerca';

/**
 * La stagione da guardare: di serie quella in corso, e si può scegliere una
 * delle altre. Cambia l'indirizzo (?stagione=…), così si può tornare indietro
 * e condividere il link.
 */
export function SceltaStagione({
  stagioni,
  attuale,
  corrente,
}: {
  stagioni: { id: string; nome: string }[];
  attuale: string;
  /** La stagione in corso: sceglierla toglie il parametro. */
  corrente: string;
}) {
  const router = useRouter();
  const percorso = usePathname();
  const parametri = useSearchParams();
  return (
    <TendinaCerca
      value={attuale}
      onChange={(v) => {
        const p = new URLSearchParams(parametri.toString());
        if (!v || v === corrente) p.delete('stagione');
        else p.set('stagione', v);
        router.push(`${percorso}${p.size ? `?${p}` : ''}`);
      }}
      opzioni={stagioni.map((s) => ({
        valore: s.id,
        etichetta: s.id === corrente ? `${s.nome} (in corso)` : s.nome,
      }))}
      className="input h-9 w-auto py-0 text-sm"
    />
  );
}
