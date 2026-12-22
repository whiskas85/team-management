import { fmtDate, fmtEuro } from '@/lib/format';
import { contaQuote, statoQuota, type QuotaPratica, type StatoQuotaPratica } from '@/lib/rinnovi';
import { Badge } from './ui';

/** Come si presenta ogni stato: il segno, il colore, le parole. */
const STATI: Record<
  StatoQuotaPratica,
  { segno: string; colore: string; tono: 'ok' | 'warn' | 'neutro'; nome: string }
> = {
  pagata: { segno: '✓', colore: 'text-nvg', tono: 'ok', nome: 'Pagata' },
  fuori: { segno: '✓', colore: 'text-nvg', tono: 'ok', nome: 'Fuori dal gestionale' },
  verifica: { segno: '◷', colore: 'text-warn', tono: 'warn', nome: 'Da confermare' },
  parziale: { segno: '◷', colore: 'text-warn', tono: 'warn', nome: 'Pagata in parte' },
  aperta: { segno: '○', colore: 'text-muted', tono: 'neutro', nome: 'Da pagare' },
  annullata: { segno: '–', colore: 'text-muted', tono: 'neutro', nome: 'Annullata' },
};

/** «Quota associativa · 2026/2027» → «Quota associativa»: l'anno si sa già. */
export const nomeQuota = (descrizione: string, anno: string) =>
  descrizione.endsWith(` · ${anno}`) ? descrizione.slice(0, -` · ${anno}`.length) : descrizione;

/** «1 pagata su 3 · 25,00 € su 75,00 €» */
export function ContoQuote({ quote }: { quote: QuotaPratica[] }) {
  const c = contaQuote(quote);
  return (
    <span className="num">
      {c.pagate} {c.pagate === 1 ? 'pagata' : 'pagate'} su {c.totale} · {fmtEuro(c.incassato)} su{' '}
      {fmtEuro(c.importo)}
    </span>
  );
}

/** Le quote di una pratica, una per una: quale, quanto, e se è pagata. */
export function ElencoQuote({ quote, anno }: { quote: QuotaPratica[]; anno: string }) {
  const vive = quote.filter((q) => q.status !== 'ANNULLATO');
  if (vive.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-[11px]">
      {vive.map((q) => {
        const stato = statoQuota(q);
        const s = STATI[stato];
        return (
          <li key={q.id} className={s.colore}>
            <span aria-hidden>{s.segno}</span> {nomeQuota(q.descrizione, anno)}{' '}
            <span className="num">{fmtEuro(Number(q.importo))}</span>
            <span className="text-muted">
              {' · '}
              {stato === 'pagata' && q.pagatoIl
                ? `pagata il ${fmtDate(q.pagatoIl)}`
                : stato === 'verifica' && q.dichiaratoIl
                  ? `segnalata il ${fmtDate(q.dichiaratoIl)}, da confermare`
                  : stato === 'parziale'
                    ? `pagati ${fmtEuro(Number(q.pagato))}`
                    : s.nome.toLowerCase()}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function BadgeQuota({ quota }: { quota: QuotaPratica }) {
  const s = STATI[statoQuota(quota)];
  return <Badge tono={s.tono}>{s.nome}</Badge>;
}

/**
 * Le quote di tutte le pratiche, voce per voce: quanti hanno pagato la quota
 * associativa, quanti il tesseramento. Contano le pratiche accettate: prima le
 * quote non esistono ancora.
 */
export function RiepilogoQuote({
  pratiche,
}: {
  pratiche: { quote: QuotaPratica[]; anno: string }[];
}) {
  const voci = new Map<string, QuotaPratica[]>();
  for (const p of pratiche)
    for (const q of p.quote) {
      if (q.status === 'ANNULLATO') continue;
      const nome = nomeQuota(q.descrizione, p.anno);
      voci.set(nome, [...(voci.get(nome) ?? []), q]);
    }
  if (voci.size === 0) return null;
  return (
    <div className="card mb-4">
      <p className="titolo-sezione">Quote</p>
      <p className="mt-0.5 text-[11px] text-muted">
        <ContoQuote quote={[...voci.values()].flat()} />, fra chi ha accettato l’iscrizione.
      </p>
      <ul className="mt-2 divide-y divide-line">
        {[...voci].map(([nome, quote]) => {
          const c = contaQuote(quote);
          return (
            <li key={nome} className="flex items-start justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="block">{nome}</span>
                <span className="num block text-[11px] text-muted">
                  {fmtEuro(c.incassato)} su {fmtEuro(c.importo)}
                  {c.fuori > 0 && ` · ${c.fuori} fuori dal gestionale`}
                  {c.verifica > 0 && (
                    <span className="text-warn"> · {c.verifica} da confermare</span>
                  )}
                </span>
              </span>
              <span
                className={`num shrink-0 ${c.pagate === c.totale ? 'text-nvg' : 'text-ink'}`}
                title={`${c.pagate} pagate su ${c.totale}`}
              >
                {c.pagate}/{c.totale}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
