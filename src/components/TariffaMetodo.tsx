import { TARIFFA_PAYPAL } from '@/lib/trattenuta';
import { Campo } from './ui';

/** La tariffa che il metodo si trattiene sui pagamenti per «beni e servizi». */
export function TariffaMetodo({ perc, fissa }: { perc?: unknown; fissa?: unknown }) {
  return (
    <>
      <Campo label="Tariffa beni e servizi (%)">
        <input
          name="trattenutaPerc"
          type="number"
          step="0.01"
          min="0"
          max="100"
          defaultValue={perc == null ? '' : Number(perc)}
          className="input"
        />
      </Campo>
      <Campo label="Più una parte fissa (€)">
        <input
          name="trattenutaFissa"
          type="number"
          step="0.01"
          min="0"
          defaultValue={fissa == null ? '' : Number(fissa)}
          className="input"
        />
      </Campo>
      <p className="-mt-2 text-[11px] text-muted sm:col-span-2">
        Quanto si tiene il servizio quando chi paga sceglie «beni e servizi»: all’incasso compare il
        tick che lo toglie dalla cassa. Vuote, un metodo PayPal usa la tariffa standard (
        {String(TARIFFA_PAYPAL.perc).replace('.', ',')}% +{' '}
        {String(TARIFFA_PAYPAL.fissa).replace('.', ',')} €) e gli altri nessuna.
      </p>
    </>
  );
}
