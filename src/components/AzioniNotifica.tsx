import Link from 'next/link';
import { rispondiNotifica } from '@/actions/notifiche';
import type { AzioneNotifica } from '@/lib/notifiche-azioni';
import { AzioneBottone } from './AzioneBottone';

const SCRITTA =
  'rounded px-2 py-1.5 text-sm font-medium text-nvg hover:bg-nvg/10 disabled:opacity-50';

/** Le scritte sotto a una notifica, come quelle di Android. */
export function AzioniNotifica({ id, azioni }: { id: string; azioni: AzioneNotifica[] }) {
  return azioni.map((a) =>
    'href' in a ? (
      <Link key={a.href} href={a.href} className={SCRITTA}>
        {a.testo}
      </Link>
    ) : (
      <AzioneBottone
        key={a.chiave}
        azione={rispondiNotifica}
        valori={{ id, azione: a.chiave }}
        conferma={a.conferma}
        className={SCRITTA}
      >
        {a.testo}
      </AzioneBottone>
    ),
  );
}
