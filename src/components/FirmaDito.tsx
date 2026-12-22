'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { firmaColDito } from '@/actions/rinnovi';
import { useModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Icona } from './Icona';

/**
 * La firma col dito (o col mouse): un riquadro bianco su cui si firma. Il
 * tratto si allarga un po' con la velocità come una penna vera; «Firma» manda
 * l'immagine, e il PDF firmato lo fa il portale.
 */
export function FirmaDito({
  praticaId,
  passoId,
  chi,
}: {
  praticaId: string;
  passoId: string;
  chi: string;
}) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [vuota, setVuota] = useState(true);
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, avvia] = useTransition();
  const modale = useModale();
  const router = useRouter();

  useEffect(() => {
    const c = tela.current;
    if (!c) return;
    const scala = window.devicePixelRatio || 1;
    const { width, height } = c.getBoundingClientRect();
    c.width = width * scala;
    c.height = height * scala;
    const ctx = c.getContext('2d')!;
    ctx.scale(scala, scala);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b1b3a';
    let giu = false;
    let ultimo: { x: number; y: number; t: number } | null = null;
    const punto = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
    };
    const inizia = (e: PointerEvent) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      giu = true;
      ultimo = punto(e);
    };
    const muovi = (e: PointerEvent) => {
      if (!giu || !ultimo) return;
      e.preventDefault();
      const p = punto(e);
      const v = Math.hypot(p.x - ultimo.x, p.y - ultimo.y) / Math.max(1, p.t - ultimo.t);
      ctx.lineWidth = Math.max(1.2, Math.min(3.4, 3.4 - v * 1.2));
      ctx.beginPath();
      ctx.moveTo(ultimo.x, ultimo.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ultimo = p;
      setVuota(false);
    };
    const finisci = () => {
      giu = false;
      ultimo = null;
    };
    c.addEventListener('pointerdown', inizia);
    c.addEventListener('pointermove', muovi);
    c.addEventListener('pointerup', finisci);
    c.addEventListener('pointercancel', finisci);
    return () => {
      c.removeEventListener('pointerdown', inizia);
      c.removeEventListener('pointermove', muovi);
      c.removeEventListener('pointerup', finisci);
      c.removeEventListener('pointercancel', finisci);
    };
  }, []);

  const pulisci = () => {
    const c = tela.current;
    if (!c) return;
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
    setVuota(true);
  };

  const firma = () =>
    avvia(async () => {
      const c = tela.current;
      if (!c || vuota) return;
      setErrore(null);
      let r: { ok?: string; errore?: string };
      try {
        r = await firmaColDito(praticaId, passoId, c.toDataURL('image/png'));
      } catch {
        // la rete che cade, l'app aggiornata nel frattempo: la firma resta nel
        // riquadro, e si dice che non è partita
        r = {
          errore:
            'La firma non è stata salvata: controlla la connessione e tocca di nuovo «Firma».',
        };
      }
      if (r.errore) setErrore(r.errore);
      else {
        modale?.chiudi();
        // firmato: al prossimo passo da fare, dicendo quale documento è a posto.
        // `replace`: tornando indietro non si riapre il documento già firmato
        router.replace(`/iscrizione/${praticaId}?firmato=${passoId}`);
        router.refresh();
      }
    });

  return (
    <div>
      {/* l'errore prende il posto della spiegazione: la finestra non cresce, e in
          fondo resterebbe sotto i pulsanti */}
      {errore ? (
        <p role="alert" className="text-sm text-danger">
          {errore}
        </p>
      ) : (
        <p className="text-sm text-muted">
          Firma qui sotto col dito (o col mouse), come su carta. Firmando, {chi}, confermi di aver
          letto il documento.
        </p>
      )}
      <div className="relative mt-3">
        <canvas
          ref={tela}
          className="h-48 w-full touch-none rounded-lg border border-line bg-white"
          aria-label="Riquadro della firma"
        />
        <span className="pointer-events-none absolute bottom-10 left-6 right-6 border-b border-dashed border-slate-300" />
        {vuota && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            Firma qui
          </span>
        )}
      </div>
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={pulisci} className="btn-ghost btn-sm" disabled={vuota}>
          <Icona nome="annulla" size={14} /> Rifai
        </button>
      </div>
      <PiedeFinestra>
        <button type="button" onClick={firma} disabled={vuota || inCorso} className="btn-primary">
          <Icona nome="approva" size={15} />
          {inCorso ? 'Firmo…' : 'Firma'}
        </button>
      </PiedeFinestra>
    </div>
  );
}
