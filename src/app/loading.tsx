import { Logo } from '@/components/Logo';

/**
 * Mentre una pagina si carica: il logo della squadra al centro, con un alone
 * che pulsa nel colore principale (il lime da noi, quello della squadra per le
 * altre: viene da --c-nvg). Compare all'apertura dell'app, subito dopo la
 * schermata d'avvio del telefono, e ogni volta che una pagina ci mette un
 * attimo. Con «riduci movimento» l'alone resta acceso, fermo.
 */
export default function Caricamento() {
  return (
    <div
      role="status"
      aria-label="Caricamento"
      className="flex min-h-[70dvh] items-center justify-center"
    >
      <div className="caricamento-alone rounded-full">
        <Logo size={96} />
      </div>
    </div>
  );
}
