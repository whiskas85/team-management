'use client';

import { useRef, useState } from 'react';

/**
 * L'HTML di un'email arrivata da fuori, chiuso in un riquadro.
 *
 * Tre lucchetti: il riquadro non esegue script né moduli e non può cambiare la
 * pagina; la regola dentro (CSP) blocca tutto quello che viene da fuori; le
 * immagini remote restano spente finché non le si chiede, perché dicono a chi
 * ha scritto che l'email è stata aperta, quando e da dove.
 *
 * «allow-same-origin» senza «allow-scripts» serve solo a misurarne l'altezza,
 * così scorre la pagina e non un riquadro dentro la pagina.
 */
export function CorpoEmail({ html }: { html: string }) {
  const [immagini, setImmagini] = useState(false);
  const [alta, setAlta] = useState(300);
  const riquadro = useRef<HTMLIFrameElement>(null);
  const remote = /<img[^>]+src\s*=\s*["']?\s*(https?:)?\/\//i.test(html) || /url\(\s*["']?https?:/i.test(html);
  const pagina = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${immagini ? ' https:' : ''}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html,body{height:auto!important}body{margin:0;padding:16px;background:#fff;color:#1a1a1a;font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style></head><body>${html}</body></html>`;

  const misura = () => {
    const d = riquadro.current?.contentDocument;
    if (d?.documentElement) setAlta(Math.min(30_000, Math.max(120, d.documentElement.scrollHeight)));
  };

  return (
    <div>
      {remote && !immagini && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-md border border-line bg-surface2 px-3 py-2 text-xs text-muted">
          <span>Le immagini da internet sono spente: dicono al mittente che l’hai aperta.</span>
          <button
            type="button"
            onClick={() => setImmagini(true)}
            className="btn-ghost btn-sm shrink-0"
          >
            Mostra immagini
          </button>
        </div>
      )}
      <iframe
        ref={riquadro}
        srcDoc={pagina}
        title="Testo dell’email"
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        onLoad={() => {
          misura();
          // le immagini arrivano dopo e la allungano
          setTimeout(misura, 600);
          setTimeout(misura, 2500);
        }}
        style={{ height: alta }}
        className="w-full rounded-md border border-line bg-white"
      />
    </div>
  );
}
