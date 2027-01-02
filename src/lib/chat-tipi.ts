import type { TipoChat, TipoMessaggioChat } from '@prisma/client';

/** Quello che della chat arriva al browser. Niente database qui dentro. */

export type PersonaChat = {
  id: string;
  /** Il nome da leggere: il callsign, o «Mario R.». Mai nome e cognome. */
  nome: string;
  iniziali: string;
  foto: boolean;
};

export type RigaChat = {
  id: string;
  tipo: TipoChat;
  nome: string;
  /** L'altra persona, nelle private. */
  persona: PersonaChat | null;
  /** «sab 9 gennaio», sotto il nome di un evento. */
  sotto: string | null;
  ultimo: { testo: string; chi: string | null; mio: boolean; quando: string } | null;
  ultimoIl: string;
  nonLetti: number;
  silenziata: boolean;
  archiviata: boolean;
};

export type MembroVisto = PersonaChat & {
  /** Non è ancora in squadra: nell'elenco sta nel suo gruppo. */
  nuovo: boolean;
  admin: boolean;
  /** Messo a mano: si può togliere. Gli altri ci sono per la regola. */
  aMano: boolean;
  collegato: boolean;
  /** Fin dove ha letto. */
  lettoIl: string | null;
  io: boolean;
};

export type Intesta = {
  id: string;
  tipo: TipoChat;
  nome: string;
  persona: PersonaChat | null;
  sotto: string | null;
  eventoId: string | null;
  membri: MembroVisto[];
  amministro: boolean;
  /** Si può aggiungere gente (mai nelle private). */
  aggiungo: boolean;
  silenziata: boolean;
  /** Fino a quando; nulla se per sempre, o se non è silenziata. */
  silenziataFino: string | null;
  /** Perché qui non si scrive più, o nulla se si può. */
  chiusa: string | null;
  fissato: { id: string; testo: string; chi: string | null } | null;
  /** C'è la chiave di GIPHY. */
  gif: boolean;
  /** Può fare un sondaggio per tutta la squadra, non solo per chi è qui. */
  sondaggiSquadra: boolean;
};

export type SondaggioVisto = {
  id: string;
  domanda: string;
  dettaglio: string | null;
  copertina: string | null;
  /** Nato in questa chat: vota chi c'è dentro. */
  diChat: boolean;
  scadeIl: string | null;
  /** Chi risponde può scrivere una risposta sua. */
  proposte: boolean;
  multipla: boolean;
  segreto: boolean;
  aperto: boolean;
  votanti: number;
  /** Non rivolto a chi guarda: lo vede ma non vota. */
  soloOsservo: boolean;
  miei: string[];
  opzioni: {
    id: string;
    testo: string;
    voti: number;
    vince: boolean;
    chi: string[] | null;
    proposta: string | null;
  }[];
};

/** La card piccola di un'attività, per chi la può vedere. */
export type EventoVisto = {
  id: string;
  titolo: string;
  quando: string;
  dove: string | null;
  mio: 'PRESENTE' | 'FORSE' | 'ASSENTE' | null;
  presenti: number;
  forse: number;
  /** Ancora da venire, e non annullata: si può rispondere. */
  aperto: boolean;
  annullato: boolean;
};

export type MessaggioVisto = {
  id: string;
  tipo: TipoMessaggioChat;
  autore: PersonaChat | null;
  mio: boolean;
  testo: string | null;
  creatoIl: string;
  modificato: boolean;
  eliminato: boolean;
  risposta: { id: string; chi: string | null; testo: string } | null;
  /** `grezzo`: il file e basta, da scaricare o passare a un'altra app. */
  file: { url: string; grezzo: string; nome: string; peso: number; tipo: string } | null;
  larghezza: number | null;
  altezza: number | null;
  durata: number | null;
  gif: string | null;
  sondaggio: SondaggioVisto | null;
  posizione: { lat: number; lng: number } | null;
  /** Nulla anche se c'è, per chi non la può vedere. */
  evento: EventoVisto | null;
  inoltrato: boolean;
  reazioni: { emoji: string; chi: string[]; mia: boolean }[];
};

export type PaginaMessaggi = { chat: Intesta; messaggi: MessaggioVisto[]; altri: boolean };

export type DocumentoChat = {
  id: string;
  titolo: string;
  href: string;
  peso: number;
  quando: string;
  chi: string | null;
  /** Sta fra gli allegati dell'attività. */
  evento: boolean;
};

export type FotoChat = { id: string; url: string };

/** La persona, toccandone il nome: quello che chi guarda può saperne. */
export type SchedaChat = PersonaChat & {
  collegato: boolean;
  nuovo: boolean;
  io: boolean;
  /** I recapiti, la frase, il banner e il profilo: solo fra compagni di squadra. */
  telefono: string | null;
  email: string | null;
  frase: string | null;
  profilo: string | null;
  copertina: string | null;
  /** Le chat in cui siamo tutti e due. Delle altre non si dice niente. */
  comuni: { id: string; tipo: TipoChat; nome: string; sotto: string | null }[];
};

export type GifTrovata = { id: string; url: string; anteprima: string; larghezza: number; altezza: number };

/** Per quanto si silenzia una chat. Senza ore: per sempre. */
export const SILENZI = [
  { chiave: '8ore', etichetta: '8 ore', ore: 8 },
  { chiave: 'settimana', etichetta: '1 settimana', ore: 24 * 7 },
  { chiave: 'sempre', etichetta: 'Sempre', ore: null },
] as const;

export const EMOJI_CHAT = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏'] as const;
/** A quante chat si inoltra in un colpo. */
export const MAX_INOLTRI = 5;
export const MAX_TESTO_CHAT = 4000;
