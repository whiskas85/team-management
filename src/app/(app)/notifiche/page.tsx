import type { Notifica } from '@prisma/client';
import { RigaNotifica } from '@/components/RigaNotifica';
import { ScegliVista } from '@/components/ScegliVista';
import { Intestazione, Vuoto } from '@/components/ui';
import { fmtTime } from '@/lib/format';
import { vociMenu } from '@/lib/menu';
import { aspetto, notifichePassate, notifichePresenti } from '@/lib/notifiche';

export const dynamic = 'force-dynamic';

const giornoCorto = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
const conAnno = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const mese = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });

/** «oggi, 9:12», «ieri, 18:40», «28 dic, 9:00». */
function quando(d: Date) {
  const giorno = new Date(d).setHours(0, 0, 0, 0);
  const oggi = new Date().setHours(0, 0, 0, 0);
  const passati = Math.round((oggi - giorno) / 86_400_000);
  if (passati === 0) return `oggi, ${fmtTime(d)}`;
  if (passati === 1) return `ieri, ${fmtTime(d)}`;
  const stessoAnno = d.getFullYear() === new Date().getFullYear() || passati < 180;
  return stessoAnno ? `${giornoCorto.format(d)}, ${fmtTime(d)}` : conAnno.format(d);
}

/**
 * Le notifiche: cosa è arrivato, quando, e com'è finita.
 *
 * Le presenti sono di due tipi, e si chiudono in due modi: quelle da fare
 * quando sono fatte davvero, quelle da leggere aprendole. Chiuse, passano
 * nello storico.
 */
export default async function NotifichePage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string }>;
}) {
  const passate = (await searchParams).vista === 'passate';
  const [voci, presenti] = await Promise.all([vociMenu(), notifichePresenti()]);

  const riga = (n: Notifica) => {
    const a = aspetto(n.cosa, voci);
    return (
      <RigaNotifica
        key={n.id}
        id={n.id}
        url={n.url}
        icona={a.icona}
        titolo={n.titolo}
        testo={n.chiusaIl ? `${n.esito ?? 'Chiusa'} · ${quando(n.chiusaIl)}` : n.testo}
        quando={quando(n.arrivataIl)}
        azione={!n.chiusaIl && n.daFare ? a.azione : undefined}
        passata={!!n.chiusaIl}
      />
    );
  };
  const gruppo = (titolo: string, sotto: string, righe: Notifica[]) =>
    righe.length > 0 && (
      <section key={titolo} className="card">
        <p className="titolo-sezione">{titolo}</p>
        {sotto && <p className="mt-0.5 text-xs text-muted">{sotto}</p>}
        <ul className="mt-2 divide-y divide-line border-t border-line">{righe.map(riga)}</ul>
      </section>
    );

  const storico = passate ? await notifichePassate() : [];
  const mesi = new Map<string, Notifica[]>();
  for (const n of storico) {
    const m = mese.format(n.chiusaIl!);
    mesi.set(m, [...(mesi.get(m) ?? []), n]);
  }

  return (
    <>
      <Intestazione
        titolo="Notifiche"
        sottotitolo="Quello che ti è arrivato, e quando"
        azioni={
          <ScegliVista
            attuale={passate ? 'passate' : 'presenti'}
            viste={[
              {
                chiave: 'presenti',
                href: '/notifiche',
                testo: presenti.length ? `Presenti · ${presenti.length}` : 'Presenti',
              },
              { chiave: 'passate', href: '/notifiche?vista=passate', testo: 'Passate' },
            ]}
          />
        }
      />
      <div className="space-y-4">
        {passate ? (
          storico.length ? (
            [...mesi].map(([m, righe]) => gruppo(m, '', righe))
          ) : (
            <Vuoto testo="Ancora niente: qui finiscono le notifiche fatte o lette." />
          )
        ) : presenti.length ? (
          <>
            {gruppo(
              'Da fare',
              'Restano qui finché non le fai',
              presenti.filter((n) => n.daFare),
            )}
            {gruppo(
              'Da leggere',
              'Passano nello storico quando le apri',
              presenti.filter((n) => !n.daFare),
            )}
          </>
        ) : (
          <Vuoto testo="Sei in pari: non c’è niente che ti aspetta." />
        )}
      </div>
    </>
  );
}
