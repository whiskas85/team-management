import { segnaPagato } from '@/actions/pagamenti';
import { fmtDate, inputDate } from '@/lib/format';
import { conTariffa } from '@/lib/trattenuta';
import { CampiIncasso } from './CampiIncasso';
import { LinkAllegatoPagamento } from './LinkAllegatoPagamento';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Campo } from './ui';

/**
 * «Incassa» (o «Eroga», su un rimborso): importo, data e metodo, già compilati
 * con quello che ha dichiarato chi ha pagato. Lo stesso per la cassa del club
 * e per le altre.
 */
export function FormIncasso({
  pagamento,
  metodi,
  credito,
}: {
  pagamento: {
    id: string;
    tipo: string;
    importo: unknown;
    pagato: unknown;
    commissione: unknown;
    descrizione: string;
    dichiaratoIl: Date | null;
    allegatoPath?: string | null;
    allegatoTitolo?: string | null;
    metodoId: string | null;
  };
  metodi: { id: string; nome: string; trattenutaPerc?: unknown; trattenutaFissa?: unknown }[];
  /** Il credito della persona in questa cassa: all'incasso si propone per primo. */
  credito: number;
}) {
  const rimborso = pagamento.tipo === 'RIMBORSO';
  const dovuto = Number(pagamento.importo);
  return (
    <BottoneModale
      etichetta={rimborso ? 'Eroga' : 'Incassa'}
      icona="incassa"
      titolo={`${rimborso ? 'Eroga il rimborso' : 'Registra l’incasso'} · ${pagamento.descrizione}`}
      className="btn-ghost btn-sm"
    >
      <FormAzione azione={segnaPagato}>
        <input type="hidden" name="id" value={pagamento.id} />

        {pagamento.dichiaratoIl && (
          <p className="rounded-md border border-info/40 bg-info/10 px-3 py-2 text-xs text-info">
            Ha segnalato il pagamento il {fmtDate(pagamento.dichiaratoIl)}. Controlla che sia
            arrivato e conferma. <LinkAllegatoPagamento pagamento={pagamento} />
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <CampiIncasso
            metodi={metodi.map(conTariffa)}
            importo={{
              nome: 'pagato',
              etichetta: rimborso ? 'Erogato (€)' : 'Incassato (€)',
              valore: dovuto,
              max: dovuto,
            }}
            data={{ nome: 'pagatoIl', valore: inputDate(pagamento.dichiaratoIl ?? new Date()) }}
            // col credito già scelto, se ne ha e non ha segnalato un
            // pagamento fatto in un altro modo
            metodoIniziale={
              credito > 0 && !rimborso && !pagamento.dichiaratoIl
                ? 'CREDITO'
                : (pagamento.metodoId ?? '')
            }
            credito={rimborso ? 0 : credito}
            giaIncassato={Number(pagamento.pagato)}
            trattenutaIniziale={Number(pagamento.commissione)}
            conTick={!rimborso}
          />
        </div>

        <Campo label="Note" span>
          <input name="note" className="input" placeholder="Riferimento, numero ricevuta…" />
        </Campo>

        <p className="text-xs text-muted">
          Un importo inferiore al dovuto resta come acconto. Registrato per sbaglio? «Annulla
          incasso» lo riporta indietro.
        </p>
        <PiedeFinestra>
          <Invia icona="incassa">
            {rimborso ? 'Registra l’erogazione' : 'Registra l’incasso'}
          </Invia>
        </PiedeFinestra>
      </FormAzione>
    </BottoneModale>
  );
}
