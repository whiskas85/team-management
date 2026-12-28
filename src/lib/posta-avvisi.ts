import { prisma } from './db';
import { fuoriProduzione } from './ambiente';
import { avvisa } from './push';
import { chiPuo } from './ruoli';
import { linkPosta } from './posta-link';
import { PasswordRifiutata, postaNuova, type Casella } from './posta-casella';

/**
 * «Ti è arrivata un'email»: ogni minuto si guarda nelle caselle collegate e si
 * manda una notifica a chi ne ha di nuove.
 *
 * Solo in produzione: la copia di prova ha le stesse caselle, e avviserebbe
 * due volte.
 */

const INSIEME = 5;

async function controlla(c: Casella) {
  try {
    const nuove = await postaNuova(c);
    if (!c.avvisi || nuove.length === 0) return;
    const una = nuove.length === 1 ? nuove[0] : null;
    const chi = (r: (typeof nuove)[number]) => r.da[0]?.nome || r.da[0]?.email || 'Sconosciuto';
    await avvisa([c.userId], {
      titolo: una ? chi(una) : `${nuove.length} email nuove`,
      testo: una
        ? una.oggetto.slice(0, 200)
        : [...new Set(nuove.map(chi))].slice(0, 4).join(', '),
      url: una
        ? linkPosta('/messaggio', { c: c.id, f: 'INBOX', u: una.uid })
        : linkPosta('', { c: c.id }),
      tag: una ? `posta-${c.id}-${una.uid}` : `posta-${c.id}`,
    });
  } catch (e) {
    // il server che non risponde si riprova fra un minuto; una password che non
    // va più invece ferma i controlli, e chi ha la casella lo deve sapere
    if (!(e instanceof PasswordRifiutata)) return;
    await avvisa([c.userId], {
      titolo: 'Posta scollegata',
      testo: `Il server non accetta più la password di ${c.email}: riscrivila dal profilo.`,
      url: '/profilo#posta',
      tag: `posta-errore-${c.id}`,
    });
  }
}

let inCorso = false;

export async function giroPosta() {
  if (inCorso) return;
  inCorso = true;
  try {
    const caselle = await prisma.casellaPosta.findMany({
      where: {
        errore: null,
        user: { stato: { notIn: ['DISABILITATO', 'RIFIUTATO'] }, ...chiPuo('posta.usa') },
      },
      include: { dominio: true },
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
