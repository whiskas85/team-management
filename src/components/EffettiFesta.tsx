'use client';

import { useEffect } from 'react';

/**
 * Gli effetti delle feste: qualche secondo di neve, fuochi, uova… disegnati su
 * una tela trasparente sopra l'app, che non prende i tocchi (si può già usare
 * il gestionale mentre nevica) e alla fine sparisce da sola.
 *
 * Il tipo arriva come stringa: le chiavi sono quelle di `TIPI_EFFETTO` in
 * lib/feste.ts, che qui non si importa per non portare il database nel
 * browser.
 */
type Tipo =
  | 'NEVE'
  | 'FUOCHI'
  | 'UOVA'
  | 'CORIANDOLI'
  | 'CUORI'
  | 'ZUCCHE'
  | 'BEFANA'
  | 'TRICOLORE'
  | 'ESTATE';

/** Una volta a ogni apertura: cambiando pagina non riparte. */
export function EffettoAllApertura({
  id,
  tipo,
  durata,
}: {
  id: string;
  tipo: string;
  durata: number;
}) {
  useEffect(() => {
    const chiave = `effetto-festa:${id}`;
    try {
      if (sessionStorage.getItem(chiave)) return;
      sessionStorage.setItem(chiave, '1');
    } catch {
      // senza sessionStorage (navigazione privata) l'effetto parte e basta
    }
    // un attimo dopo l'apertura: prima si vede la pagina, poi la festa
    const t = setTimeout(() => avviaEffetto(tipo, durata), 400);
    return () => clearTimeout(t);
  }, [id, tipo, durata]);
  return null;
}

/** Il pulsante «Prova» della pagina degli effetti. */
export function ProvaEffetto({ tipo, durata }: { tipo: string; durata: number }) {
  return (
    <button
      type="button"
      className="btn-ghost btn-sm"
      onClick={() => avviaEffetto(tipo, durata, true)}
    >
      Prova
    </button>
  );
}

let inCorso: (() => void) | null = null;

/**
 * Parte l'effetto: `durata` secondi in tutto, poi la tela svanisce. Chi ha
 * chiesto al telefono meno animazioni non lo vede (la prova sì: l'ha chiesta).
 */
export function avviaEffetto(tipo: string, durata: number, prova = false) {
  if (typeof window === 'undefined') return;
  if (!prova && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  inCorso?.();

  const tela = document.createElement('canvas');
  tela.setAttribute('aria-hidden', 'true');
  Object.assign(tela.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100dvh',
    pointerEvents: 'none',
    zIndex: '60',
    transition: 'opacity 600ms ease',
  });
  document.body.appendChild(tela);
  const ctx = tela.getContext('2d');
  if (!ctx) {
    tela.remove();
    return;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let L = 0;
  let H = 0;
  const misura = () => {
    L = window.innerWidth;
    H = window.innerHeight;
    tela.width = L * dpr;
    tela.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  misura();
  window.addEventListener('resize', misura);

  const scena = SCENE[tipo as Tipo] ?? SCENE.NEVE;
  const totale = Math.max(2, Math.min(5, durata)) * 1000;
  const stato = scena.inizia(L, H);
  const t0 = performance.now();
  let prima = t0;
  let fotogramma = 0;
  let finito = false;

  const chiudi = () => {
    if (finito) return;
    finito = true;
    cancelAnimationFrame(fotogramma);
    window.removeEventListener('resize', misura);
    tela.remove();
    if (inCorso === chiudi) inCorso = null;
  };
  inCorso = chiudi;

  const passo = (ora: number) => {
    const dt = Math.min(0.05, (ora - prima) / 1000);
    prima = ora;
    const trascorso = ora - t0;
    // nell'ultimo secondo non nasce più niente: quello che c'è finisce la sua strada
    const nasce = trascorso < totale - 1000;
    ctx.clearRect(0, 0, L, H);
    scena.passo(ctx, stato, dt, L, H, nasce);
    if (trascorso > totale - 600 && tela.style.opacity !== '0') tela.style.opacity = '0';
    if (trascorso > totale) return chiudi();
    fotogramma = requestAnimationFrame(passo);
  };
  fotogramma = requestAnimationFrame(passo);
}

/* ------------------------------------------------------------------ scene */

type Scena<S> = {
  inizia: (L: number, H: number) => S;
  passo: (
    ctx: CanvasRenderingContext2D,
    s: S,
    dt: number,
    L: number,
    H: number,
    nasce: boolean,
  ) => void;
};

const caso = (a: number, b: number) => a + Math.random() * (b - a);

/** Dove finisce lo schermo utile: il bordo alto del menu in fondo, se c'è. */
function fondo(H: number) {
  const menu = document.querySelector<HTMLElement>('[data-menu-basso]');
  if (!menu) return H;
  const r = menu.getBoundingClientRect();
  return r.height > 0 && r.top < H ? r.top : H;
}

/* Nevicata: i fiocchi scendono ondeggiando e si posano sul menu in fondo, dove
   la neve si accumula in un cumulo morbido. */
type Fiocco = { x: number; y: number; r: number; v: number; fase: number };

/** Un fiocco a sei punte, ognuna con due rametti: un cristallo, non una pallina. */
function disegnaFiocco(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, a: number) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const t = a + (k * Math.PI) / 3;
    const [c, s] = [Math.cos(t), Math.sin(t)];
    // il braccio
    ctx.moveTo(x, y);
    ctx.lineTo(x + c * R, y + s * R);
    // i due rametti, a metà braccio, aperti a V verso la punta
    const [bx, by] = [x + c * R * 0.5, y + s * R * 0.5];
    for (const d of [-1, 1]) {
      const u = t + d * 0.75;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(u) * R * 0.38, by + Math.sin(u) * R * 0.38);
    }
  }
  ctx.lineWidth = Math.max(1, R * 0.13);
  ctx.stroke();
}
const NEVE: Scena<{ fiocchi: Fiocco[]; cumulo: Float32Array; passo: number }> = {
  inizia: (L, H) => {
    const passo = 6;
    // si parte con la neve già nell'aria: in pochi secondi deve fare in tempo
    // ad arrivare in fondo e posarsi
    const fiocchi: Fiocco[] = Array.from({ length: Math.round((L * H) / 9000) }, () => ({
      x: caso(0, L),
      y: caso(-20, H * 0.8),
      r: caso(1.4, 3.8),
      v: caso(120, 230),
      fase: caso(0, 6.3),
    }));
    return { fiocchi, cumulo: new Float32Array(Math.ceil(L / passo) + 2), passo };
  },
  passo: (ctx, s, dt, L, H, nasce) => {
    const base = fondo(H);
    if (nasce)
      for (let i = 0; i < Math.ceil(L / 90); i++)
        if (Math.random() < 0.3)
          s.fiocchi.push({
            x: caso(0, L),
            y: -6,
            r: caso(1.4, 3.8),
            v: caso(120, 230),
            fase: caso(0, 6.3),
          });
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    s.fiocchi = s.fiocchi.filter((f) => {
      f.fase += dt * 2;
      f.y += f.v * dt;
      f.x += Math.sin(f.fase) * 22 * dt;
      const i = Math.max(0, Math.min(s.cumulo.length - 1, Math.round(f.x / s.passo)));
      if (f.y + f.r >= base - s.cumulo[i]) {
        // si posa: il cumulo cresce lì, e un poco anche ai lati
        const cresce = f.r * 1.6;
        s.cumulo[i] += cresce;
        if (i > 0) s.cumulo[i - 1] += cresce * 0.5;
        if (i < s.cumulo.length - 1) s.cumulo[i + 1] += cresce * 0.5;
        return false;
      }
      // i più piccoli restano puntini lontani, per dare profondità; gli altri
      // sono fiocchi veri, che girano piano mentre scendono
      if (f.r < 1.9) {
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = 0.95;
        disegnaFiocco(ctx, f.x, f.y, f.r * 2.4, f.fase * 0.35);
      }
      return true;
    });
    ctx.globalAlpha = 1;
    // il cumulo: liscio, con un'ombra leggera sotto perché si stacchi dal menu
    const h = s.cumulo;
    for (let k = 1; k < h.length - 1; k++)
      h[k] = Math.min(h[k], 22) * 0.98 + ((h[k - 1] + h[k + 1]) / 2) * 0.02;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(0, base + 2);
    for (let k = 0; k < h.length; k++) ctx.lineTo(k * s.passo, base - Math.min(h[k], 22));
    ctx.lineTo(L, base + 2);
    ctx.closePath();
    ctx.fillStyle = '#f4f8ff';
    ctx.fill();
    ctx.restore();
  },
};

/* Fuochi d'artificio: razzi che salgono e scoppiano in una corona di scintille
   che ricadono e si spengono. */
type Scintilla = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vita: number;
  colore: string;
  razzo?: boolean;
  scoppio?: number;
};
const COLORI_FUOCHI = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#f72585', '#ffffff', '#ff9f1c'];
const FUOCHI: Scena<{ p: Scintilla[]; attesa: number }> = {
  inizia: () => ({ p: [], attesa: 0 }),
  passo: (ctx, s, dt, L, H, nasce) => {
    s.attesa -= dt;
    if (nasce && s.attesa <= 0) {
      s.attesa = caso(0.25, 0.55);
      s.p.push({
        x: caso(L * 0.15, L * 0.85),
        y: H,
        vx: caso(-30, 30),
        vy: -caso(H * 0.75, H * 1.05),
        vita: 1,
        colore: '#fff3c4',
        razzo: true,
        scoppio: caso(H * 0.18, H * 0.45),
      });
    }
    const nuove: Scintilla[] = [];
    ctx.globalCompositeOperation = 'lighter';
    s.p = s.p.filter((q) => {
      if (q.razzo) {
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.vy += 260 * dt;
        if (q.y <= (q.scoppio ?? 0) || q.vy >= 0) {
          const colore = COLORI_FUOCHI[Math.floor(Math.random() * COLORI_FUOCHI.length)];
          const n = 64;
          const forza = caso(120, 200);
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2;
            const f = forza * caso(0.7, 1);
            nuove.push({
              x: q.x,
              y: q.y,
              vx: Math.cos(a) * f,
              vy: Math.sin(a) * f,
              vita: 1,
              colore,
            });
          }
          return false;
        }
        ctx.fillStyle = q.colore;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        return true;
      }
      q.vx *= 0.985;
      q.vy = q.vy * 0.985 + 90 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vita -= dt * 0.75;
      if (q.vita <= 0) return false;
      ctx.globalAlpha = Math.max(0, q.vita);
      ctx.strokeStyle = q.colore;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(q.x - q.vx * 0.06, q.y - q.vy * 0.06);
      ctx.stroke();
      return true;
    });
    s.p.push(...nuove);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  },
};

/* Uova di Pasqua: cadono girando, rimbalzano sul menu e si fermano. */
type Uovo = {
  x: number;
  y: number;
  vy: number;
  a: number;
  va: number;
  r: number;
  c: [string, string];
  ferme: number;
};
const COPPIE_UOVA: [string, string][] = [
  ['#ff8fab', '#ffe5ec'],
  ['#7bdff2', '#f2fbff'],
  ['#b9fbc0', '#2d6a4f'],
  ['#ffd166', '#ef476f'],
  ['#cdb4db', '#ffffff'],
  ['#f4a261', '#264653'],
];
function disegnaUovo(ctx: CanvasRenderingContext2D, u: Uovo) {
  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.rotate(u.a);
  ctx.beginPath();
  ctx.ellipse(0, 0, u.r * 0.78, u.r, 0, 0, Math.PI * 2);
  ctx.fillStyle = u.c[0];
  ctx.fill();
  ctx.clip();
  // la decorazione: una fascia a zig-zag e qualche pallino
  ctx.strokeStyle = u.c[1];
  ctx.lineWidth = u.r * 0.18;
  ctx.beginPath();
  for (let k = -4; k <= 4; k++) ctx.lineTo(k * u.r * 0.25, (k % 2 ? -1 : 1) * u.r * 0.12);
  ctx.stroke();
  ctx.fillStyle = u.c[1];
  for (const [px, py] of [
    [-0.3, -0.55],
    [0.3, -0.5],
    [0, 0.55],
    [-0.35, 0.45],
    [0.35, 0.45],
  ]) {
    ctx.beginPath();
    ctx.arc(px * u.r, py * u.r, u.r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
const UOVA: Scena<{ uova: Uovo[]; attesa: number }> = {
  inizia: () => ({ uova: [], attesa: 0 }),
  passo: (ctx, s, dt, L, H, nasce) => {
    const base = fondo(H);
    s.attesa -= dt;
    if (nasce && s.attesa <= 0 && s.uova.length < 26) {
      s.attesa = caso(0.08, 0.2);
      s.uova.push({
        x: caso(16, L - 16),
        y: -30,
        vy: caso(60, 160),
        a: caso(-1, 1),
        va: caso(-3, 3),
        r: caso(13, 20),
        c: COPPIE_UOVA[Math.floor(Math.random() * COPPIE_UOVA.length)],
        ferme: 0,
      });
    }
    for (const u of s.uova) {
      if (u.ferme > 2) {
        disegnaUovo(ctx, u);
        continue;
      }
      u.vy += 900 * dt;
      u.y += u.vy * dt;
      u.a += u.va * dt;
      if (u.y + u.r >= base) {
        u.y = base - u.r;
        u.vy = -u.vy * 0.45;
        u.va *= 0.5;
        u.ferme++;
        // si posa dritto, appoggiato sul fianco
        if (u.ferme > 2) u.a = Math.round(u.a / Math.PI) * Math.PI + 0.25;
      }
      disegnaUovo(ctx, u);
    }
  },
};

/* Coriandoli: pezzetti di carta che cadono girando su se stessi. */
type Coriandolo = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  l: number;
  c: string;
};
const COLORI_CORIANDOLI = [
  '#ef476f',
  '#ffd166',
  '#06d6a0',
  '#118ab2',
  '#f78c6b',
  '#c77dff',
  '#ffffff',
];
const CORIANDOLI: Scena<{ c: Coriandolo[] }> = {
  inizia: () => ({ c: [] }),
  passo: (ctx, s, dt, L, H, nasce) => {
    if (nasce)
      for (let i = 0; i < Math.ceil(L / 70); i++)
        if (Math.random() < 0.5)
          s.c.push({
            x: caso(0, L),
            y: -10,
            vx: caso(-40, 40),
            vy: caso(90, 200),
            a: caso(0, 6.3),
            va: caso(-8, 8),
            l: caso(5, 10),
            c: COLORI_CORIANDOLI[Math.floor(Math.random() * COLORI_CORIANDOLI.length)],
          });
    s.c = s.c.filter((q) => {
      q.x += (q.vx + Math.sin(q.a) * 30) * dt;
      q.y += q.vy * dt;
      q.a += q.va * dt;
      if (q.y > H + 10) return false;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.rotate(q.a);
      ctx.scale(1, Math.abs(Math.cos(q.a * 1.7)) + 0.15);
      ctx.fillStyle = q.c;
      ctx.fillRect(-q.l / 2, -q.l / 4, q.l, q.l / 2);
      ctx.restore();
      return true;
    });
  },
};

/* Cuori e zucche: piccoli disegni (emoji) che salgono o scendono ondeggiando. */
type Simbolo = { x: number; y: number; v: number; fase: number; dim: number; s: string };
function scenaSimboli(simboli: string[], sale: boolean): Scena<{ s: Simbolo[] }> {
  return {
    inizia: () => ({ s: [] }),
    passo: (ctx, st, dt, L, H, nasce) => {
      if (nasce && Math.random() < 0.35 + L / 4000)
        st.s.push({
          x: caso(10, L - 10),
          y: sale ? H + 30 : -30,
          v: caso(70, 150),
          fase: caso(0, 6.3),
          dim: caso(18, 34),
          s: simboli[Math.floor(Math.random() * simboli.length)],
        });
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      st.s = st.s.filter((q) => {
        q.fase += dt * 2.2;
        q.y += (sale ? -q.v : q.v) * dt;
        const x = q.x + Math.sin(q.fase) * 14;
        if (sale ? q.y < -40 : q.y > H + 40) return false;
        ctx.font = `${q.dim}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        ctx.fillText(q.s, x, q.y);
        return true;
      });
    },
  };
}

/* Befana: passa sulla scopa da una parte all'altra, lasciando una scia di
   stelline, e dal cielo piovono dolci, calze e qualche pezzo di carbone. */
type Scia = { x: number; y: number; vita: number };
const DOLCI = scenaSimboli(['🍬', '🍭', '🍫', '🧦', '🍬', '🪨'], false);
const BEFANA: Scena<{ dolci: { s: Simbolo[] }; t: number; scia: Scia[] }> = {
  inizia: (L, H) => ({ dolci: DOLCI.inizia(L, H), t: 0, scia: [] }),
  passo: (ctx, s, dt, L, H, nasce) => {
    DOLCI.passo(ctx, s.dolci, dt, L, H, nasce);
    // il volo: da sinistra a destra in tre secondi, ondeggiando
    s.t += dt;
    const p = s.t / 3;
    if (p > 1.15) return;
    const x = -60 + p * (L + 120);
    const y = H * 0.22 + Math.sin(p * Math.PI * 3) * 18;
    s.scia.push({ x: x - 26, y: y + 12, vita: 1 });
    ctx.fillStyle = '#ffe08a';
    s.scia = s.scia.filter((q) => {
      q.vita -= dt * 1.6;
      if (q.vita <= 0) return false;
      ctx.globalAlpha = q.vita;
      ctx.beginPath();
      ctx.arc(q.x + caso(-3, 3), q.y + caso(-3, 3), 2.2 * q.vita + 0.6, 0, Math.PI * 2);
      ctx.fill();
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '44px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.fillText('🧹', x, y + 14);
    ctx.fillText('🧙‍♀️', x + 2, y - 14);
  },
};

/* Frecce Tricolori: tre aerei in formazione attraversano il cielo e lasciano
   la scia verde, bianca e rossa, che si allarga e sfuma. */
type Fumo = { x: number; y: number; vita: number };
const SCIE = ['#009246', '#f4f5f0', '#ce2b37'];
/** Un piccolo jet visto dall'alto, che punta a destra: disegnato, non un'emoji,
    perché l'aereo delle emoji ha un verso diverso su ogni telefono. */
function disegnaJet(ctx: CanvasRenderingContext2D, x: number, y: number, angolo: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angolo);
  ctx.fillStyle = '#1f4fa3';
  ctx.strokeStyle = '#e8eef8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  // la fusoliera, col muso a destra
  ctx.moveTo(18, 0);
  ctx.quadraticCurveTo(10, -3.5, -14, -2.5);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-14, 2.5);
  ctx.quadraticCurveTo(10, 3.5, 18, 0);
  // le ali a freccia
  ctx.moveTo(4, -2);
  ctx.lineTo(-6, -13);
  ctx.lineTo(-10, -13);
  ctx.lineTo(-5, -2);
  ctx.moveTo(4, 2);
  ctx.lineTo(-6, 13);
  ctx.lineTo(-10, 13);
  ctx.lineTo(-5, 2);
  // i piani di coda
  ctx.moveTo(-11, -2);
  ctx.lineTo(-16, -6);
  ctx.lineTo(-17, -6);
  ctx.lineTo(-15, -1);
  ctx.moveTo(-11, 2);
  ctx.lineTo(-16, 6);
  ctx.lineTo(-17, 6);
  ctx.lineTo(-15, 1);
  ctx.fill();
  ctx.stroke();
  // la cabina
  ctx.fillStyle = '#9fd3ff';
  ctx.beginPath();
  ctx.ellipse(10, 0, 3, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const TRICOLORE: Scena<{ t: number; fumo: Fumo[][] }> = {
  inizia: () => ({ t: 0, fumo: [[], [], []] }),
  passo: (ctx, s, dt, L, H) => {
    s.t += dt;
    // un passaggio in tre secondi, leggermente in salita
    const p = s.t / 3;
    const testa = -80 + p * (L + 200);
    const quota = H * 0.3 - p * H * 0.08;
    for (let k = 0; k < 3; k++) {
      const x = testa - Math.abs(k - 1) * 26;
      const y = quota + (k - 1) * 22;
      if (p < 1.1) s.fumo[k].push({ x: x - 16, y: y + 1, vita: 1 });
      // la scia: un nastro largo che sfuma
      ctx.lineCap = 'round';
      ctx.strokeStyle = SCIE[k];
      for (let i = 1; i < s.fumo[k].length; i++) {
        const a = s.fumo[k][i - 1];
        const b = s.fumo[k][i];
        ctx.globalAlpha = Math.max(0, b.vita) * 0.85;
        ctx.lineWidth = 9 + (1 - b.vita) * 10;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (const f of s.fumo[k]) f.vita -= dt * 0.35;
      ctx.globalAlpha = 1;
      if (p < 1.1) {
        disegnaJet(ctx, x, y, -0.08);
      }
    }
  },
};

// ogni scena ha il suo stato: qui basta sapere che inizia e passo vanno insieme
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type QualsiasiScena = Scena<any>;
const SCENE: Record<Tipo, QualsiasiScena> = {
  NEVE: NEVE,
  FUOCHI: FUOCHI,
  UOVA: UOVA,
  CORIANDOLI: CORIANDOLI,
  CUORI: scenaSimboli(['❤️', '💖', '💕', '💗'], true),
  ZUCCHE: scenaSimboli(['🎃', '🎃', '🦇', '👻'], false),
  BEFANA: BEFANA,
  TRICOLORE: TRICOLORE,
  ESTATE: scenaSimboli(['🍉', '🍦', '🌞', '🏖️', '🍹', '🩴', '🌊'], false),
};
