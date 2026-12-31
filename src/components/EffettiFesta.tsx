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
    if (scena.scia) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-scena.scia * dt)})`;
      ctx.fillRect(0, 0, L, H);
      ctx.globalCompositeOperation = 'source-over';
    } else ctx.clearRect(0, 0, L, H);
    scena.passo(ctx, stato, dt, L, H, nasce);
    const chiude = totale + (scena.coda ?? 0) * 1000;
    if (trascorso > chiude - 600 && tela.style.opacity !== '0') tela.style.opacity = '0';
    if (trascorso > chiude) return chiudi();
    fotogramma = requestAnimationFrame(passo);
  };
  fotogramma = requestAnimationFrame(passo);
}

/* ------------------------------------------------------------------ scene */

type Scena<S> = {
  /** La tela non si cancella, sbiadisce: quanto in fretta (più alto, scie più corte). */
  scia?: number;
  /** Secondi in più oltre la durata, per finire quello che è partito. */
  coda?: number;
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

/* Fuochi d'artificio: razzi che salgono con la loro scia e scoppiano in forme
   diverse — peonie a due colori, crisantemi, salici d'oro, palme, anelli,
   girandole di scoppietti — con un lampo che illumina il cielo. Si apre con una
   salva e si chiude con il gran finale. Le scie le lascia la tela, che sbiadisce
   invece di cancellarsi (`scia`). */
type Scintilla = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Quanto frena l'aria, e quanto pesa: un salice frena poco e cade molto. */
  freno: number;
  peso: number;
  eta: number;
  dura: number;
  colore: string;
  /** Il colore a cui passa a metà vita. */
  poi?: string;
  spessore: number;
  /** Negli ultimi istanti brilla a intermittenza. */
  brilla?: boolean;
  /** Finendo, scoppia ancora: in poche scintille chiare o in un fiore piccolo. */
  fine?: 'crepita' | 'fiore';
};
type Razzo = { x: number; y: number; vx: number; vy: number; g: number; manca: number };
type Lampo = { x: number; y: number; r: number; vita: number; colore: string };
type Cielo = {
  p: Scintilla[];
  razzi: Razzo[];
  lampi: Lampo[];
  attesa: number;
  tempo: number;
  finale: boolean;
};

const COLORI_FUOCHI = ['#ffc93c', '#ff3d5a', '#19e6a0', '#3db8ff', '#ff4fc3', '#b26bff', '#ff8a1f'];
const ORO = '#ffc457';
/** Oltre, i telefoni meno recenti vanno a scatti. */
const MAX_SCINTILLE = 1900;
const uno = <T,>(v: readonly T[]) => v[Math.floor(Math.random() * v.length)];

/** Una direzione a caso su una sfera, vista di fronte: lo scoppio è pieno, non un cerchio. */
function direzione(): [number, number] {
  const z = caso(-1, 1);
  const a = caso(0, Math.PI * 2);
  const r = Math.sqrt(1 - z * z);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

/** Lo scoppio di un razzo in x, y: `R` è il raggio a cui arriva. */
function scoppia(s: Cielo, x: number, y: number, R: number) {
  const colore = uno(COLORI_FUOCHI);
  const altro = uno(COLORI_FUOCHI.filter((c) => c !== colore));
  const metti = (dx: number, dy: number, r: number, resto: Partial<Scintilla>) => {
    if (s.p.length >= MAX_SCINTILLE) return;
    const freno = resto.freno ?? 2.6;
    // con il freno dell'aria, la strada che fa è velocità / freno
    s.p.push({
      x,
      y,
      vx: dx * r * freno,
      vy: dy * r * freno,
      freno,
      peso: 45,
      eta: 0,
      dura: caso(1.1, 1.6),
      colore,
      spessore: 2.2,
      ...resto,
    });
  };
  const sfera = (n: number, r: number, resto: () => Partial<Scintilla>) => {
    for (let k = 0; k < n; k++) {
      const [dx, dy] = direzione();
      metti(dx, dy, r * caso(0.92, 1.05), resto());
    }
  };

  switch (
    uno(['peonia', 'peonia', 'crisantemo', 'salice', 'palma', 'anello', 'crepita', 'fiori'])
  ) {
    case 'peonia': // la corolla di un colore che vira, e un cuore dell'altro
      sfera(120, R, () => ({ poi: altro, brilla: true }));
      sfera(45, R * 0.45, () => ({ colore: altro, dura: caso(0.8, 1.2) }));
      break;
    case 'crisantemo': // raggi regolari e lunghi, con la punta che brilla
      for (let g = 0; g < 3; g++)
        for (let k = 0; k < 40; k++) {
          const a = ((k + g / 3) / 40) * Math.PI * 2;
          metti(Math.cos(a), Math.sin(a), R * (1.1 - g * 0.32), {
            colore: g === 1 ? '#fff4d0' : colore,
            brilla: true,
            dura: caso(1.3, 1.7),
          });
        }
      break;
    case 'salice': // oro che ricade in lunghe frange
      sfera(110, R * 0.95, () => ({
        colore: ORO,
        poi: '#ff8a1f',
        freno: 2,
        peso: 125,
        dura: caso(1.6, 2.3),
        spessore: 1.8,
        brilla: true,
      }));
      break;
    case 'palma': // pochi rami grossi, ognuno fatto di più scintille
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2 + caso(-0.12, 0.12);
        for (let q = 0; q < 9; q++)
          metti(Math.cos(a + caso(-0.05, 0.05)), Math.sin(a), R * (0.72 + q * 0.055), {
            colore: q > 6 ? '#ffe9a8' : ORO,
            peso: 90,
            spessore: 2,
            dura: caso(1.2, 1.7),
          });
      }
      sfera(40, R * 0.35, () => ({ dura: 0.9 }));
      break;
    case 'anello': {
      // un anello inclinato, come un pianeta, attorno a una sfera
      const incl = caso(0.25, 0.6);
      const gira = caso(-0.7, 0.7);
      for (let k = 0; k < 70; k++) {
        const a = (k / 70) * Math.PI * 2;
        const [u, v] = [Math.cos(a), Math.sin(a) * incl];
        metti(
          u * Math.cos(gira) - v * Math.sin(gira),
          u * Math.sin(gira) + v * Math.cos(gira),
          R * 1.2,
          { colore: altro, spessore: 2.6 },
        );
      }
      sfera(80, R * 0.6, () => ({ brilla: true }));
      break;
    }
    case 'crepita': // si apre e finisce in una pioggia di scoppietti bianchi
      sfera(80, R, () => ({ colore: ORO, dura: caso(0.7, 1.25), fine: 'crepita' }));
      break;
    default: // sette stelle che si allargano e sbocciano a loro volta
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 - Math.PI / 2;
        metti(Math.cos(a), Math.sin(a), R * 1.05, {
          colore: k % 2 ? altro : colore,
          spessore: 3.4,
          dura: 0.6,
          fine: 'fiore',
        });
      }
      sfera(40, R * 0.4, () => ({ colore: '#fff4d0', dura: 0.8 }));
  }
  s.lampi.push({ x, y, r: R * 1.7, vita: 1, colore });
}

const FUOCHI: Scena<Cielo> = {
  scia: 5.5,
  // l'ultimo razzo parte quando «non nasce più niente»: gli serve il tempo di
  // salire, aprirsi e spegnersi
  coda: 1.8,
  inizia: () => ({ p: [], razzi: [], lampi: [], attesa: 0, tempo: 0, finale: false }),
  passo: (ctx, s, dt, L, H, nasce) => {
    const lancia = (x: number, ritardo = 0) => {
      // il tempo di salita decide spinta e gravità: arriva in cima quasi fermo
      const sale = caso(0.6, 0.85);
      const h = H - caso(H * 0.14, H * 0.46);
      s.razzi.push({
        x,
        y: H + ritardo * H,
        vx: caso(-25, 25),
        vy: (-2 * h) / sale,
        g: (2 * h) / (sale * sale),
        manca: sale,
      });
    };
    const salva = (n: number) => {
      for (let k = 0; k < n; k++) lancia(L * (0.14 + (0.72 * (k + caso(0.2, 0.8))) / n), k * 0.03);
    };
    if (s.tempo === 0) salva(3);
    s.tempo += dt;
    s.attesa -= dt;
    if (nasce && s.attesa <= 0) {
      s.attesa = caso(0.16, 0.34);
      lancia(caso(L * 0.12, L * 0.88));
    }
    if (!nasce && !s.finale) {
      s.finale = true;
      salva(L > 700 ? 7 : 5);
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // il lampo dello scoppio: un alone che si spegne in un attimo
    s.lampi = s.lampi.filter((l) => {
      l.vita -= dt * 5;
      if (l.vita <= 0) return false;
      const alone = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
      alone.addColorStop(0, '#ffffff');
      alone.addColorStop(0.12, l.colore);
      alone.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = l.vita * 0.13;
      ctx.fillStyle = alone;
      ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      return true;
    });

    s.razzi = s.razzi.filter((q) => {
      const [px, py] = [q.x, q.y];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vy += q.g * dt;
      q.manca -= dt;
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      if (q.manca > 0) return true;
      scoppia(s, q.x, q.y, Math.min(L * 0.42, H * 0.3) * caso(0.75, 1.1));
      return false;
    });

    // quello che nasce qui dentro si aggiunge dopo, a giro finito
    const vive = s.p;
    s.p = [];
    const nate: Scintilla[] = [];
    for (const q of vive) {
      q.eta += dt;
      if (q.eta >= q.dura) {
        const n = q.fine === 'fiore' ? 26 : q.fine === 'crepita' ? 7 : 0;
        for (let k = 0; k < n && vive.length + nate.length < MAX_SCINTILLE; k++) {
          const [dx, dy] = direzione();
          const v = q.fine === 'fiore' ? Math.min(L, H) * 0.33 : caso(50, 190);
          nate.push({
            x: q.x,
            y: q.y,
            vx: dx * v,
            vy: dy * v,
            freno: 3,
            peso: 40,
            eta: 0,
            dura: q.fine === 'fiore' ? caso(0.7, 1) : caso(0.12, 0.3),
            colore: q.fine === 'fiore' ? q.colore : '#fff0b8',
            spessore: q.fine === 'fiore' ? 1.9 : 1.1,
            brilla: q.fine === 'fiore',
          });
        }
        continue;
      }
      const [px, py] = [q.x, q.y];
      const f = Math.exp(-q.freno * dt);
      q.vx *= f;
      q.vy = q.vy * f + q.peso * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      s.p.push(q);

      const resta = 1 - q.eta / q.dura;
      // a intermittenza quando sta per spegnersi
      if (q.brilla && resta < 0.45 && Math.random() < 0.45) continue;
      const luce = Math.min(1, resta * 1.8);
      ctx.strokeStyle = q.poi && resta < 0.55 ? q.poi : q.colore;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(q.x, q.y);
      // appena nata è incandescente: un alone largo sotto il tratto vivo
      if (resta > 0.7) {
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = q.spessore * 3.2;
        ctx.stroke();
      }
      ctx.globalAlpha = luce;
      ctx.lineWidth = q.spessore;
      ctx.stroke();
    }
    s.p.push(...nate);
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
