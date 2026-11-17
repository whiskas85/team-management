import { smettiVediCome, vediCome } from '@/actions/vedi-come';
import { Icona } from './Icona';

/**
 * La fascia di «Vedi come»: sempre in cima, finché si guarda con gli occhi di
 * un altro. Dice chi si sta guardando, con quali ruoli, e che le azioni restano
 * di chi guarda; il pulsante riporta a sé.
 */
export function FasciaVediCome({
  chi,
  ruoli,
  daChi,
}: {
  chi: string;
  ruoli: string[];
  daChi: string;
}) {
  return (
    <div
      role="status"
      className="sticky top-0 z-40 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-info/40 bg-info/15 px-4 py-2 text-sm text-info backdrop-blur"
    >
      <Icona nome="profilo" size={16} />
      <span className="min-w-0 flex-1">
        Stai vedendo l’app come <strong>{chi}</strong>
        {ruoli.length > 0 ? ` (${ruoli.join(', ')})` : ' (nessun ruolo)'}. Quello che fai resta a
        nome tuo, {daChi}.
      </span>
      <form action={smettiVediCome}>
        <button type="submit" className="btn-ghost btn-sm border-info/50 text-info">
          Torna a te
        </button>
      </form>
    </div>
  );
}

/** Il pulsante nella scheda di una persona. */
export function BottoneVediCome({ userId, nome }: { userId: string; nome: string }) {
  return (
    <form action={vediCome}>
      <input type="hidden" name="userId" value={userId} />
      <button type="submit" className="btn-ghost btn-sm" title={`Vedi l’app come ${nome}`}>
        <Icona nome="profilo" size={15} /> Vedi come {nome}
      </button>
    </form>
  );
}
