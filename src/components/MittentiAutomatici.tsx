import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { TendinaCerca } from './TendinaCerca';
import { salvaMittenti } from '@/actions/caselle';
import type { TIPI_AUTOMATICI } from '@/lib/posta-domini';

/** Da quale account parte ogni tipo di email automatica. */
export function MittentiAutomatici({
  tipi,
  scelte,
  account,
}: {
  tipi: (typeof TIPI_AUTOMATICI)[number][];
  /** Tipo → account scelto adesso, anche se chi guarda non lo usa. */
  scelte: Record<string, { id: string; email: string } | undefined>;
  account: { id: string; email: string }[];
}) {
  return (
    <div className="card">
      <p className="titolo-sezione">Email automatiche</p>
      <p className="mb-4 mt-1 text-xs text-muted">
        Quelle che il gestionale manda da solo: da quale account partono.
      </p>
      <FormAzione azione={salvaMittenti} restaAperto>
        <div className="divide-y divide-line border-y border-line">
          {tipi.map((t) => {
            const ora = scelte[t.tipo];
            const voci =
              ora && !account.some((a) => a.id === ora.id) ? [ora, ...account] : account;
            const base = scelte.predefinita?.email;
            return (
              <div
                key={t.tipo}
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] sm:items-center sm:gap-4"
              >
                <div>
                  <p className="text-sm font-medium">{t.nome}</p>
                  <p className="text-xs text-muted">{t.spiega}</p>
                </div>
                <TendinaCerca
                  // dopo il salvataggio riparte da quello che c'è nel database
                  key={ora?.id ?? ''}
                  name={t.tipo}
                  defaultValue={ora?.id ?? ''}
                  vuota={
                    t.tipo === 'predefinita'
                      ? 'Nessuna: non partono'
                      : `Predefinita${base ? ` (${base})` : ''}`
                  }
                  opzioni={voci.map((a) => ({ valore: a.id, etichetta: a.email }))}
                  aria-label={`Account per: ${t.nome}`}
                />
              </div>
            );
          })}
        </div>
        <div className="flex justify-end">
          <Invia icona="salva">Salva i mittenti</Invia>
        </div>
      </FormAzione>
    </div>
  );
}
