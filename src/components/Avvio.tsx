/**
 * La schermata d'avvio dell'app: il logo al neon su tutto lo schermo, finché
 * la pagina non è pronta.
 *
 * Quella che il telefono mostra da solo aprendo l'app installata (l'icona su
 * fondo scuro) non si può animare: è del sistema. Questa arriva subito dopo,
 * già scritta nella pagina — si vede prima che parta qualunque script — e se
 * ne va in dissolvenza quando la pagina ha finito di caricare, ma non prima di
 * 0,9 secondi: aprendo un'app veloce, altrimenti, sarebbe un lampo.
 *
 * Per sparire non si toglie dalla pagina (è di React): lo script mette
 * `data-avviato` su <html>, e il CSS la nasconde. Vale solo per l'apertura e i
 * ricaricamenti: spostandosi fra le pagine dell'app non ricompare.
 */
import { LogoNeon } from './LogoNeon';

const SCRIPT = `(function(){
  function via(){
    var gia = performance.now();
    setTimeout(function(){ document.documentElement.setAttribute('data-avviato',''); }, Math.max(0, 900 - gia));
  }
  if (document.readyState === 'complete') via(); else addEventListener('load', via);
  // se qualcosa si incanta, dopo 6 secondi si entra comunque
  setTimeout(function(){ document.documentElement.setAttribute('data-avviato',''); }, 6000);
})();`;

export function Avvio() {
  return (
    <>
      <div id="avvio" aria-hidden className="avvio">
        <LogoNeon />
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
