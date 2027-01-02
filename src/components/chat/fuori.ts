import type { MessaggioVisto } from '@/lib/chat-tipi';

/**
 * Un messaggio verso un'altra app, col foglio di condivisione del telefono.
 *
 * I file ci passano solo se il browser li ammette: foto, PDF, audio e testi sì,
 * gli archivi spesso no (Chrome ha un suo elenco). Allora il file si scarica, e
 * da lì si apre con l'app che serve.
 */
export type Esito = 'fatto' | 'copiato' | 'scaricato' | 'annullato' | { riprova: File };

const TIPI: Record<string, string> = {
  kml: 'application/vnd.google-earth.kml+xml',
  kmz: 'application/vnd.google-earth.kmz',
  gpx: 'application/gpx+xml',
};

export const linkPunto = (p: { lat: number; lng: number }) =>
  `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

function testoDi(m: MessaggioVisto): string {
  if (m.posizione) return `${m.posizione.lat.toFixed(5)}, ${m.posizione.lng.toFixed(5)}\n${linkPunto(m.posizione)}`;
  if (m.evento) return `${m.evento.titolo}, ${m.evento.quando}\n${window.location.origin}/calendario/${m.evento.id}`;
  return m.testo ?? m.gif ?? '';
}

export const siCondivide = (m: MessaggioVisto) => !m.eliminato && (!!m.file || !!testoDi(m));

function scarica(f: File) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

async function foglio(dati: ShareData): Promise<'fatto' | 'annullato' | 'tardi'> {
  try {
    await navigator.share(dati);
    return 'fatto';
  } catch (e) {
    const nome = e instanceof DOMException ? e.name : '';
    if (nome === 'AbortError') return 'annullato';
    // il tocco è scaduto mentre il file arrivava: ne serve un altro
    if (nome === 'NotAllowedError') return 'tardi';
    throw e;
  }
}

export async function condividi(m: MessaggioVisto, pronto?: File): Promise<Esito> {
  if (m.file) {
    let f = pronto;
    if (!f) {
      const r = await fetch(m.file.grezzo);
      if (!r.ok) throw new Error('Il file non si riesce a prendere.');
      const est = m.file.nome.split('.').pop()?.toLowerCase() ?? '';
      const tipo = TIPI[est] ?? m.file.tipo.split(';')[0];
      f = new File([await r.blob()], m.file.nome, { type: tipo });
    }
    const dati: ShareData = { files: [f], ...(m.testo ? { text: m.testo } : {}) };
    if (navigator.canShare?.({ files: [f] })) {
      const e = await foglio(dati);
      if (e !== 'tardi') return e;
      if (!pronto) return { riprova: f };
    }
    scarica(f);
    return 'scaricato';
  }
  const text = testoDi(m);
  if (typeof navigator.share === 'function') {
    const e = await foglio({ text });
    if (e !== 'tardi') return e;
  }
  await navigator.clipboard.writeText(text);
  return 'copiato';
}
