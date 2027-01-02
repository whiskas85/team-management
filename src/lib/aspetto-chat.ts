import { aHex, daHex, leggibile, mescola, tavolozza, TOKEN, type ModoTema, type TemaPersonale, type TemaSquadra } from './tema';

/**
 * L'aspetto di una chat: il disegno di sfondo, il suo colore, il tema.
 *
 * È di chi guarda, non della chat: gli altri vedono la loro. Ce n'è uno per
 * tutte (`User.aspettoChat`) e uno, se lo si vuole diverso, per la singola
 * (`MembroChat.aspetto`). I disegni stanno in `public/sfondi`: sono sagome nere
 * usate come maschera, così un file solo prende qualunque colore.
 */
export type Aspetto = {
  sfondo: string;
  /** Il colore dello sfondo; nullo, quello del tema. */
  colore: string | null;
  /** Chiara o scura; nullo, come il gestionale. */
  modo: ModoTema | null;
  /** Il colore dei messaggi e dei pulsanti; nullo, come il gestionale. */
  accento: string | null;
};

/** Il tema con cui il gestionale si vede adesso. */
export type TemaApp = TemaSquadra & { personale: TemaPersonale };

export const ASPETTO_PARTENZA: Aspetto = { sfondo: 'curve', colore: null, modo: null, accento: null };

export const SFONDI: Record<string, string> = {
  semplice: 'Tinta unita',
  sfumato: 'Sfumato',
  curve: 'Curve di livello',
  reticolo: 'Reticolo',
  mimetica: 'Mimetica',
  digitale: 'Mimetica digitale',
  equipaggiamento: 'Equipaggiamento',
  mirini: 'Mirini',
  radar: 'Radar',
  bussole: 'Bussole',
  gradi: 'Gradi',
  teschi: 'Teschi',
  bosco: 'Bosco',
  montagne: 'Montagne',
  notte: 'Cielo notturno',
  stelle: 'Stelle',
  esagoni: 'Esagoni',
  triangoli: 'Triangoli',
  rete: 'Rete',
  onde: 'Onde',
  righe: 'Righe',
  croci: 'Croci',
  pallini: 'Pallini',
};

/** Quello che arriva da fuori o dal database, se è un aspetto fatto bene. */
export function leggiAspetto(v: unknown): Aspetto | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (typeof a.sfondo !== 'string' || !Object.hasOwn(SFONDI, a.sfondo)) return null;
  const colore = (x: unknown) => {
    const rgb = typeof x === 'string' ? daHex(x) : null;
    return rgb && aHex(rgb);
  };
  return {
    sfondo: a.sfondo,
    colore: colore(a.colore),
    modo: a.modo === 'chiaro' || a.modo === 'scuro' ? a.modo : null,
    accento: colore(a.accento),
  };
}

/**
 * I colori veri. Il contrasto dei testi lo garantisce `tavolozza`, qualunque
 * colore si scelga; con un tema di accessibilità quei colori non si toccano, e
 * il disegno resta appena accennato.
 */
export function coloriChat(app: TemaApp, a: Aspetto) {
  const libero = app.personale === 'squadra';
  const t = tavolozza(
    libero ? { accento: a.accento ?? app.accento, modo: a.modo ?? app.modo } : app,
    app.personale,
  );
  const bg = daHex(t.colori.bg)!;
  const tinta = daHex((libero && a.colore) || t.colori.nvg)!;
  const fondo = libero && (a.colore || a.sfondo !== 'semplice') ? mescola(bg, tinta, t.scuro ? 0.12 : 0.06) : bg;
  return {
    variabili: {
      ...Object.fromEntries(TOKEN.map((k) => [`--c-${k}`, daHex(t.colori[k])!.join(' ')])),
      colorScheme: t.scuro ? 'dark' : 'light',
    } as Record<string, string>,
    fondo: aHex(fondo),
    segno: aHex(mescola(fondo, tinta, !libero ? 0.16 : t.scuro ? 0.17 : 0.2)),
    /** L'altro capo della sfumatura. */
    lontano: aHex(mescola(bg, tinta, !libero ? 0.16 : t.scuro ? 0.36 : 0.3)),
    /** Una scritta appoggiata direttamente sullo sfondo. */
    scritta: aHex(leggibile(daHex(t.colori.muted)!, fondo, 4.5)),
  };
}
