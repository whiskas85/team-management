import { inDemo } from './ambiente';
import figure from '../../prisma/demo-figure.json';

/**
 * Il portale demo (AMBIENTE=demo): chi arriva dal link entra con un
 * personaggio della squadra inventata e prova il gestionale da dentro.
 *
 * Tre regole:
 * - **niente esce**: le email fanno finta di partire, nessun collegamento con
 *   altre squadre o con i portali federali;
 * - **l'account non si tocca**: password, email, MFA, chiavi e app collegate
 *   sono di tutti i visitatori insieme, e cambiarle chiuderebbe fuori gli altri;
 * - **i personaggi tornano a posto**: a ogni accesso rapido si rimette il
 *   personaggio com'era (stato, ruoli, abilitato), anche se un altro visitatore
 *   l'ha disabilitato o gli ha tolto un ruolo. Ogni notte, poi, si azzera tutto.
 */

export type FiguraDemo = {
  email: string;
  etichetta: string;
  descrizione: string;
  nome: string;
  cognome: string;
  callsign: string | null;
  telefono: string;
  roles: string[];
  stato: 'SQUADRA' | 'NUOVO';
};

/** I personaggi dell'accesso rapido (prisma/demo-figure.json, li usa anche il seed). */
export const FIGURE_DEMO = figure as FiguraDemo[];

/**
 * Le azioni che nella demo nessuno ha, qualunque ruolo abbia: mandano qualcosa
 * fuori (posta, portali, altre squadre) o aprono porte (app collegate, siti).
 */
export const AZIONI_SPENTE_IN_DEMO = [
  'sistema.posta',
  'posta.usa',
  'sistema.app',
  'sistema.siti',
  'squadra.collegamenti',
  'tessere.portale',
  'assicurazioni.attiva',
];

/** I permessi di una persona, senza quelli che nella demo sono spenti. */
export function permessiInDemo(permessi: string[]) {
  if (!inDemo) return permessi;
  return permessi.filter((k) => !AZIONI_SPENTE_IN_DEMO.includes(k.split(':')[0]));
}

/** Il «no» per le cose dell'account, uguale ovunque. */
export const NO_IN_DEMO =
  'Nel portale demo non si può: l’account è condiviso con gli altri visitatori.';
