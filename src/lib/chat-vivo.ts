/**
 * Le chat in diretta: chi è collegato adesso, e come glielo si dice.
 *
 * Ogni scheda aperta tiene una connessione sola (`/api/chat/vivo`, Server-Sent
 * Events) e da lì riceve avvisi **senza contenuto**: «c'è un messaggio nuovo in
 * questa chat», mai il messaggio. Quello si chiede poi all'indirizzo di
 * sempre, che ricontrolla chi è e cosa può vedere.
 *
 * Sta tutto in memoria perché il gestionale è un processo solo. `globalThis` e
 * non una variabile del modulo: Next impacchetta le rotte e le azioni
 * separate, e ognuna avrebbe la sua copia — chi scrive e chi ascolta non si
 * incontrerebbero mai.
 */

export type Novita =
  /** Un messaggio nato, cambiato o tolto. */
  | { tipo: 'messaggio'; chatId: string; id: string; nuovo?: boolean }
  /** È cambiata la chat: i membri, il nome, il messaggio in cima. */
  | { tipo: 'chat'; chatId: string }
  | { tipo: 'letto'; chatId: string; userId: string; fino: string }
  | { tipo: 'scrive'; chatId: string; userId: string; nome: string; cosa: 'scrive' | 'registra' }
  /** Qualcuno si è collegato o è andato via. */
  | { tipo: 'presenza' };

type Ascolto = (n: Novita) => void;
type Stato = {
  ascolti: Map<string, Set<Ascolto>>;
  /** La chat che ognuno ha davanti adesso: lì la notifica non serve. */
  davanti: Map<string, { chatId: string; fino: number }>;
};

const g = globalThis as unknown as { __chatVivo?: Stato };
const stato: Stato = (g.__chatVivo ??= { ascolti: new Map(), davanti: new Map() });

export function ascolta(userId: string, f: Ascolto): () => void {
  const primo = !stato.ascolti.has(userId);
  const suoi = stato.ascolti.get(userId) ?? new Set<Ascolto>();
  suoi.add(f);
  stato.ascolti.set(userId, suoi);
  if (primo) dilloATutti({ tipo: 'presenza' });
  return () => {
    suoi.delete(f);
    if (suoi.size > 0 || stato.ascolti.get(userId) !== suoi) return;
    stato.ascolti.delete(userId);
    stato.davanti.delete(userId);
    dilloATutti({ tipo: 'presenza' });
  };
}

export function dillo(userIds: Iterable<string>, n: Novita) {
  for (const id of new Set(userIds)) {
    for (const f of stato.ascolti.get(id) ?? []) f(n);
  }
}

function dilloATutti(n: Novita) {
  dillo([...stato.ascolti.keys()], n);
}

export const collegato = (userId: string) => stato.ascolti.has(userId);

/** «Ho questa chat davanti»: lo ripete la pagina finché è vero. */
export function segnaDavanti(userId: string, chatId: string, davanti: boolean) {
  if (davanti) stato.davanti.set(userId, { chatId, fino: Date.now() + 40_000 });
  // «non più» vale per quella chat: intanto se ne può essere aperta un'altra
  else if (stato.davanti.get(userId)?.chatId === chatId) stato.davanti.delete(userId);
}

export function haDavanti(userId: string, chatId: string) {
  const d = stato.davanti.get(userId);
  return !!d && d.chatId === chatId && d.fino > Date.now();
}
