import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime, fmtTime } from '@/lib/format';
import { Badge, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { CONTATTO_SVILUPPATORE, INDIRIZZO_DEMO } from '@/components/BannerPortale';

export const dynamic = 'force-dynamic';

/**
 * Chi ha provato il portale demo.
 *
 * Le visite le racconta la demo (lib/demo-visite, api/demo/visita): qui una
 * riga per visitatore e giorno, con cosa ha fatto. Un visitatore è «lo stesso
 * browser nella stessa giornata»: domani, per la demo, sarà un altro. Non c'è
 * modo di sapere chi è, ed è voluto.
 */
export default async function DemoPage() {
  const me = await requirePermesso('sistema.demo');

  const configurata = Boolean(process.env.DEMO_CHIAVE);
  // la notifica va solo a chi vende il gestionale: se il suo account non c'è
  // (email diversa), qui si dice, invece di restare senza notifiche in silenzio
  const destinatario = await prisma.user.findFirst({
    where: {
      email: { equals: CONTATTO_SVILUPPATORE, mode: 'insensitive' },
      stato: { not: 'DISABILITATO' },
    },
    select: { id: true },
  });
  const da = new Date(Date.now() - 90 * 86400_000);
  const visite = await prisma.visitaDemo.findMany({
    where: { quando: { gte: da } },
    orderBy: { quando: 'asc' },
  });

  type Persona = {
    visitatore: string;
    prima: Date;
    ultima: Date;
    figure: string[];
    entrato: boolean;
    dispositivo: string | null;
    provenienza: string | null;
  };
  const perVisitatore = new Map<string, Persona>();
  for (const v of visite) {
    const p = perVisitatore.get(v.visitatore) ?? {
      visitatore: v.visitatore,
      prima: v.quando,
      ultima: v.quando,
      figure: [],
      entrato: false,
      dispositivo: v.dispositivo,
      provenienza: v.provenienza,
    };
    p.ultima = v.quando;
    if (v.cosa === 'ENTRATO') {
      p.entrato = true;
      if (v.figura && !p.figure.includes(v.figura)) p.figure.push(v.figura);
    }
    p.provenienza ??= v.provenienza;
    perVisitatore.set(v.visitatore, p);
  }
  const persone = [...perVisitatore.values()].sort(
    (a, b) => b.ultima.getTime() - a.ultima.getTime(),
  );

  const settimana = Date.now() - 7 * 86400_000;
  const ultimi7 = persone.filter((p) => p.ultima.getTime() > settimana);
  const entrati = persone.filter((p) => p.entrato).length;
  const figure = new Map<string, number>();
  for (const p of persone) for (const f of p.figure) figure.set(f, (figure.get(f) ?? 0) + 1);
  const preferita = [...figure.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      <Intestazione
        titolo="Visite alla demo"
        sottotitolo="Chi ha aperto il portale demo e con quale personaggio è entrato"
        azioni={
          <a href={INDIRIZZO_DEMO} target="_blank" rel="noreferrer" className="btn-ghost">
            Apri la demo
          </a>
        }
      />

      {configurata && !destinatario && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          Le notifiche delle visite vanno solo all’account con l’email {CONTATTO_SVILUPPATORE}, e
          qui non ce n’è nessuno: le visite si registrano, ma la notifica non arriva a nessuno.
        </p>
      )}
      {configurata && destinatario && (
        <p className="mb-4 text-xs text-muted">
          La notifica di una visita arriva solo a{' '}
          {destinatario.id === me.id ? 'te' : 'chi vende il gestionale'} ({CONTATTO_SVILUPPATORE}),
          non agli altri admin.
        </p>
      )}
      {!configurata && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          La demo non è ancora collegata: la chiave la crea il prossimo rilascio, poi il rilascio
          della demo la copia di là.
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica etichetta="Ultimi 7 giorni" valore={ultimi7.length} dettaglio="visitatori" />
        <Statistica etichetta="Ultimi 90 giorni" valore={persone.length} dettaglio="visitatori" />
        <Statistica
          etichetta="Sono entrati"
          valore={entrati}
          dettaglio={
            persone.length
              ? `${Math.round((entrati / persone.length) * 100)}% di chi l’ha aperta`
              : undefined
          }
          tono={entrati > 0 ? 'ok' : 'neutro'}
        />
        <Statistica
          etichetta="Il personaggio più scelto"
          valore={preferita ? preferita[0] : '—'}
          dettaglio={
            preferita ? (preferita[1] === 1 ? '1 volta' : `${preferita[1]} volte`) : undefined
          }
        />
      </div>

      {persone.length === 0 ? (
        <Vuoto testo="Nessuna visita negli ultimi 90 giorni. Quando qualcuno apre la demo, arriva qui da solo, con una notifica." />
      ) : (
        <div className="card">
          <p className="titolo-sezione">Visitatori</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {persone.length === 1 ? '1 visitatore' : `${persone.length} visitatori`} negli ultimi 90
            giorni · lo stesso browser nella stessa giornata conta una volta
          </p>
          <ul className="mt-3 divide-y divide-line">
            {persone.map((p) => (
              <li key={p.visitatore} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    {fmtDateTime(p.prima)}
                    {p.ultima.getTime() - p.prima.getTime() > 60_000 && (
                      <span className="text-muted"> → {fmtTime(p.ultima)}</span>
                    )}
                  </p>
                  <p className="text-[11px] text-muted">
                    {[p.dispositivo, p.provenienza && `arrivato da ${p.provenienza}`]
                      .filter(Boolean)
                      .join(' · ') || 'dispositivo sconosciuto'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {p.entrato ? (
                    p.figure.map((f) => (
                      <Badge key={f} tono="ok">
                        {f}
                      </Badge>
                    ))
                  ) : (
                    <Badge tono="neutro">ha solo aperto il link</Badge>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
