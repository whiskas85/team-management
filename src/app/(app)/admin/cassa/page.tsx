import { elencoOperatori } from '@/lib/query';
import { BottoneVersamentoCredito, CreditiCassa } from '@/components/CreditiCassa';
import { daMostrare, vistaArchivio } from '@/lib/archivio';
import { SceltaArchivio } from '@/components/SceltaArchivio';
import { puo } from '@/lib/permessi';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { fmtEuro } from '@/lib/format';
import { Intestazione, Statistica } from '@/components/ui';
import { GiacenzaPolizze } from '@/components/GiacenzaPolizze';
import { ORIGINI, PulsantiMovimento, RegistroCassa, type Origine } from '@/components/RegistroCassa';
import { leggiRegistro, merciDelMagazzino, operatoriPerUscite } from '@/lib/registro-cassa';
import { CASSA_CLUB } from '@/lib/casse';
import { EsitoOnline } from '@/components/EsitoOnline';
import { MetodiCassa } from '@/components/MetodiCassa';
import { prisma } from '@/lib/db';

/**
 * La cassa del club: la cassa di partenza, che tengono admin e segreteria. È
 * una cassa come le altre (lib/registro-cassa) — registro unico, saldo,
 * entrate e uscite a mano — con in più quello che è solo del club: il
 * magazzino, le polizze prova prepagate.
 */
export default async function CassaPage({
  searchParams,
}: {
  searchParams: Promise<{ origine?: string; archivio?: string; online?: string }>;
}) {
  const me = await requirePermesso('pagamenti.gestisci');
  const sp = await searchParams;
  // il saldo conta tutto; il registro sotto lascia le stagioni chiuse all'archivio
  const arch = await vistaArchivio(sp.archivio);
  const origine = (Object.keys(ORIGINI).includes(sp.origine ?? '') ? sp.origine : 'tutte') as Origine;

  const [{ conti, daMano, daAttivita, metodi }, merci, operatori, persone, tuttiMetodi] = await Promise.all([
    leggiRegistro(null),
    merciDelMagazzino(),
    operatoriPerUscite(),
    elencoOperatori(false),
    // anche gli spenti: qui si configurano, nell'ordine scelto trascinando
    prisma.metodoPagamento.findMany({
      where: { cassaId: null },
      orderBy: [{ ordine: 'asc' }, { nome: 'asc' }],
    }),
  ]);
  const voci = [
    ...(origine === 'attivita' ? [] : daMano),
    ...(origine === 'mano' ? [] : daAttivita),
  ]
    .filter((v) => daMostrare(v.data, arch))
    .sort((a, b) => b.data.getTime() - a.data.getTime());

  return (
    <>
      <Intestazione
        titolo={CASSA_CLUB}
        sottotitolo="Registro unico: le quote incassate dalle attività e i movimenti scritti a mano"
        azioni={
          <div className="flex flex-wrap items-center gap-2">
            <PulsantiMovimento cassaId={null} metodi={metodi} merci={merci} operatori={operatori} />
            {/* soldi di qualcuno messi in cassa a suo nome, anche una spesa pagata di tasca sua */}
            <BottoneVersamentoCredito
              cassaId={null}
              persone={persone}
              metodi={metodi}
              etichetta="Registra credito"
              className="btn-ghost"
            />
          </div>
        }
      />

      <EsitoOnline esito={sp.online} />

      {/* come in tutte le casse: i metodi in cima, chiusi, poi l'archivio */}
      <MetodiCassa
        cassa={{ id: null, nome: CASSA_CLUB }}
        metodi={tuttiMetodi}
        richiudibile
        modificabile={puo(me, 'metodi.club')}
      />
      <SceltaArchivio vista={arch} percorso="/admin/cassa" parametri={{ origine: sp.origine }} />

      {/* ------------------------------------------------ saldo */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Statistica
          etichetta="Saldo di cassa"
          valore={fmtEuro(conti.saldo)}
          dettaglio={
            conti.creditoResiduo > 0.001
              ? `di cui ${fmtEuro(conti.creditoResiduo)} di crediti delle persone`
              : 'incassi + entrate − uscite − rimborsi − tariffe'
          }
          tono={conti.saldo >= 0 ? 'ok' : 'danger'}
        />
        <Statistica
          etichetta="Quote incassate"
          valore={fmtEuro(conti.incassiQuote)}
          dettaglio={
            `${fmtEuro(conti.quoteDaIncassare)} ancora da incassare` +
            (conti.trattenute > 0.001 ? ` · ${fmtEuro(conti.trattenute)} di tariffe trattenute` : '')
          }
          tono="ok"
        />
        <Statistica
          etichetta="Entrate a mano"
          valore={fmtEuro(conti.entrateManuali)}
          dettaglio={`${conti.entrateN} ${conti.entrateN === 1 ? 'voce' : 'voci'} a mano`}
        />
        <Statistica
          etichetta="Uscite"
          valore={fmtEuro(conti.usciteManuali)}
          dettaglio={`${conti.usciteN} ${conti.usciteN === 1 ? 'voce' : 'voci'} a mano`}
          tono={conti.usciteManuali > 0 ? 'warn' : 'neutro'}
        />
        <GiacenzaPolizze />
      </div>

      {(conti.rimborsiDaErogare > 0 || conti.rimborsiErogati > 0) && (
        <div className="mb-6 flex flex-col gap-2 rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn sm:flex-row sm:items-center sm:justify-between">
          <span>
            Rimborsi: <span className="num">{fmtEuro(conti.rimborsiErogati)}</span> già restituiti
            {conti.rimborsiDaErogare > 0 && (
              <>
                , <span className="num">{fmtEuro(conti.rimborsiDaErogare)}</span> da erogare
              </>
            )}
            .
          </span>
          <Link
            href="/admin/pagamenti?filtro=rimborsi"
            className="shrink-0 font-medium underline underline-offset-4"
          >
            Vedi i rimborsi →
          </Link>
        </div>
      )}

      {/* chi ha credito, e quanto: come nelle altre casse, qui dove si tengono i
          soldi, e non solo fra i pagamenti */}
      <CreditiCassa cassaId={null} persone={persone} metodi={metodi} />

      {/* ------------------------------------------------ registro */}
      <RegistroCassa
        voci={voci}
        vuoto={
          arch.periodo
            ? `Nessun movimento nella stagione ${arch.periodo.nome}.`
            : arch.chiusi.length
              ? 'Nessun movimento dopo le stagioni chiuse: quelli di prima sono nell’archivio, qui sopra.'
              : undefined
        }
        origine={origine}
        indirizzo={(o) => {
          const q = new URLSearchParams({
            ...(o === 'tutte' ? {} : { origine: o }),
            ...(arch.periodo ? { archivio: arch.periodo.id } : {}),
          }).toString();
          return q ? `/admin/cassa?${q}` : '/admin/cassa';
        }}
        // correggere ed eliminare un movimento del club resta dell'admin
        modificabile={puo(me, 'cassa.club')}
        incassiCorreggibili={puo(me, 'pagamenti.correggi')}
        metodi={metodi}
        merci={merci}
        operatori={operatori}
      />
    </>
  );
}
