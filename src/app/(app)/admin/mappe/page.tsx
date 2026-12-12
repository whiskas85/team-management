import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime } from '@/lib/format';
import { Badge, Campo, Intestazione } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { AzioneBottone } from '@/components/AzioneBottone';
import { salvaChiaveMappe, togliChiaveMappe } from '@/actions/chiave-mappe';

export const dynamic = 'force-dynamic';

/**
 * Mappe: la chiave di Google per cercare i posti come su Google Maps.
 *
 * Facoltativa. Senza, «Cerca» usa OpenStreetMap, gratis ma a volte senza il
 * posto o con il punto un po' spostato. Con la chiave i risultati e le
 * coordinate sono quelli di Google; il limite del mese tiene le ricerche
 * sotto le 5000 gratuite, e finito quello si torna a OpenStreetMap da soli.
 */
export default async function MappePage() {
  await requirePermesso('sistema.mappe');
  const c = await prisma.chiaveMappe.findUnique({ where: { id: 'google' } });
  const mese = new Date().toISOString().slice(0, 7);
  const usate = c && c.mese === mese ? c.ricercheMese : 0;
  const finite = !!c && usate >= c.limiteMese;

  return (
    <>
      <Intestazione
        titolo="Mappe"
        sottotitolo="Come «Cerca» trova i posti: con Google, se c'è la chiave, se no con OpenStreetMap"
      />

      {c && (
        <div className="card mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <p className="titolo-sezione">Google collegato</p>
            {c.erroreProva ? (
              <Badge tono="danger">Ultima ricerca andata male</Badge>
            ) : finite ? (
              <Badge tono="warn">Limite del mese raggiunto</Badge>
            ) : (
              <Badge tono="ok">Funziona</Badge>
            )}
          </div>
          <p className="mt-2 text-sm">
            <span className="num text-ink">{usate}</span> {usate === 1 ? 'ricerca' : 'ricerche'}{' '}
            questo mese su <span className="num">{c.limiteMese}</span>
            {finite && ': fino al mese prossimo si cerca su OpenStreetMap.'}
          </p>
          {c.provatoIl && (
            <p className="text-xs text-muted">
              Ultima ricerca con Google: {fmtDateTime(c.provatoIl)}
              {c.erroreProva ? ` — ${c.erroreProva}` : ', andata bene.'}
            </p>
          )}
          <div className="mt-4">
            <AzioneBottone
              azione={togliChiaveMappe}
              valori={{}}
              conferma="Togliere la chiave di Google? Si cercherà solo su OpenStreetMap."
              icona="elimina"
              className="btn-ghost btn-sm"
            >
              Togli la chiave
            </AzioneBottone>
          </div>
        </div>
      )}

      <div className="card">
        <p className="titolo-sezione mb-1">{c ? 'Cambia chiave o limite' : 'Collega Google'}</p>
        <div className="mb-4 space-y-2 text-xs text-muted">
          <p>
            Google regala 5000 ricerche al mese; oltre si paga. Il limite qui sotto si ferma prima:
            arrivati lì, fino al mese dopo si cerca su OpenStreetMap, e Google non costa niente.
          </p>
          <p>
            Per avere la chiave, su console.cloud.google.com: crea un progetto (serve un account con
            la fatturazione attiva, anche se non si paga), attiva <strong>Places API (New)</strong>,
            poi in «Credenziali» crea una chiave API e limitala a quella sola API.
          </p>
        </div>
        <FormAzione azione={salvaChiaveMappe} restaAperto>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo label={c ? 'Chiave (vuota: resta quella salvata)' : 'Chiave di Google *'}>
              <input
                name="chiave"
                type="password"
                required={!c}
                className="input"
                autoComplete="off"
                placeholder="AIza…"
              />
            </Campo>
            <Campo label="Ricerche al mese, al massimo">
              <input
                name="limiteMese"
                type="number"
                min={0}
                max={5000}
                defaultValue={c?.limiteMese ?? 4500}
                className="input"
              />
            </Campo>
          </div>
          <p className="text-xs text-muted">
            Salvando, la chiave si prova con una ricerca vera. Si salva cifrata e non si rimostra;
            la usa solo il server.
          </p>
          <Invia icona="salva">{c ? 'Salva' : 'Salva e prova la chiave'}</Invia>
        </FormAzione>
      </div>
    </>
  );
}
