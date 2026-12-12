'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MappaLeaflet, LayerGroup, Marker } from 'leaflet';
import { cercaPosti, type PostoTrovato } from '@/actions/mappe';
import { Foglio } from './Foglio';
import { ChiudeIlPannello } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Icona } from './Icona';

/**
 * La ricerca di un posto come su Maps: si scrive, escono tutti i posti che
 * corrispondono, in elenco e sulla mappa; se ne tocca uno, e se il punto non
 * è proprio quello giusto si trascina il segnaposto (o si tocca la mappa) dove
 * dev'essere. Le coordinate salvate sono quelle del segnaposto, non quelle
 * del risultato.
 *
 * Si apre sopra il modulo che la chiama (dentro un'altra finestra), quindi
 * esce dal modulo col portale e sta un gradino sopra.
 */
export type PostoScelto = { nome: string; indirizzo: string; lat: number; lng: number };

const pin = (colore: string, testo: string, grande: boolean) => {
  const d = grande ? 32 : 24;
  return `<span style="display:flex;align-items:center;justify-content:center;width:${d}px;height:${d}px;border-radius:50%;background:${colore};color:#0b0d0b;font:700 ${grande ? 13 : 11}px/1 system-ui,sans-serif;border:2px solid #0b0d0b;box-shadow:0 1px 4px rgba(0,0,0,.5)">${testo}</span>`;
};

export function SceltaPosto({
  testo,
  punto,
  onScelto,
  onChiuso,
}: {
  testo: string;
  /** Il punto già scelto, da correggere. */
  punto?: { lat: number; lng: number } | null;
  onScelto: (p: PostoScelto) => void;
  onChiuso: () => void;
}) {
  const [query, setQuery] = useState(testo);
  const [risultati, setRisultati] = useState<PostoTrovato[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [scelto, setScelto] = useState<PostoTrovato | null>(
    punto
      ? { id: 'qui', nome: testo || 'Il punto scelto', indirizzo: '', fonte: 'link', ...punto }
      : null,
  );
  // il segnaposto spostato a mano: vince sulle coordinate del risultato
  const [spostato, setSpostato] = useState<{ lat: number; lng: number } | null>(null);
  const [cercando, avvia] = useTransition();
  const [montato, setMontato] = useState(false);

  const contenitore = useRef<HTMLDivElement>(null);
  const mappa = useRef<MappaLeaflet | null>(null);
  const L = useRef<typeof import('leaflet') | null>(null);
  const livello = useRef<LayerGroup | null>(null);
  const segnaposto = useRef<Marker | null>(null);

  useEffect(() => setMontato(true), []);

  const cerca = (q = query) => {
    if (!q.trim()) return;
    avvia(async () => {
      const r = await cercaPosti(q);
      setRisultati(r.risultati);
      setErrore(r.errore ?? null);
      setSpostato(null);
      setScelto(r.risultati[0] ?? null);
    });
  };

  // si cerca subito quello che c'era scritto, se non c'è già un punto
  useEffect(() => {
    if (!punto && testo.trim().length >= 3) cerca(testo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // la mappa, una volta
  useEffect(() => {
    if (!montato) return;
    let vivo = true;
    (async () => {
      const Lf = (await import('leaflet')).default;
      if (!vivo || !contenitore.current || mappa.current) return;
      L.current = Lf;
      const m = Lf.map(contenitore.current, { zoomControl: true });
      mappa.current = m;
      Lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      livello.current = Lf.layerGroup().addTo(m);
      m.setView(punto ? [punto.lat, punto.lng] : [45.07, 7.68], punto ? 16 : 8);
      const osserva = new ResizeObserver(() => m.invalidateSize());
      osserva.observe(contenitore.current);
      m.on('unload', () => osserva.disconnect());
      // tocco sulla mappa: il segnaposto va lì
      m.on('click', (e) => setSpostato({ lat: e.latlng.lat, lng: e.latlng.lng }));
      disegnaRef.current();
    })();
    return () => {
      vivo = false;
      mappa.current?.remove();
      mappa.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [montato]);

  const dove = spostato ?? (scelto ? { lat: scelto.lat, lng: scelto.lng } : null);

  // i risultati numerati, e il segnaposto (trascinabile) sul punto scelto
  const disegna = () => {
    const Lf = L.current;
    const m = mappa.current;
    if (!Lf || !m || !livello.current) return;
    livello.current.clearLayers();
    risultati.forEach((r, i) => {
      if (scelto?.id === r.id) return;
      Lf.marker([r.lat, r.lng], {
        icon: Lf.divIcon({
          html: pin('#94a3b8', String(i + 1), false),
          className: '',
          iconSize: [24, 24],
        }),
      })
        .bindTooltip(r.nome)
        .on('click', () => {
          setScelto(r);
          setSpostato(null);
        })
        .addTo(livello.current!);
    });
    if (dove) {
      const n = scelto ? risultati.findIndex((r) => r.id === scelto.id) : -1;
      segnaposto.current = Lf.marker([dove.lat, dove.lng], {
        draggable: true,
        icon: Lf.divIcon({
          html: pin('#f59e0b', n >= 0 ? String(n + 1) : '★', true),
          className: '',
          iconSize: [32, 32],
        }),
      })
        .on('dragend', (e) => {
          const p = (e.target as Marker).getLatLng();
          setSpostato({ lat: p.lat, lng: p.lng });
        })
        .addTo(livello.current);
    }
  };
  const disegnaRef = useRef(disegna);
  disegnaRef.current = disegna;

  useEffect(() => {
    disegna();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [risultati, scelto, spostato]);

  // inquadratura: tutti i risultati appena arrivati, poi il punto scelto
  useEffect(() => {
    const Lf = L.current;
    const m = mappa.current;
    if (!Lf || !m || risultati.length === 0) return;
    if (risultati.length === 1) m.setView([risultati[0].lat, risultati[0].lng], 16);
    else
      m.fitBounds(Lf.latLngBounds(risultati.map((r) => [r.lat, r.lng] as [number, number])), {
        padding: [30, 30],
        maxZoom: 15,
      });
  }, [risultati]);

  const scegli = (r: PostoTrovato) => {
    setScelto(r);
    setSpostato(null);
    mappa.current?.setView([r.lat, r.lng], Math.max(mappa.current.getZoom(), 16));
  };

  if (!montato) return null;
  return createPortal(
    <Foglio
      onChiuso={onChiuso}
      etichetta="Cerca il posto"
      foglio="sm:max-w-3xl"
      contenuto="p-5"
      z="z-[60]"
      testata={(chiudi) => (
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3 sm:pt-4">
          <h2 className="text-base font-semibold">Cerca il posto</h2>
          <button
            type="button"
            onClick={chiudi}
            className="-mr-1.5 shrink-0 rounded-md p-1.5 text-muted hover:text-ink"
            aria-label="Chiudi"
          >
            <Icona nome="chiudi" size={16} />
          </button>
        </div>
      )}
    >
      {(chiudi) => (
        <ChiudeIlPannello chiudi={chiudi}>
          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  cerca();
                }
              }}
              className="input flex-1"
              placeholder="es. Valsusa Rugby Sant’Ambrogio, o un link di Maps"
              autoFocus={!punto}
            />
            <button
              type="button"
              onClick={() => cerca()}
              disabled={cercando || !query.trim()}
              className="btn-primary btn-sm shrink-0"
            >
              <Icona nome="cerca" size={15} />
              {cercando ? 'Cerco…' : 'Cerca'}
            </button>
          </div>
          {errore && <p className="mt-2 text-xs text-warn">{errore}</p>}

          <div
            ref={contenitore}
            className="relative z-0 mt-3 h-60 w-full overflow-hidden rounded-lg border border-line sm:h-80"
            aria-label="Mappa dei risultati"
          />
          <p className="mt-1.5 text-[11px] text-muted">
            Non è proprio lì? Trascina il segnaposto, o tocca la mappa sul punto esatto.
            {spostato && <span className="text-nvg"> Spostato a mano.</span>}
          </p>

          {risultati.length > 0 && (
            <ul className="mt-3 divide-y divide-line rounded-lg border border-line">
              {risultati.map((r, i) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => scegli(r)}
                    className={`flex w-full items-start gap-3 px-3 py-2.5 text-left ${
                      scelto?.id === r.id ? 'bg-nvg/10' : 'hover:bg-surface2/60'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        scelto?.id === r.id
                          ? 'bg-[#f59e0b] text-[#0b0d0b]'
                          : 'bg-surface2 text-muted'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">{r.nome}</span>
                      {r.indirizzo && (
                        <span className="block text-xs text-muted">{r.indirizzo}</span>
                      )}
                      {r.fonte === 'link' && (
                        <span className="block text-[11px] text-nvg">Il punto esatto del link</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {risultati.length > 0 && risultati[0].fonte !== 'link' && (
            <p className="mt-1.5 text-right text-[11px] text-muted">
              Risultati di {risultati[0].fonte === 'google' ? 'Google' : 'OpenStreetMap'}
            </p>
          )}
          {risultati.length === 0 && !cercando && !errore && !punto && (
            <p className="mt-3 text-xs text-muted">
              Scrivi il nome del posto e il paese, o incolla il link di Google Maps: il link dà il
              punto esatto.
            </p>
          )}

          <PiedeFinestra>
            <button
              type="button"
              disabled={!dove}
              onClick={() => {
                if (!dove) return;
                onScelto({
                  nome: scelto?.nome ?? query.trim(),
                  indirizzo: scelto?.indirizzo ?? '',
                  lat: dove.lat,
                  lng: dove.lng,
                });
                chiudi();
              }}
              className="btn-primary"
            >
              <Icona nome="approva" size={15} />
              Usa questo posto
            </button>
          </PiedeFinestra>
        </ChiudeIlPannello>
      )}
    </Foglio>,
    document.body,
  );
}
