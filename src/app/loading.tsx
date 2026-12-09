/* eslint-disable @next/next/no-img-element */

/**
 * Mentre una pagina si carica: il logo della squadra al centro, grande (sul
 * computer circa il 40% del lato corto dello schermo, sul telefono metà della
 * larghezza), con un alone che pulsa nel colore principale (il lime da noi,
 * quello della squadra per le altre: viene da --c-nvg). Compare all'apertura
 * dell'app, subito dopo la schermata d'avvio del telefono, e ogni volta che una
 * pagina ci mette un attimo. Con «riduci movimento» l'alone resta acceso, fermo.
 */
export default function Caricamento() {
  return (
    <div
      role="status"
      aria-label="Caricamento"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--bg)]"
    >
      <div className="caricamento-alone aspect-square w-[55vw] max-w-[560px] rounded-full sm:w-[40vmin]">
        <img
          src="/api/squadra/logo"
          alt="Logo della squadra"
          className="h-full w-full rounded-full object-cover"
        />
      </div>
    </div>
  );
}
