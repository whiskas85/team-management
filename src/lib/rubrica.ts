import { prisma } from './db';

/**
 * La rubrica delle email della squadra.
 *
 * Un indirizzo si scrive **solo qui**: regole dei certificati, inoltri dei
 * moduli, profilo, Responsabile safeguarding e mittente della posta puntano
 * alla voce. Cambiare l'indirizzo di una voce lo cambia ovunque, subito.
 */

export type VoceRubrica = { id: string; nome: string; email: string };

export const emailValida = (v: string) => /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(v);

/** «Saturn Gaming (info@…)», o solo l'indirizzo se la voce non ha un nome. */
export const etichettaVoce = (v: { nome: string; email: string }) =>
  v.nome ? `${v.nome} (${v.email})` : v.email;

export const leggiRubrica = (): Promise<VoceRubrica[]> =>
  prisma.indirizzoRubrica.findMany({
    orderBy: [{ nome: 'asc' }, { email: 'asc' }],
    select: { id: true, nome: true, email: true },
  });

/** Le voci scelte in un modulo (`SceltaIndirizzi`): solo quelle che esistono. */
export async function vociScelte(fd: FormData, campo: string): Promise<{ id: string }[]> {
  const ids = fd.getAll(campo).map(String).filter(Boolean);
  if (ids.length === 0) return [];
  return prisma.indirizzoRubrica.findMany({ where: { id: { in: ids } }, select: { id: true } });
}

export type Luogo = { dove: string; href: string };

/** Una voce con dove è collegata e dove l'indirizzo è ancora scritto a mano. */
export type VoceConUsi = VoceRubrica & {
  usi: Luogo[];
  /** Fuori dalla rubrica: testi e account. Da cambiare a mano. */
  aMano: (Luogo & { indirizzo: string })[];
};

/**
 * Dove un indirizzo può stare senza passare dalla rubrica: dentro i testi, che
 * nessuno riscrive al posto di chi li ha scritti, e negli account.
 */
async function scrittiAMano(): Promise<(Luogo & { testo: string })[]> {
  const [mail, modelli, metodi, documenti, sg, squadra, messaggi, imp, posta, figt, persone, esterne] =
    await Promise.all([
      prisma.emailCertificato.findMany({ select: { oggetto: true, testo: true } }),
      prisma.modelloIscrizione.findMany({
        select: {
          id: true,
          nome: true,
          descrizione: true,
          inoltroOggetto: true,
          inoltroTesto: true,
          intestazione: true,
          messaggioFine: true,
          causale: true,
          passi: { select: { testo: true } },
        },
      }),
      prisma.metodoPagamento.findMany({
        select: { nome: true, descrizione: true, istruzioni: true },
      }),
      prisma.documento.findMany({ 
        select: { slug: true, tipo: true, titolo: true, sottotitolo: true, testo: true },
      }),
      prisma.safeguarding.findFirst({ select: { modello: true, emailOggetto: true, emailTesto: true } }),
      prisma.miaSquadra.findFirst({ select: { descrizione: true } }),
      prisma.testoModello.findMany({
        select: { testo: true, modello: { select: { titolo: true } } },
      }),
      prisma.impostazioni.findFirst({ select: { infoPolizzaProva: true } }),
      prisma.casellaPosta.findMany({ select: { email: true } }),
      prisma.credenzialeFigt.findFirst({ select: { login: true } }),
      prisma.user.findMany({
        where: { email: { not: { endsWith: '.invalid' } } },
        select: { id: true, nome: true, cognome: true, callsign: true, email: true },
      }),
      prisma.squadraEsterna.findMany({
        select: { nome: true, email: true, contatti: { select: { email: true } } },
      }),
    ]);
  const unisci = (...t: (string | null | undefined)[]) => t.filter(Boolean).join('\n');
  return [
    ...mail.map((r) => ({
      dove: `Testo dell’email «${r.oggetto}»`,
      href: '/admin/certificati?scheda=mail',
      testo: unisci(r.oggetto, r.testo),
    })),
    ...modelli.map((m) => ({
      dove: `Testi del modulo «${m.nome}»`,
      href: `/admin/rinnovi/modelli/${m.id}`,
      testo: unisci(
        m.descrizione,
        m.inoltroOggetto,
        m.inoltroTesto,
        m.intestazione,
        m.messaggioFine,
        m.causale,
        ...m.passi.map((p) => p.testo),
      ),
    })),
    ...metodi.map((m) => ({
      dove: `Metodo di pagamento «${m.nome}»`,
      href: '/admin/metodi',
      testo: unisci(m.descrizione, m.istruzioni),
    })),
    ...documenti.map((d) => ({
      dove: `Documento «${d.titolo}»`,
      href: d.tipo === 'STATUTO' ? '/statuto' : `/regolamenti/${d.slug}`,
      testo: unisci(d.sottotitolo, d.testo),
    })),
    {
      dove: 'Testi del safeguarding',
      href: '/safeguarding',
      testo: unisci(sg?.modello, sg?.emailOggetto, sg?.emailTesto),
    },
    { dove: '«Chi siamo» della squadra', href: '/admin/squadra', testo: unisci(squadra?.descrizione) },
    ...messaggi.map((t) => ({
      dove: `Messaggio «${t.modello.titolo}»`,
      href: '/admin/messaggi',
      testo: t.testo,
    })),
    { dove: 'Info polizza', href: '/admin/info-polizza', testo: unisci(imp?.infoPolizzaProva) },
    {
      dove: 'Account email della squadra (si cambia con la sua password)',
      href: '/admin/posta',
      testo: unisci(...posta.map((c) => c.email)),
    },
    { dove: 'Accesso al portale FIGT', href: '/admin/squadra#collegamenti', testo: unisci(figt?.login) },
    ...persone.map((p) => ({
      dove: `Account di ${p.callsign || `${p.nome} ${p.cognome}`}`,
      href: `/admin/operatori/${p.id}`,
      testo: p.email,
    })),
    ...esterne.map((e) => ({
      dove: `Squadra esterna «${e.nome}»`,
      href: '/admin/squadre',
      testo: unisci(e.email, ...e.contatti.map((c) => c.email)),
    })),
  ].filter((l) => l.testo.includes('@'));
}

/** L'indirizzo compare nel testo, e non come pezzo di uno più lungo. */
export function contiene(testo: string, email: string) {
  const t = testo.toLowerCase();
  for (let i = t.indexOf(email); i >= 0; i = t.indexOf(email, i + 1)) {
    const prima = t[i - 1] ?? ' ';
    const dopo = t.slice(i + email.length, i + email.length + 2);
    if (!/[a-z0-9._%+-]/.test(prima) && !/^([a-z0-9-]|\.[a-z0-9])/.test(dopo)) return true;
  }
  return false;
}

export async function rubricaConUsi(): Promise<VoceConUsi[]> {
  const modello = { select: { id: true, nome: true } };
  const [voci, testi] = await Promise.all([
    prisma.indirizzoRubrica.findMany({
      orderBy: [{ nome: 'asc' }, { email: 'asc' }],
      include: {
        squadra: { select: { id: true } },
        safeguarding: { select: { id: true } },
        posta: { select: { id: true } },
        certificati: { select: { oggetto: true } },
        inoltriA: modello,
        inoltriCc: modello,
        inoltriCcn: modello,
      },
    }),
    scrittiAMano(),
  ]);
  return voci.map((v) => {
    const moduli = new Map([...v.inoltriA, ...v.inoltriCc, ...v.inoltriCcn].map((m) => [m.id, m.nome]));
    return {
      id: v.id,
      nome: v.nome,
      email: v.email,
      usi: [
        ...(v.squadra.length ? [{ dove: 'Email della squadra', href: '/admin/squadra' }] : []),
        ...(v.safeguarding.length
          ? [{ dove: 'Responsabile safeguarding', href: '/safeguarding' }]
          : []),
        ...(v.posta.length ? [{ dove: 'Mittente delle email', href: '/admin/posta' }] : []),
        ...v.certificati.map((r) => ({
          dove: `Email dei certificati «${r.oggetto}»`,
          href: '/admin/certificati?scheda=mail',
        })),
        ...[...moduli].map(([id, nome]) => ({
          dove: `Inoltro del modulo «${nome}»`,
          href: `/admin/rinnovi/modelli/${id}`,
        })),
      ],
      aMano: [v.email, ...v.precedenti].flatMap((indirizzo) =>
        testi
          .filter((t) => contiene(t.testo, indirizzo))
          .map(({ dove, href }) => ({ dove, href, indirizzo })),
      ),
    };
  });
}
