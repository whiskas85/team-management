'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icona } from './Icona';
import { LettorePdf } from './LettorePdf';

type Stato =
  | { cosa: 'carico' }
  | { cosa: 'pdf' | 'immagine' | 'altro'; url: string; tipo: string }
  | { cosa: 'html' }
  | { cosa: 'errore'; messaggio: string };

/**
 * Un allegato visto dentro l'app: PDF pagina per pagina, foto intere, pagine
 * HTML nel loro riquadro chiuso; il resto si scarica. In cima «Indietro», che
 * torna dov'eri, e «Scarica».
 */
export function Visore({ indirizzo, titolo }: { indirizzo: string; titolo: string }) {
  const router = useRouter();
  const [stato, setStato] = useState<Stato>({ cosa: 'carico' });

  useEffect(() => {
    let url: string | null = null;
    let finito = false;
    (async () => {
      try {
        const r = await fetch(indirizzo, { credentials: 'same-origin' });
        if (!r.ok) {
          setStato({
            cosa: 'errore',
            messaggio: r.status === 403 || r.status === 401 ? 'Non puoi vedere questo file.' : 'File non trovato.',
          });
          return;
        }
        const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim();
        if (tipo === 'text/html') {
          if (!finito) setStato({ cosa: 'html' });
          return;
        }
        url = URL.createObjectURL(await r.blob());
        if (finito) return;
        setStato({
          cosa: tipo === 'application/pdf' ? 'pdf' : tipo.startsWith('image/') ? 'immagine' : 'altro',
          url,
          tipo,
        });
      } catch {
        if (!finito) setStato({ cosa: 'errore', messaggio: 'Il file non si riesce ad aprire.' });
      }
    })();
    return () => {
      finito = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [indirizzo]);

  const indietro = () => {
    if (window.history.length > 1) router.back();
    else router.push('/dashboard');
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur md:mx-0 md:px-0">
        <button type="button" onClick={indietro} className="btn-ghost btn-sm shrink-0">
          ← Indietro
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{titolo}</p>
        <a href={indirizzo} download className="btn-ghost btn-sm shrink-0">
          <Icona nome="scarica" size={14} /> Scarica
        </a>
      </div>

      {stato.cosa === 'carico' && <p className="py-10 text-center text-sm text-muted">Apro il file…</p>}
      {stato.cosa === 'errore' && <p className="py-10 text-center text-sm text-warn">{stato.messaggio}</p>}
      {stato.cosa === 'pdf' && <LettorePdf src={stato.url} />}
      {stato.cosa === 'immagine' && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={stato.url} alt={titolo} className="mx-auto block max-w-full rounded-md" />
      )}
      {stato.cosa === 'html' && (
        <iframe
          src={indirizzo}
          title={titolo}
          sandbox="allow-scripts"
          className="h-[75vh] w-full rounded-md border border-line bg-white"
        />
      )}
      {stato.cosa === 'altro' && (
        <div className="py-10 text-center text-sm text-muted">
          <p>Questo file non si può vedere qui.</p>
          <a href={stato.url} download={titolo} className="btn-primary btn-sm mt-3 inline-flex">
            <Icona nome="scarica" size={14} /> Scaricalo
          </a>
        </div>
      )}
    </div>
  );
}
