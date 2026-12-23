'use server';

import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { etichettaStato, vedeAttivitaSquadra, isContatto } from '@/lib/domain';
import { paginaPersona } from '@/lib/pagina-persona';

export type SchedaRapida = {
  id: string;
  nome: string;
  cognome: string;
  callsign: string | null;
  frase: string | null;
  foto: boolean;
  stato: string;
  ruoli: { id: string; nome: string; tono: string }[];
  /** I recapiti, solo se chi guarda li può vedere. */
  telefono: string | null;
  email: string | null;
  contatti: boolean;
  /** La scheda completa, se chi guarda la può aprire. */
  link: string | null;
};

/**
 * La scheda rapida di una persona: quello che si apre passando sopra a un nome
 * o toccandone l'avatar (components/Persona).
 *
 * I recapiti seguono le regole della scheda completa: fra chi è in squadra si
 * vedono, i nuovi solo per chi li segue, chi gestisce le persone vede tutti.
 * Negli altri casi la scheda dice chi è, senza telefono né email.
 */
export async function schedaRapida(id: string): Promise<SchedaRapida | null> {
  const me = await getCurrentUser();
  if (!me || typeof id !== 'string') return null;
  const u = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      cognome: true,
      callsign: true,
      frase: true,
      fotoPath: true,
      stato: true,
      telefono: true,
      email: true,
      ruoli: { select: { id: true, nome: true, tono: true }, orderBy: { ordine: 'asc' } },
    },
  });
  if (!u) return null;

  const contatti =
    u.id === me.id ||
    puo(me, 'persone.vedi') ||
    (isContatto(u.stato)
      ? puo(me, 'nuovi.vedi')
      : vedeAttivitaSquadra(me.stato) && vedeAttivitaSquadra(u.stato));

  // un nuovo, per chi non lo segue, è «Nome C.»: come nei loro elenchi
  const riservato = !contatti && isContatto(u.stato);
  return {
    id: u.id,
    nome: u.nome,
    cognome: riservato ? `${u.cognome.slice(0, 1)}.` : u.cognome,
    callsign: u.callsign,
    frase: u.frase,
    foto: !!u.fotoPath,
    stato: etichettaStato[u.stato],
    ruoli: u.ruoli,
    telefono: contatti ? u.telefono : null,
    email: contatti ? u.email : null,
    contatti,
    link: paginaPersona(me, u) ?? null,
  };
}
