/* eslint-disable @next/next/no-img-element */

/**
 * Il logo della squadra con dietro una nube di luce nel colore principale
 * (--c-nvg: il lime da noi), larga, che gira lenta e respira
 * (globals.css: .caricamento-alone). Niente anello attorno: solo la nube.
 *
 * Grande: sul computer circa il 40% del lato corto dello schermo, sul telefono
 * metà della larghezza — quanto l'icona della schermata d'avvio di Android,
 * così il passaggio dalla sua alla nostra non si vede: è lo stesso logo che si
 * accende. Lo usano la schermata d'avvio (Avvio) e quella di
 * caricamento delle pagine (app/loading.tsx).
 */
export function LogoNeon() {
  return (
    <div className="caricamento-alone aspect-square w-[50vw] max-w-[560px] rounded-full sm:w-[40vmin]">
      <img
        src="/api/squadra/logo"
        alt="Logo della squadra"
        className="h-full w-full rounded-full object-cover"
      />
    </div>
  );
}
