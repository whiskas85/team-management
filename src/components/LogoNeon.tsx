/* eslint-disable @next/next/no-img-element */

/**
 * Il logo della squadra acceso come un'insegna al neon, nel colore principale
 * (--c-nvg: il lime da noi). Un anello luminoso segue il bordo, con il bagliore
 * a strati, che pulsa e ogni tanto tremola come un tubo; dietro, largo, un
 * fumo che gira lento (globals.css: .caricamento-alone, .neon-anello).
 *
 * Grande: sul computer circa il 40% del lato corto dello schermo, sul telefono
 * metà della larghezza. Lo usano la schermata d'avvio (Avvio) e quella di
 * caricamento delle pagine (app/loading.tsx).
 */
export function LogoNeon() {
  return (
    <div className="caricamento-alone aspect-square w-[55vw] max-w-[560px] rounded-full sm:w-[40vmin]">
      <span aria-hidden className="neon-anello" />
      <img
        src="/api/squadra/logo"
        alt="Logo della squadra"
        className="neon-logo h-full w-full rounded-full object-cover"
      />
    </div>
  );
}
