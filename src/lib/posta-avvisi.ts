import { prisma } from './db';
import { fuoriProduzione } from './ambiente';
import { avvisa } from './push';
import { linkPosta } from './posta-link';
import {
  PasswordRifiutata,
  postaNuova,
  CON_SERVER,
  type Casella,
} from './posta-casella';

/**
 * «Ti è arrivata un'email»: ogni minuto si guarda nelle caselle collegate e si
 * manda una notifica a chi ne ha di nuove.
 *
 * Solo in produzione: la copia di prova ha le stesse caselle, e avviserebbe
 * due volte.
 */

const INSIEME = 5;

async function controlla(c: Casella & { accessi: { userId: string; avvisi: boolean }[] }) {
  const chi = c.accessi.map((a) => a.userId);
  const avvisati = c.accessi.filter((a) => a.avvisi).map((a) => a.userId);
  try {
    const nuove = await postaNuova(c);
    if (avvisati.length === 0 || nuove.length === 0) return;
    const una = nuove.length === 1 ? nuove[0] : null;
    const daChi = (r: (typeof nuove)[number]) => r.da[0]?.nome || r.da[0]?.email || 'Sconosciuto';
    await avvisa(avvisati, {
      titolo: una ? daChi(una) : `${nuove.length} email nuove`,
      testo: una
        ? una.oggetto.slice(0, 200)
        : [...new Set(nuove.map(daChi))].slice(0, 4).join(', '),
      url: una
        ? linkPosta('/messaggio', { c: c.id, f: 'INBOX', u: una.uid })
        : linkPosta('', { c: c.id }),
      tag: una ? `posta-${c.id}-${una.uid}` : `posta-${c.id}`,
    });
  } catch (e) {
    // il server che non risponde si riprova fra un minuto; una password che non
    // va più invece ferma i controlli, e chi ha la casella lo deve sapere
    if (!(e instanceof PasswordRifiutata)) return;
    await avvisa(chi, {
      titolo: 'Posta scollegata',
      testo: `Il server non accetta più la password di ${c.email}: riscrivila in «Le mie email».`,
      url: '/posta/account',
      tag: `posta-errore-${c.id}`,
    });
  }
}

let inCorso = false;

export async function giroPosta() {
  if (inCorso) return;
  inCorso = true;
  try {
    const lettori = {
      leggere: true,
      user: { stato: { notIn: ['DISABILITATO' as const, 'RIFIUTATO' as const] } },
    };
    const caselle = await prisma.casellaPosta.findMany({
      where: {
        errore: null,
        passwordCifrata: { not: null },
        dominio: { imapHost: { not: '' } },
        accessi: { some: lettori },
      },
      include: { ...CON_SERVER, accessi: { where: lettori } },
    });
    for (let i = 0; i < caselle.length; i += INSIEME)
      await Promise.all(caselle.slice(i, i + INSIEME).map(controlla));
  } finally {
    inCorso = false;
  }
}

export function avviaAvvisiPosta() {
  if (fuoriProduzione) return;
  const g = globalThis as { zdAvvisiPosta?: true };
  if (g.zdAvvisiPosta) return;
  g.zdAvvisiPosta = true;
  setInterval(() => {
    giroPosta().catch((e) => console.error('[posta] avvisi:', (e as Error).message));
  }, 60_000).unref();
}
