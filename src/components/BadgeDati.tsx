'use client';

import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

/** Un segnaposto scritto nel testo: {nome}, {anno}, {nomeCompleto}… */
const DATO = /\{([a-zA-Z][a-zA-Z0-9_]*)\}/g;

/** Gli stili che decidono dove cade ogni lettera: il velo li copia dalla casella. */
const STILI = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'lineHeight',
  'letterSpacing',
  'wordSpacing',
  'textIndent',
  'tabSize',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
] as const;

/**
 * I segnaposto come badge: dentro la casella {nome} si legge come un'etichetta
 * «nome», così si vede subito cosa riempie l'app e cosa è testo.
 *
 * Il testo nella casella resta quello di sempre, con le graffe: è quello che
 * si salva. Ma lì è trasparente (restano cursore e selezione): lo disegna un
 * velo sopra, lettera per lettera nella stessa posizione, che sui segnaposto
 * mette il badge, solo contornato. Il velo non
 * si tocca (si scrive sotto) e segue la casella quando scorre. Un dato che
 * l'app non conosce si vede in giallo: è scritto male.
 *
 * Va messo subito dopo la casella, dentro un contenitore `relative`.
 */
export function BadgeDati({
  campo,
  testo,
  chiavi,
  riga = false,
}: {
  campo: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  testo: string;
  chiavi: readonly string[];
  /** Una casella di una riga (un <input>): il testo non va a capo. */
  riga?: boolean;
}) {
  const velo = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = campo.current;
    const v = velo.current;
    if (!el || !v) return;
    const allinea = () => {
      const cs = getComputedStyle(el);
      for (const k of STILI) v.style[k] = cs[k];
      // la larghezza senza la barra di scorrimento: le righe vanno a capo uguali
      const bordiX = parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
      v.style.left = `${el.offsetLeft}px`;
      v.style.top = `${el.offsetTop}px`;
      v.style.width = `${el.clientWidth + bordiX}px`;
      v.style.height = `${el.offsetHeight}px`;
      v.scrollTop = el.scrollTop;
      v.scrollLeft = el.scrollLeft;
    };
    const scorri = () => {
      v.scrollTop = el.scrollTop;
      v.scrollLeft = el.scrollLeft;
    };
    allinea();
    const ro = new ResizeObserver(allinea);
    ro.observe(el);
    el.addEventListener('scroll', scorri);
    // in una riga sola il testo scorre col cursore, senza evento di scroll
    el.addEventListener('keyup', scorri);
    el.addEventListener('select', scorri);
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', scorri);
      el.removeEventListener('keyup', scorri);
      el.removeEventListener('select', scorri);
    };
  }, [campo]);

  // Il testo lo disegna il velo: nella casella restano solo il cursore e la
  // selezione, così il badge può essere un contorno senza coprire niente. A
  // casella vuota no: si deve leggere il suo testo d'esempio.
  const vuoto = testo === '';
  useLayoutEffect(() => {
    const el = campo.current;
    const v = velo.current;
    if (!el || !v || vuoto) return;
    const colore = getComputedStyle(el).color;
    v.style.color = colore;
    el.style.color = 'transparent';
    el.style.setProperty('-webkit-text-fill-color', 'transparent');
    el.style.caretColor = colore;
    // anche nella selezione: lì il browser rimette il colore del testo
    el.classList.add('testo-velato');
    return () => {
      el.classList.remove('testo-velato');
      el.style.color = '';
      el.style.removeProperty('-webkit-text-fill-color');
      el.style.caretColor = '';
    };
  }, [campo, vuoto]);

  // dopo ogni battuta il testo può aver fatto scorrere la casella
  useLayoutEffect(() => {
    const el = campo.current;
    const v = velo.current;
    if (!el || !v) return;
    v.scrollTop = el.scrollTop;
    v.scrollLeft = el.scrollLeft;
  });

  const pezzi: React.ReactNode[] = [];
  let ultimo = 0;
  for (const m of testo.matchAll(DATO)) {
    const i = m.index ?? 0;
    if (i > ultimo) pezzi.push(testo.slice(ultimo, i));
    const noto = chiavi.includes(m[1]);
    pezzi.push(
      <span
        key={i}
        className={noto ? 'text-nvg' : 'text-danger'}
        title={noto ? undefined : 'Questo dato l’app non lo conosce'}
      >
        {/* le graffe restano, invisibili: tengono il posto e le lettere attorno
            non si spostano */}
        <span className="text-transparent">{'{'}</span>
        <span className="relative">
          {m[1]}
          {/* il contorno attorno alla sola parola, con lo stesso margine sopra,
              sotto e ai lati: disegnato sopra, non sposta niente */}
          <span
            className="absolute rounded-[0.3em] border"
            style={{
              inset: '-0.12em -0.28em',
              borderColor: `rgb(var(--c-${noto ? 'nvg' : 'danger'}) / .75)`,
            }}
          />
        </span>
        <span className="text-transparent">{'}'}</span>
      </span>,
    );
    ultimo = i + m[0].length;
  }
  if (ultimo < testo.length) pezzi.push(testo.slice(ultimo));

  return (
    <div
      ref={velo}
      aria-hidden
      className="pointer-events-none absolute overflow-hidden border-solid border-transparent"
      style={{
        whiteSpace: riga ? 'pre' : 'pre-wrap',
        overflowWrap: riga ? 'normal' : 'break-word',
        boxSizing: 'border-box',
      }}
    >
      {pezzi}
      {/* una riga vuota in fondo occupa posto anche qui */}
      {'\u200b'}
    </div>
  );
}

/**
 * Un badge si cancella tutto insieme: Backspace subito dopo un {dato}, o Canc
 * subito prima, lo toglie intero invece di una graffa per volta. Da chiamare
 * nell'onKeyDown della casella; dice se ha fatto qualcosa.
 */
export function cancellaDatoIntero(
  e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>,
  chiavi: readonly string[],
  setTesto: (v: string) => void,
) {
  if (e.key !== 'Backspace' && e.key !== 'Delete') return false;
  if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return false;
  const el = e.currentTarget;
  const da = el.selectionStart ?? 0;
  if (da !== el.selectionEnd) return false;
  const v = el.value;
  const m =
    e.key === 'Backspace'
      ? /\{([a-zA-Z][a-zA-Z0-9_]*)\}$/.exec(v.slice(0, da))
      : /^\{([a-zA-Z][a-zA-Z0-9_]*)\}/.exec(v.slice(da));
  if (!m || !chiavi.includes(m[1])) return false;
  e.preventDefault();
  const inizio = e.key === 'Backspace' ? da - m[0].length : da;
  setTesto(v.slice(0, inizio) + v.slice(inizio + m[0].length));
  requestAnimationFrame(() => el.setSelectionRange(inizio, inizio));
  return true;
}
