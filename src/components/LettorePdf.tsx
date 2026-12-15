'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Un PDF letto dentro la pagina, una pagina sotto l'altra, larghe quanto lo
 * schermo. Serve a non uscire dall'app per leggere un documento: aprendo il
 * PDF a parte, sul telefono tornare indietro chiudeva l'app.
 * `chiave`: se c'è, aperto il documento si ricorda in questo browser (come il
 * link di `PrimaApri`), così i modi di firmare si accendono anche lì.
 */
export function LettorePdf({ src, chiave }: { src: string; chiave?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [stato, setStato] = useState<'carico' | 'pronto' | 'errore'>('carico');

  useEffect(() => {
    if (chiave) {
      try {
        localStorage.setItem(`documento-aperto-${chiave}`, '1');
      } catch {
        /* senza memoria del browser: va bene lo stesso */
      }
    }
  }, [chiave]);

  useEffect(() => {
    let finito = false;
    let annulla: (() => void) | undefined;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
        const compito = pdfjs.getDocument({ url: src, withCredentials: true });
        annulla = () => void compito.destroy();
        const doc = await compito.promise;
        const dove = box.current;
        if (!dove || finito) return;
        dove.replaceChildren();
        const largo = dove.clientWidth;
        const scala = window.devicePixelRatio || 1;
        for (let n = 1; n <= doc.numPages; n++) {
          const pagina = await doc.getPage(n);
          if (finito) return;
          const base = pagina.getViewport({ scale: 1 });
          const vista = pagina.getViewport({ scale: (largo / base.width) * scala });
          const tela = document.createElement('canvas');
          tela.width = Math.floor(vista.width);
          tela.height = Math.floor(vista.height);
          tela.style.width = '100%';
          tela.className = 'block rounded-md bg-white shadow';
          tela.setAttribute('aria-label', `Pagina ${n} di ${doc.numPages}`);
          dove.appendChild(tela);
          await pagina.render({ canvasContext: tela.getContext('2d')!, viewport: vista }).promise;
          if (n === 1) setStato('pronto');
        }
      } catch {
        if (!finito) setStato('errore');
      }
    })();
    return () => {
      finito = true;
      annulla?.();
    };
  }, [src]);

  return (
    <div>
      {stato === 'carico' && <p className="py-8 text-center text-sm text-muted">Apro il documento…</p>}
      {stato === 'errore' && (
        <p className="py-8 text-center text-sm text-warn">
          Il documento non si riesce a mostrare qui.{' '}
          <a href={src} download className="text-nvg underline underline-offset-2">
            Scaricalo
          </a>{' '}
          e leggilo, poi torna qui a firmare.
        </p>
      )}
      <div ref={box} className="space-y-3" />
    </div>
  );
}
