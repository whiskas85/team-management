'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { Map as MappaLeaflet, LayerGroup, Marker } from 'leaflet';
import { ritrovoPer, valutaPunto, type ValutazionePunto } from '@/actions/tragitto';
import { aggiungiTappa } from '@/actions/macchine';
import { mostraToast } from './Toast';
import { Icona } from './Icona';

/**
 * La cartina del viaggio: la strada da fare, disegnata, con partenza, tappe e
 * arrivo; e le case (la propria, e per chi guida quelle dei passeggeri che
 * l'hanno concesso).
 *
 * Per chi guida, sotto, lo strumento del punto intermedio: si tocca la mappa
 * (o «Suggerisci», che propone il punto della strada più comodo per le case dei
 * passeggeri) e si legge che posto è, di quanto si allunga il viaggio e quanto
 * ci mette ognuno da casa. Nel modo «punto di ritrovo» lo si aggiunge con un
 * tocco.
 *
 * Leaflet si carica solo nel browser; le tessere sono quelle di OpenStreetMap.
 */

export type PuntoCartina = {
  lat: number;
  lng: number;
  etichetta: string;
  /** La lettera nel segnaposto: «P», «1», «A», «⌂». */
  lettera: string;
  colore: string;
};

const pin = (colore: string, lettera: string, grande = false) => {
  const d = grande ? 30 : 24;
  return `<span style="display:flex;align-items:center;justify-content:center;width:${d}px;height:${d}px;border-radius:50%;background:${colore};color:#0b0d0b;font:700 ${grande ? 13 : 11}px/1 system-ui,sans-serif;border:2px solid #0b0d0b;box-shadow:0 1px 4px rgba(0,0,0,.5)">${lettera}</span>`;
};

/** Il punto della strada che fa fare meno strada (in linea d'aria) alle case. */
function puntoSuggerito(linea: [number, number][], case_: { lat: number; lng: number }[]) {
  if (linea.length === 0 || case_.length === 0) return null;
  const metri = (a: [number, number], b: { lat: number; lng: number }) => {
    const r = Math.PI / 180;
    const x = (b.lng - a[1]) * r * Math.cos(((a[0] + b.lat) / 2) * r);
    const y = (b.lat - a[0]) * r;
    return Math.sqrt(x * x + y * y) * 6_371_000;
  };
  // una linea di soli due punti (la stima in linea d'aria) si infittisce
  if (linea.length < 50)
    linea = linea.flatMap((a, i) => {
      const b = linea[i + 1];
      if (!b) return [a];
      return Array.from({ length: 50 }, (_, k): [number, number] => [
        a[0] + ((b[0] - a[0]) * k) / 50,
        a[1] + ((b[1] - a[1]) * k) / 50,
      ]);
    });
  const passo = Math.max(1, Math.floor(linea.length / 400));
  let migliore = linea[0];
  let somma = Infinity;
  for (let i = 0; i < linea.length; i += passo) {
    const s = case_.reduce((t, c) => t + metri(linea[i], c), 0);
    if (s < somma) {
      somma = s;
      migliore = linea[i];
    }
  }
  return { lat: migliore[0], lng: migliore[1] };
}

export function MappaViaggio({
  linea,
  punti,
  case_ = [],
  strumento,
}: {
  linea: [number, number][];
  punti: PuntoCartina[];
  case_?: PuntoCartina[];
  /**
   * Solo per chi guida: lo strumento del punto intermedio. Con `per` il punto
   * diventa il ritrovo di quel passeggero (messo nel posto giusto della fila).
   */
  strumento?: {
    macchinaId: string;
    puoAggiungere: boolean;
    per?: { userId: string; nome: string };
    onFatto?: () => void;
  };
}) {
  const contenitore = useRef<HTMLDivElement>(null);
  const mappa = useRef<MappaLeaflet | null>(null);
  const segnaScelto = useRef<((p: { lat: number; lng: number }) => void) | null>(null);
  const [scelto, setScelto] = useState<{ lat: number; lng: number } | null>(null);
  const [esito, setEsito] = useState<ValutazionePunto | null>(null);
  const [inCorso, avvia] = useTransition();
  const [aggiungendo, avviaAggiunta] = useTransition();

  const valuta = (p: { lat: number; lng: number }) => {
    setScelto(p);
    setEsito(null);
    segnaScelto.current?.(p);
    if (!strumento) return;
    avvia(async () => setEsito(await valutaPunto(strumento.macchinaId, p.lat, p.lng)));
  };
  // il risultato si porta in vista: in una finestra stretta finirebbe sotto
  const risultato = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (esito) risultato.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [esito]);
  const valutaRef = useRef(valuta);
  valutaRef.current = valuta;

  useEffect(() => {
    let vivo = true;
    let livello: LayerGroup | null = null;
    let scelta: Marker | null = null;
    (async () => {
      const L = (await import('leaflet')).default;
      if (!vivo || !contenitore.current || mappa.current) return;
      const m = L.map(contenitore.current, { zoomControl: true, attributionControl: true });
      mappa.current = m;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      livello = L.layerGroup().addTo(m);

      // la strada: un alone scuro sotto e il colore sopra, si legge su ogni fondo
      if (linea.length > 1) {
        L.polyline(linea, { color: '#0b0d0b', weight: 8, opacity: 0.55 }).addTo(livello);
        L.polyline(linea, { color: '#3b82f6', weight: 5, opacity: 0.95 }).addTo(livello);
      }
      const icona = (p: PuntoCartina, grande = false) =>
        L.divIcon({ html: pin(p.colore, p.lettera, grande), className: '', iconSize: [30, 30] });
      for (const p of [...case_, ...punti]) {
        L.marker([p.lat, p.lng], { icon: icona(p, p.lettera !== '⌂') })
          .bindTooltip(p.etichetta)
          .addTo(livello);
      }
      const tutti: [number, number][] = [
        ...linea,
        ...punti.map((p) => [p.lat, p.lng] as [number, number]),
        ...case_.map((p) => [p.lat, p.lng] as [number, number]),
      ];
      if (tutti.length) m.fitBounds(L.latLngBounds(tutti), { padding: [28, 28], maxZoom: 15 });
      else m.setView([45.07, 7.68], 9);

      segnaScelto.current = (p) => {
        if (scelta) scelta.setLatLng([p.lat, p.lng]);
        else
          scelta = L.marker([p.lat, p.lng], {
            icon: L.divIcon({ html: pin('#f59e0b', '★', true), className: '', iconSize: [30, 30] }),
          }).addTo(m);
      };
      // in una finestra la cartina nasce prima di avere la sua misura
      const osserva = new ResizeObserver(() => m.invalidateSize());
      osserva.observe(contenitore.current);
      m.on('unload', () => osserva.disconnect());
      if (strumento)
        m.on('click', (e) => valutaRef.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
    })();
    return () => {
      vivo = false;
      mappa.current?.remove();
      mappa.current = null;
    };
    // la cartina si disegna una volta: i dati cambiano con la pagina
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const suggerito = strumento ? puntoSuggerito(linea, case_) : null;

  const aggiungi = () => {
    if (!strumento || !scelto || !esito?.indirizzo) return;
    avviaAggiunta(async () => {
      const fd = new FormData();
      fd.set('id', strumento.macchinaId);
      fd.set('luogo', esito.indirizzo!);
      fd.set('luogoLat', String(scelto.lat));
      fd.set('luogoLng', String(scelto.lng));
      const r = strumento.per
        ? await ritrovoPer(strumento.macchinaId, strumento.per.userId, {
            ...scelto,
            luogo: esito.indirizzo,
          })
        : await aggiungiTappa({}, fd);
      if (r.errore) mostraToast(r.errore, 'errore');
      else {
        mostraToast(r.ok ?? 'Ritrovo aggiunto.', 'ok');
        setScelto(null);
        setEsito(null);
        strumento.onFatto?.();
      }
    });
  };

  return (
    <div>
      <div
        ref={contenitore}
        className="relative z-0 h-64 w-full overflow-hidden rounded-lg border border-line sm:h-96"
        aria-label="Cartina del viaggio"
      />

      {strumento && (
        <div className="mt-3 rounded-lg border border-line bg-surface2/40 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">
              Punto intermedio
              <span className="block text-xs font-normal text-muted">
                Tocca la mappa dove vorresti trovarvi: ti dico di quanto si allunga il viaggio e
                quanto ci mette ognuno da casa.
              </span>
            </p>
            {suggerito && (
              <button type="button" onClick={() => valuta(suggerito)} className="btn-ghost btn-sm">
                <Icona nome="naviga" size={14} /> Suggerisci
              </button>
            )}
          </div>

          {scelto && (
            <div ref={risultato} className="mt-3 space-y-2 border-t border-line pt-3">
              {inCorso || !esito ? (
                <p className="text-xs text-muted">Calcolo…</p>
              ) : esito.errore ? (
                <p className="text-xs text-danger">{esito.errore}</p>
              ) : (
                <>
                  <p>
                    <span className="text-warn">★</span> {esito.indirizzo}
                  </p>
                  {esito.allunga && (
                    <p className="text-xs text-muted">
                      {esito.allunga.startsWith('+') ? 'Il viaggio si allunga di ' : 'Passandoci: '}
                      <strong className="text-ink">{esito.allunga}</strong>
                      {esito.stimato && ' (stima)'}
                    </p>
                  )}
                  {esito.passeggeri && esito.passeggeri.length > 0 ? (
                    <ul className="space-y-0.5 text-xs">
                      {esito.passeggeri.map((p) => (
                        <li key={p.nome} className="flex justify-between gap-3">
                          <span>{p.nome}</span>
                          <span className="num text-muted">
                            {p.tempo} da casa · {p.strada}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-muted">
                      Nessun passeggero ha condiviso l’indirizzo di casa: i tempi da casa non si
                      possono dire.
                    </p>
                  )}
                  {strumento.puoAggiungere && (
                    <button
                      type="button"
                      onClick={aggiungi}
                      disabled={aggiungendo}
                      className="btn-primary btn-sm"
                    >
                      <Icona nome="aggiungi" size={14} />
                      {aggiungendo
                        ? 'Aggiungo…'
                        : strumento.per
                          ? `Ritrovo qui con ${strumento.per.nome}`
                          : 'Aggiungi come ritrovo'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
