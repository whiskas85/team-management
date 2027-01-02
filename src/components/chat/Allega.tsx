'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Icona, type NomeIcona } from '../Icona';
import { useModale } from '../Modale';
import { chiedi, messaggioErrore } from './vivo';

const FOTO = 'image/jpeg,image/png,image/webp,image/gif';
const TASTO = 'flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl py-2 text-xs text-muted hover:text-ink';

function Dentro({ icona, tono, children }: { icona: NomeIcona; tono: string; children: ReactNode }) {
  return (
    <>
      <span className={`flex h-12 w-full max-w-20 items-center justify-center rounded-full border border-line ${tono}`}>
        <Icona nome={icona} size={22} />
      </span>
      <span className="max-w-full truncate">{children}</span>
    </>
  );
}

/** Quello che si può mandare, in una griglia sotto la casella. */
export function Allega({
  onFile,
  onPosizione,
  onSondaggio,
  onEvento,
}: {
  onFile: (tipo: 'FOTO' | 'DOCUMENTO', files: File[]) => void;
  onPosizione: () => void;
  onSondaggio: () => void;
  onEvento: () => void;
}) {
  const file = (tipo: 'FOTO' | 'DOCUMENTO') => (e: React.ChangeEvent<HTMLInputElement>) => {
    onFile(tipo, [...(e.target.files ?? [])]);
    e.target.value = '';
  };
  return (
    <div role="group" aria-label="Cosa allegare" className="grid grid-cols-4 gap-2 px-1 pb-1 pt-3">
      <label className={TASTO}>
        <Dentro icona="immagine" tono="text-info">
          Galleria
        </Dentro>
        <input type="file" accept={FOTO} multiple className="sr-only" onChange={file('FOTO')} data-manda="galleria" />
      </label>
      <label className={`${TASTO} [@media(hover:hover)]:hidden`}>
        <Dentro icona="fotocamera" tono="text-danger">
          Fotocamera
        </Dentro>
        <input type="file" accept={FOTO} capture="environment" className="sr-only" onChange={file('FOTO')} />
      </label>
      <button type="button" className={TASTO} onClick={onPosizione}>
        <Dentro icona="campi" tono="text-nvg">
          Posizione
        </Dentro>
      </button>
      <label className={TASTO}>
        <Dentro icona="certificato" tono="text-viola">
          Documento
        </Dentro>
        {/* niente elenco di formati: Android, con quelli che non conosce (ATAK, GPS),
            spegne proprio i file che si cercano. Quali vanno bene lo dice il server */}
        <input type="file" multiple className="sr-only" onChange={file('DOCUMENTO')} data-manda="documento" />
      </label>
      <button type="button" className={TASTO} onClick={onSondaggio}>
        <Dentro icona="sondaggio" tono="text-warn">
          Sondaggio
        </Dentro>
      </button>
      <button type="button" className={TASTO} onClick={onEvento}>
        <Dentro icona="calendario" tono="text-danger">
          Attività
        </Dentro>
      </button>
    </div>
  );
}

/** Un riquadro di mappa fermo, con il segnaposto: nessuna chiave, OpenStreetMap. */
export function Mappina({ lat, lng, altezza }: { lat: number; lng: number; altezza: number }) {
  const d = 0.004;
  const bbox = [lng - d, lat - d / 1.6, lng + d, lat + d / 1.6].join(',');
  return (
    <iframe
      title="Mappa"
      tabIndex={-1}
      src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`}
      height={altezza}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="pointer-events-none block w-full border-0 bg-surface2"
    />
  );
}

/** Dove sono adesso: si guarda sulla mappa, e poi si manda. */
export function MandaPosizione({ onManda }: { onManda: (lat: number, lng: number) => Promise<void> }) {
  const modale = useModale();
  const [punto, setPunto] = useState<{ lat: number; lng: number; metri: number } | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  useEffect(() => {
    if (!navigator.geolocation) return setErrore('Questo telefono non sa dire dove si trova.');
    // si affina da sé finché non si manda: il primo punto spesso è largo
    const g = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        setErrore(null);
        setPunto((p) =>
          !p || c.accuracy < p.metri ? { lat: c.latitude, lng: c.longitude, metri: c.accuracy } : p,
        );
      },
      (e) =>
        setErrore(
          e.code === e.PERMISSION_DENIED
            ? 'La posizione non è permessa: si accende dalle impostazioni del telefono, per questa app.'
            : 'Non si riesce a capire dove sei: riprova all’aperto.',
        ),
      { enableHighAccuracy: true, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(g);
  }, []);
  return (
    <div className="min-h-[50dvh]">
      <div className="h-60 overflow-hidden rounded-lg border border-line bg-surface2">
        {punto && <Mappina lat={punto.lat} lng={punto.lng} altezza={240} />}
      </div>
      {punto ? (
        <p className="num mt-2 text-sm text-muted">
          {punto.lat.toFixed(5)}, {punto.lng.toFixed(5)} · precisa a {Math.max(1, Math.round(punto.metri))} m
        </p>
      ) : (
        !errore && <p className="mt-2 text-sm text-muted">Cerco dove sei…</p>
      )}
      <p className="mt-1 text-xs text-muted">Va il punto di adesso: se ti sposti, in chat non si muove.</p>
      {errore && !punto && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errore}
        </p>
      )}
      <div className="mt-4 flex justify-end">
        <button
          type="button"
          className="btn-primary"
          disabled={!punto || attende}
          onClick={async () => {
            if (!punto) return;
            setAttende(true);
            try {
              await onManda(punto.lat, punto.lng);
              modale?.chiudi();
            } catch (e) {
              setErrore(messaggioErrore(e));
              setPunto(null);
              setAttende(false);
            }
          }}
        >
          Manda la posizione
        </button>
      </div>
    </div>
  );
}

/** Le attività in programma: un tocco, e la card va in chat. */
export function ScegliEvento({ onScegli }: { onScegli: (id: string) => Promise<void> }) {
  const modale = useModale();
  const [eventi, setEventi] = useState<{ id: string; titolo: string; quando: string }[] | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [cerca, setCerca] = useState('');
  useEffect(() => {
    chiedi<{ eventi: { id: string; titolo: string; quando: string }[] }>('/api/chat/eventi')
      .then((d) => setEventi(d.eventi))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, []);
  const trovati = eventi?.filter((e) => e.titolo.toLowerCase().includes(cerca.trim().toLowerCase()));
  return (
    <div className="min-h-[60dvh]">
      <div className="sticky top-0 z-10 bg-surface pb-2">
        <input
          className="input"
          type="search"
          placeholder="Cerca un’attività"
          aria-label="Cerca un’attività"
          value={cerca}
          onChange={(e) => setCerca(e.target.value)}
        />
      </div>
      {errore && (
        <p role="alert" className="py-2 text-sm text-danger">
          {errore}
        </p>
      )}
      {!eventi && !errore && <p className="py-3 text-sm text-muted">Un momento…</p>}
      {trovati?.length === 0 && <p className="py-3 text-sm text-muted">Nessuna attività in programma.</p>}
      <ul className="-mx-5">
        {trovati?.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-surface2"
              onClick={() =>
                void onScegli(e.id)
                  .then(() => modale?.chiudi())
                  .catch((x) => setErrore(messaggioErrore(x)))
              }
            >
              <span className="text-nvg">
                <Icona nome="calendario" size={20} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{e.titolo}</span>
                <span className="num block truncate text-xs text-muted">{e.quando}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
