'use server';

import { togliFileChat } from '@/lib/chat';
import { rivediDisponibilita } from '@/actions/eventi';
import { inDemo } from '@/lib/ambiente';
import { NO_IN_DEMO } from '@/lib/demo';
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Prisma } from '@prisma/client';
import { puo } from '@/lib/permessi';
import { prisma } from '@/lib/db';
import { getCurrentUser, hashPassword, requireUser, verifyPassword } from '@/lib/auth';
import { cookies } from 'next/headers';
import { COOKIE_MODO } from '@/lib/tema';
import { isContatto } from '@/lib/domain';
import { CALLSIGN_PRESO, callsignOccupato } from '@/lib/callsign';
import { perWhatsapp } from '@/lib/telefono';
import { VERSIONE_PRIVACY } from '@/lib/gdpr';
import { eTemaPersonale } from '@/lib/tema';
import { collegaTessera } from './figt';
import { data, enumVal, str, strOpt, bool, type StatoForm } from '@/lib/form';

const STATI = [
  'NUOVO',
  'ATTESA_COMPILAZIONE',
  'ATTESA_ACCETTAZIONE',
  'SQUADRA',
  'RIFIUTATO',
  'SOSPESO',
  'DISABILITATO',
] as const;

function aggiorna(userId?: string) {
  revalidatePath('/profilo');
  revalidatePath('/admin/operatori');
  revalidatePath('/admin/nuovi');
  if (userId) revalidatePath(`/admin/operatori/${userId}`);
}

/**
 * Quanti amministratori "veri" resterebbero togliendo di mezzo questi.
 *
 * Veri perché quello creato all'avvio non conta: esiste solo finché non ce n'è
 * uno in carne e ossa. Serve a non restare mai senza: per togliere un admin
 * bisogna prima averne un altro.
 */
async function adminRestanti(esclusi: string[]) {
  return prisma.user.count({
    where: {
      ruoli: { some: { chiave: 'ADMIN' } },
      creatoDalSeed: false,
      stato: { not: 'DISABILITATO' },
      id: { notIn: esclusi },
    },
  });
}

/**
 * L'admin di partenza ha finito il suo lavoro appena ne compare uno vero.
 *
 * Si chiama dopo ogni promozione, così sparisce subito invece di aspettare il
 * riavvio: è un account con una password di default, meno resta in giro meglio è.
 */
async function congedaAdminIniziale() {
  const veri = await prisma.user.count({
    where: { ruoli: { some: { chiave: 'ADMIN' } }, creatoDalSeed: false },
  });
  if (veri === 0) return;

  await prisma.user.deleteMany({
    where: { creatoDalSeed: true, ruoli: { some: { chiave: 'ADMIN' } } },
  });
}

/** Legge le checkbox dei ruoli (name="ruoli", più valori: gli id) e tiene quelli che esistono. */
async function leggiRuoli(fd: FormData) {
  const ids = fd.getAll('ruoli').map((v) => v.toString());
  if (ids.length === 0) return [];
  return prisma.ruolo.findMany({
    where: { id: { in: ids } },
    select: { id: true, chiave: true, nome: true, permessi: true },
  });
}

/**
 * Un ruolo che dà più poteri di quelli che si hanno non lo si può dare: chi
 * assegna i ruoli senza essere Admin si fermerebbe da solo un gradino più su.
 * Torna il nome del primo ruolo troppo forte, o nulla.
 */
function troppoForte(
  me: { ruoli: { chiave: string | null }[]; permessi: readonly string[] },
  ruoli: { chiave: string | null; nome: string; permessi: string[] }[],
) {
  if (conAdmin(me.ruoli)) return null;
  const miei = new Set(me.permessi);
  return ruoli.find((r) => r.chiave === 'ADMIN' || r.permessi.some((k) => !miei.has(k)))?.nome ?? null;
}

const conAdmin = (ruoli: { chiave: string | null }[]) => ruoli.some((r) => r.chiave === 'ADMIN');

/** Ognuno aggiorna la propria anagrafica; l'admin può farlo per chiunque. */
export async function aggiornaProfilo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const target = str(fd, 'userId');
  const userId = target && puo(me, 'persone.modifica') ? target : me.id;

  // La scheda è divisa in più sezioni, ognuna con il suo modulo: si aggiornano
  // solo i campi che sono stati davvero inviati, altrimenti salvare i recapiti
  // azzererebbe l'anagrafica e viceversa.
  const cambi: Prisma.UserUpdateInput = {};
  const testo = (campo: 'callsign' | 'frase' | 'telefono' | 'luogoNascita' | 'indirizzo' | 'citta' | 'cap' | 'emergenzaNome' | 'emergenzaTel' | 'gruppoSanguigno' | 'allergie') => {
    if (fd.has(campo)) cambi[campo] = strOpt(fd, campo);
  };

  if (fd.has('nome') || fd.has('cognome')) {
    const nome = str(fd, 'nome');
    const cognome = str(fd, 'cognome');
    if (!nome || !cognome) return { errore: 'Nome e cognome sono obbligatori.' };
    cambi.nome = nome;
    cambi.cognome = cognome;
  }

  // il callsign serve anche ad accedere: due uguali renderebbero ambiguo il
  // login, quindi si rifiuta il doppione invece di scoprirlo dopo
  if (fd.has('callsign')) {
    const cs = strOpt(fd, 'callsign');
    if (cs) {
      const preso = await callsignOccupato(cs, userId);
      if (preso) return { errore: CALLSIGN_PRESO(cs, preso) };
    }
  }

  (['callsign', 'frase', 'telefono', 'luogoNascita', 'indirizzo', 'citta', 'cap', 'emergenzaNome', 'emergenzaTel', 'gruppoSanguigno', 'allergie'] as const).forEach(testo);

  if (fd.has('dataNascita')) cambi.dataNascita = data(fd, 'dataNascita');
  if (fd.has('codiceFiscale')) cambi.codiceFiscale = strOpt(fd, 'codiceFiscale')?.toUpperCase() ?? null;
  if (fd.has('provincia')) cambi.provincia = strOpt(fd, 'provincia')?.toUpperCase() ?? null;

  if (Object.keys(cambi).length === 0) return { errore: 'Non c’è niente da salvare.' };

  await prisma.user.update({ where: { id: userId }, data: cambi });

  aggiorna(userId);
  return { ok: 'Dati aggiornati.' };
}

export async function cambiaPassword(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  // nel portale demo l'account è di tutti i visitatori: non si tocca
  if (inDemo) return { errore: NO_IN_DEMO };
  const me = await requireUser();
  const attuale = str(fd, 'attuale');
  const nuova = str(fd, 'nuova');
  const conferma = str(fd, 'conferma');

  if (nuova.length < 8) return { errore: 'La nuova password deve avere almeno 8 caratteri.' };
  if (nuova !== conferma) return { errore: 'Le due password non coincidono.' };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });

  /*
   * Chi è già davanti al cambio obbligatorio non deve ridire la password di
   * prima — e spesso non la sa nemmeno.
   *
   * Da quando l'accesso si consegna con un link monouso, quella password
   * l'ha generata il gestionale e non l'ha mai vista nessuno: chiederla qui
   * vorrebbe dire lasciare la persona chiusa fuori proprio mentre sta
   * facendo l'unica cosa che le abbiamo chiesto. La sessione è già aperta, e
   * l'ha aperta o chi conosceva la password provvisoria o chi aveva in mano
   * il link: la prova di identità è già stata data.
   *
   * Fuori dal cambio obbligatorio — dal proprio profilo — la vecchia password
   * resta obbligatoria: lì serve a proteggere da chi trova il telefono
   * sbloccato di qualcun altro.
   */
  if (!user.deveCambiarePassword && !(await verifyPassword(attuale, user.passwordHash))) {
    return { errore: 'Password attuale errata.' };
  }

  await prisma.user.update({
    where: { id: me.id },
    data: { passwordHash: await hashPassword(nuova), deveCambiarePassword: false },
  });

  // dal cambio obbligatorio si entra nell'applicazione: restare fermi sulla
  // pagina dopo aver fatto quello che chiedeva sarebbe un vicolo cieco. Dal
  // profilo invece non si va da nessuna parte, e il campo non viene mandato
  const ritorno = strOpt(fd, 'ritorno');
  if (ritorno?.startsWith('/')) redirect(ritorno);

  return { ok: 'Password aggiornata.' };
}

/** Creazione manuale di un operatore da parte dell'admin. */
export async function creaOperatore(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  /*
   * L'admin crea chiunque. Chi segue i nuovi — amministrazione, segreteria —
   * crea soltanto **un nuovo da un contatto**: è il passo che fa dopo averlo
   * chiamato, e fermarlo lì vorrebbe dire aspettare l'admin per ogni
   * telefonata andata bene. Niente ruoli e niente squadra: quelli restano
   * dell'admin.
   */
  const daContatto = !!strOpt(fd, 'contattoId');
  const soloNuovo = !puo(me, 'persone.crea');
  if (soloNuovo && !(daContatto && puo(me, 'nuovi.vedi'))) {
    return { errore: 'Non puoi creare operatori.' };
  }

  const email = str(fd, 'email').toLowerCase();
  const nome = str(fd, 'nome');
  const cognome = str(fd, 'cognome');
  // Da un contatto la password la genera il gestionale: si consegna col
  // messaggio di benvenuto, e al primo accesso se ne sceglie una sua
  const password = daContatto ? generaPassword() : str(fd, 'password');
  const telefono = str(fd, 'telefono');
  const luogoNascita = str(fd, 'luogoNascita');
  const dataNascita = data(fd, 'dataNascita');

  if (!email || !nome) return { errore: 'Email e nome sono obbligatori.' };
  if (!cognome && !daContatto) return { errore: 'Il cognome è obbligatorio.' };
  if (password.length < 8) return { errore: 'La password provvisoria richiede almeno 8 caratteri.' };

  // Telefono, data e luogo di nascita si chiedono qui e non dopo: sono i dati
  // che servono per il tesseramento e per la polizza, e recuperarli a mesi di
  // distanza vuol dire rincorrere qualcuno che intanto ha smesso di rispondere.
  // Chi si registra da solo li compila nel modulo d'iscrizione; chi viene
  // inserito a mano non passa di lì, e senza questo controllo resterebbe una
  // scheda a metà.
  //
  // Da un contatto invece si parte con quello che si sa: quello che manca lo
  // chiede il gestionale a lui, al primo accesso (vedi /completa-profilo).
  if (!daContatto) {
    if (!telefono) return { errore: 'Il telefono è obbligatorio.' };
    if (!dataNascita) return { errore: 'La data di nascita è obbligatoria.' };
    if (!luogoNascita) return { errore: 'Il luogo di nascita è obbligatorio.' };
  }
  if (dataNascita && dataNascita > new Date()) return { errore: 'La data di nascita è nel futuro.' };
  if (await prisma.user.findUnique({ where: { email } })) {
    return { errore: 'Esiste già un account con questa email.' };
  }

  const callsign = strOpt(fd, 'callsign');
  if (callsign) {
    const preso = await callsignOccupato(callsign);
    if (preso) return { errore: CALLSIGN_PRESO(callsign, preso) };
  }

  // dal contatto nasce sempre un nuovo, senza incarichi: il modulo non chiede
  // né stato né ruoli, e il predefinito dell'admin («in squadra») qui è sbagliato
  const stato = soloNuovo || daContatto ? 'NUOVO' : enumVal(fd, 'stato', STATI, 'SQUADRA');
  // i ruoli li dà solo chi può darli; in squadra senza ruoli si è atleti
  let ruoli = soloNuovo || daContatto || !puo(me, 'persone.ruoli') ? [] : await leggiRuoli(fd);
  if (stato === 'SQUADRA' && ruoli.length === 0) {
    ruoli = await prisma.ruolo.findMany({
      where: { chiave: 'ATLETA' },
      select: { id: true, chiave: true, nome: true, permessi: true },
    });
  }

  const creato = await prisma.user.create({
    data: {
      email,
      nome,
      cognome,
      passwordHash: await hashPassword(password),
      // generata da noi: al primo accesso se ne sceglie una sua
      deveCambiarePassword: daContatto,
      callsign,
      telefono: telefono || null,
      dataNascita,
      luogoNascita: luogoNascita || null,
      ruoli: { connect: ruoli.map((r) => ({ id: r.id })) },
      stato,
    },
  });

  if (conAdmin(ruoli)) await congedaAdminIniziale();

  /*
   * Se la persona nasce **da una tessera**, la tessera le si attacca subito.
   *
   * È tutto lo scopo del gesto: dal portale federale torna un nome che nel
   * gestionale non c'è, e prima bisognava crearlo di là, tornare di qua e
   * cercarlo nella colonna per abbinarlo — tre passaggi in cui si sbaglia
   * persona. Creare e abbinare sono la stessa cosa, e adesso sono un gesto
   * solo.
   *
   * Se l'abbinamento non riesce la persona resta creata: è il pezzo che costa
   * di più rifare, e la tessera si riattacca a mano dalla stessa pagina.
   */
  /*
   * Se nasce **da un contatto**, il contatto ha finito il suo lavoro: la
   * persona adesso è un nuovo, con il suo percorso, e la riga fra i contatti
   * da chiamare non deve restare lì a farla chiamare una seconda volta. La
   * nota della telefonata la si ricopia nella scheda, se serve: il contatto
   * era un appunto, la scheda è la persona.
   */
  const contattoId = strOpt(fd, 'contattoId');
  if (contattoId) {
    await prisma.contatto.delete({ where: { id: contattoId } }).catch(() => null);
    revalidatePath('/admin/contatti');

    // Il benvenuto: come entrare, la password e le istruzioni di base, in un
    // messaggio da copiare e mandargli. Il link lo fa entrare senza scrivere
    // niente; la password serve se il link scade o entra da un altro telefono.
    const { creaGettone } = await import('@/lib/gettoni');
    const { headers } = await import('next/headers');
    const h = await headers();
    const host = h.get('x-forwarded-host') ?? h.get('host');
    const protocollo = h.get('x-forwarded-proto') ?? 'http';
    const gettone = await creaGettone(creato.id, me.id);
    aggiorna();
    return {
      ok: `${nome} è fra i nuovi. Mandagli il messaggio di benvenuto: dentro c’è tutto.`,
      credenziali: {
        utente: callsign || email,
        password,
        link: host ? `${protocollo}://${host}/accesso/${gettone}` : undefined,
        telefono: perWhatsapp(telefono) ?? undefined,
        userId: creato.id,
        benvenuto: { nome },
      },
    };
  }

  const tessera = strOpt(fd, 'tesseraNumero');
  if (tessera) {
    const esito = await collegaTessera(tessera, creato.id);
    if (esito.errore) {
      aggiorna();
      return {
        ok: `${nome} ${cognome} è stato creato, ma la tessera non si è agganciata: ${esito.errore} Riprova dalla pagina delle tessere.`,
      };
    }
    aggiorna();
    return {
      ok: `${nome} ${cognome} è in squadra con la tessera ${tessera}. Comunicagli la password provvisoria.`,
    };
  }

  aggiorna();
  return { ok: `${nome} ${cognome} è stato creato. Comunicagli la password provvisoria.` };
}

/**
 * Assegna (o toglie) un ruolo a più operatori in un colpo solo.
 *
 * Serve quando si ricompone la squadra: aprire venti schede per dare "Atleta"
 * a venti persone è il modo più veloce per sbagliarne una. Il ruolo si somma a
 * quelli che ognuno ha già, non li sostituisce.
 */
export async function assegnaRuolo(
  userIds: string[],
  ruoloId: string,
  togli = false,
): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'persone.ruoli')) return { errore: 'Non puoi cambiare i ruoli.' };
  if (userIds.length === 0) return { errore: 'Non hai selezionato nessuno.' };
  const r = await prisma.ruolo.findUnique({
    where: { id: ruoloId },
    select: { chiave: true, nome: true, permessi: true },
  });
  if (!r) return { errore: 'Ruolo non valido.' };
  if (!togli && r.chiave !== 'ADMIN' && troppoForte(me, [r])) {
    return { errore: `«${r.nome}» dà poteri che tu non hai: lo assegna un Admin.` };
  }
  const ruolo = r.chiave;
  // dare o togliere Admin lo fa solo un Admin
  if (ruolo === 'ADMIN' && !conAdmin(me.ruoli)) {
    return { errore: 'Il ruolo Admin lo dà e lo toglie solo un Admin.' };
  }

  // togliersi da soli l'accesso da admin è il modo più rapido per chiudersi
  // fuori: lo stesso vincolo c'è già sulla scheda del singolo
  if (togli && ruolo === 'ADMIN' && userIds.includes(me.id)) {
    return { errore: 'Non puoi togliere a te stesso i permessi di admin.' };
  }
  if (togli && ruolo === 'ADMIN' && (await adminRestanti(userIds)) === 0) {
    return {
      errore: 'Resterebbe senza amministratori: nominane un altro prima di togliere questi.',
    };
  }

  const utenti = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, ruoli: { select: { id: true } } },
  });

  // dando il ruolo cambiano quelli che non ce l'hanno, togliendolo quelli che sì
  const cambiati = utenti.filter((u) => u.ruoli.some((x) => x.id === ruoloId) === togli);
  if (cambiati.length === 0) {
    return {
      ok: togli
        ? 'Nessuno dei selezionati aveva quel ruolo.'
        : 'Ce l’avevano già tutti: non ho cambiato niente.',
    };
  }

  await prisma.$transaction(
    cambiati.map((u) =>
      prisma.user.update({
        where: { id: u.id },
        data: {
          ruoli: togli ? { disconnect: { id: ruoloId } } : { connect: { id: ruoloId } },
        },
      }),
    ),
  );

  if (!togli && ruolo === 'ADMIN') await congedaAdminIniziale();

  aggiorna();
  const quanti = cambiati.length === 1 ? '1 operatore' : `${cambiati.length} operatori`;
  return { ok: togli ? `Ruolo tolto a ${quanti}.` : `Ruolo dato a ${quanti}.` };
}

/** Ruoli e stato dell'operatore. */
export async function aggiornaAccesso(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'persone.ruoli')) return { errore: 'Non puoi modificare ruoli e stati.' };

  const userId = str(fd, 'userId');
  const ruoli = await leggiRuoli(fd);
  const stato = enumVal(fd, 'stato', STATI, 'SQUADRA');

  // dare o togliere Admin lo fa solo un Admin: è la chiave di tutto
  const prima = await prisma.user.findUnique({
    where: { id: userId },
    select: { ruoli: { select: { id: true, chiave: true } } },
  });
  if (conAdmin(ruoli) !== conAdmin(prima?.ruoli ?? []) && !conAdmin(me.ruoli)) {
    return { errore: 'Il ruolo Admin lo dà e lo toglie solo un Admin.' };
  }
  const nuovi = ruoli.filter((r) => !prima?.ruoli.some((p) => p.id === r.id));
  const forte = troppoForte(me, nuovi.filter((r) => r.chiave !== 'ADMIN'));
  if (forte) return { errore: `«${forte}» dà poteri che tu non hai: lo assegna un Admin.` };

  if (userId === me.id && conAdmin(me.ruoli) && !conAdmin(ruoli)) {
    return { errore: 'Non puoi togliere a te stesso i permessi di admin.' };
  }
  if (userId === me.id && stato !== 'SQUADRA') {
    return { errore: 'Non puoi cambiare lo stato del tuo stesso account.' };
  }

  // togliendo l'ultimo admin il gestionale resterebbe senza nessuno che possa
  // rimetterlo: prima se ne nomina un altro, poi si toglie questo
  const perdeAdmin = !conAdmin(ruoli) || stato === 'DISABILITATO';
  if (perdeAdmin && (await adminRestanti([userId])) === 0) {
    return {
      errore:
        'Resterebbe senza amministratori: dai prima il ruolo di admin a qualcun altro, poi torna qui.',
    };
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      ruoli: { set: ruoli.map((r) => ({ id: r.id })) },
      stato,
      disabledAt: stato === 'DISABILITATO' ? new Date() : null,
    },
  });

  // se questo è il primo admin vero, quello di partenza può andarsene
  if (conAdmin(ruoli)) await congedaAdminIniziale();
  // rimesso in squadra a mano, le sue disponibilità tornano in vista
  await rivediDisponibilita();

  aggiorna(userId);
  return { ok: 'Ruoli e stato aggiornati.' };
}

/**
 * Alfabeto senza caratteri che si confondono a voce o a occhio: niente 0/O,
 * 1/l/I, 5/S. La password si detta al telefono, quindi deve essere dettabile.
 */
/**
 * Il link di accesso mandato per email, dall'admin: per chi ha perso la
 * password e non ha WhatsApp. Non tocca la password: il link fa entrare una
 * volta, vale un giorno, e appena dentro si sceglie una password nuova.
 */
export async function mandaAccessoEmail(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  // nel portale demo l'account è di tutti i visitatori: non si tocca
  if (inDemo) return { errore: NO_IN_DEMO };
  const me = await requireUser();
  if (!puo(me, 'persone.accesso')) return { errore: 'Non puoi mandare un link di accesso.' };

  const userId = str(fd, 'userId');
  const utente = await prisma.user.findUnique({
    where: { id: userId },
    select: { nome: true, cognome: true, email: true, stato: true },
  });
  if (!utente) return { errore: 'Operatore non trovato.' };
  if (!utente.email) return { errore: 'Non ha un’email.' };
  if (utente.stato === 'DISABILITATO') return { errore: 'L’account è disabilitato.' };

  const posta = await import('@/lib/posta');
  if (!(await posta.serverPosta())) return { errore: 'Non c’è un server di posta collegato.' };

  const { creaGettone } = await import('@/lib/gettoni');
  const { marchio } = await import('@/lib/mia-squadra');
  const gettone = await creaGettone(userId, me.id, 24 * 60);
  const link = `${await posta.indirizzoPubblico()}/accesso/${gettone}`;
  const { nomeGestionale } = await marchio();

  const esito = await posta.inviaEmail({
    tipo: 'account',
    a: utente.email,
    oggetto: `${nomeGestionale}: il tuo link per entrare`,
    testo: `Ciao ${utente.nome},

ecco un link per entrare nel gestionale ${nomeGestionale}: ti fa entrare una volta sola e vale un giorno.

${link}

Appena dentro ti chiederà di scegliere una password nuova.`,
    html: `<p>Ciao ${posta.esc(utente.nome)},</p>
<p>ecco un link per entrare nel gestionale <strong>${posta.esc(nomeGestionale)}</strong>: ti fa entrare una volta sola e vale un giorno.</p>
${posta.pulsanteEmail(link, 'Entra e scegli una password')}`,
  });
  if (esito.errore) return { errore: `Email non partita: ${esito.errore}` };

  aggiorna(userId);
  return { ok: `Link mandato a ${utente.email}: vale un giorno e si usa una volta sola.` };
}

const ALFABETO = 'ABCDEFGHJKLMNPQRTUVWXYZ2346789';

function generaPassword(): string {
  const b = randomBytes(12);
  const c = [...b].map((n) => ALFABETO[n % ALFABETO.length]).join('');
  // a gruppi di quattro: si legge e si ricopia senza perdere il segno
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}

/**
 * Reset della password da parte dell'admin.
 *
 * Non si mandano email, quindi la password nuova la genera il gestionale e la
 * mostra una volta sola a chi l'ha chiesta: sta a lei consegnarla di persona.
 * L'operatore resta segnato come "deve cambiarla", e al prossimo accesso non
 * fa altro finche' non se ne sceglie una sua: una password passata a voce non
 * deve restare in giro.
 */
export async function resettaPassword(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  // nel portale demo l'account è di tutti i visitatori: non si tocca
  if (inDemo) return { errore: NO_IN_DEMO };
  const me = await requireUser();
  if (!puo(me, 'persone.accesso')) return { errore: 'Non puoi generare password.' };

  const userId = str(fd, 'userId');
  const utente = await prisma.user.findUnique({
    where: { id: userId },
    select: { nome: true, cognome: true, email: true, callsign: true, telefono: true },
  });
  if (!utente) return { errore: 'Operatore non trovato.' };

  const nuova = generaPassword();

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(nuova), deveCambiarePassword: true },
  });

  // Il link che fa entrare una volta sola: vale sette giorni e si brucia al
  // primo uso. È lui che consegna l'accesso, non la password — che resta
  // sotto, per chi dovesse entrare da un altro dispositivo.
  const { creaGettone } = await import('@/lib/gettoni');
  const { headers } = await import('next/headers');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const protocollo = h.get('x-forwarded-proto') ?? 'http';
  const gettone = await creaGettone(userId, me.id);

  aggiorna(userId);
  return {
    ok:
      `Password nuova per ${utente.nome} ${utente.cognome}. Mandagli il messaggio adesso: ` +
      'il link vale sette giorni e si usa una volta sola.',
    credenziali: {
      // Come si presenta al login: il callsign se ce l'ha — è quello che si
      // ricorda — poi l'email, e per ultimo il telefono, che vale lo stesso.
      utente: utente.callsign || utente.email || utente.telefono || '',
      password: nuova,
      link: host ? `${protocollo}://${host}/accesso/${gettone}` : undefined,
      telefono: perWhatsapp(utente.telefono) ?? undefined,
      userId,
    },
  };
}

/**
 * Cancellazione definitiva (art. 17 GDPR). Usata anche per i nuovi che si
 * presentano una volta e non tornano più.
 */
export async function eliminaOperatore(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'persone.elimina')) return { errore: 'Non puoi cancellare operatori.' };

  const userId = str(fd, 'userId');
  if (userId === me.id) return { errore: 'Non puoi cancellare il tuo stesso account.' };

  const utente = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      certificates: { select: { filePath: true } },
      ruoli: { select: { chiave: true } },
    },
  });
  if (!utente) return { errore: 'Operatore non trovato.' };

  // l'ultimo amministratore non si cancella: senza, il gestionale non si governa più
  if (conAdmin(utente.ruoli) && (await adminRestanti([userId])) === 0) {
    return {
      errore: `${utente.nome} ${utente.cognome} è l’unico amministratore: nominane un altro prima di cancellarlo.`,
    };
  }

  // gli allegati vivono su disco: vanno rimossi insieme al record
  const { eliminaAllegato } = await import('@/lib/storage');
  for (const c of utente.certificates) await eliminaAllegato(c.filePath);
  for (const f of [utente.fotoPath, utente.copertinaPath]) if (f) await eliminaAllegato(f);

  await togliFileChat({ autoreId: userId });

  await prisma.user.delete({ where: { id: userId } });

  aggiorna();
  redirect(str(fd, 'ritorno') || '/admin/operatori');
}

/**
 * Via libera a chi si è iscritto dal sito: da qui in poi è un contatto come
 * gli altri, vede le attività aperte e può segnarsi.
 */
export async function approvaRegistrazione(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'nuovi.decidi')) return { errore: 'Non puoi decidere sulle registrazioni.' };

  const userId = str(fd, 'userId');
  const utente = await prisma.user.findUnique({
    where: { id: userId },
    select: { nome: true, cognome: true, stato: true },
  });
  if (!utente) return { errore: 'Registrazione non trovata.' };
  if (utente.stato !== 'REGISTRATO') return { errore: 'Questa registrazione è già stata decisa.' };

  await prisma.user.update({ where: { id: userId }, data: { stato: 'NUOVO' } });

  aggiorna(userId);
  return { ok: `${utente.nome} ${utente.cognome} è entrato: adesso vede le attività aperte.` };
}

/**
 * Porta chiusa — e di chi resta fuori non si tiene niente.
 *
 * L'account viene cancellato per davvero. Al suo posto restano due impronte
 * (vedi `lib/impronte.ts`): non dicono chi era, ma se quella persona ci
 * riprova, con la stessa email o con lo stesso nome e la stessa data di
 * nascita, chi dovrà decidere lo saprà. È l'unico modo per ricordarsi di un
 * rifiuto senza conservare i dati di qualcuno che non è mai entrato.
 */
export async function rifiutaRegistrazione(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  if (!puo(me, 'nuovi.decidi')) return { errore: 'Non puoi decidere sulle registrazioni.' };

  const userId = str(fd, 'userId');
  const utente = await prisma.user.findUnique({
    where: { id: userId },
    select: { nome: true, cognome: true, email: true, dataNascita: true, stato: true },
  });
  if (!utente) return { errore: 'Registrazione non trovata.' };
  if (utente.stato !== 'REGISTRATO') return { errore: 'Questa registrazione è già stata decisa.' };

  const { improntaEmail, improntaIdentita } = await import('@/lib/impronte');

  // prima l'impronta, poi la cancellazione, e nella stessa transazione: se
  // saltasse in mezzo resterebbe un rifiuto senza memoria o una memoria senza
  // rifiuto
  await prisma.$transaction([
    prisma.rifiutoRegistrazione.create({
      data: {
        hashEmail: improntaEmail(utente.email),
        hashIdentita: improntaIdentita(utente.nome, utente.cognome, utente.dataNascita),
        rifiutatoDaId: me.id,
      },
    }),
    prisma.user.delete({ where: { id: userId } }),
  ]);

  aggiorna();
  return { ok: 'Registrazione respinta: i dati sono stati cancellati.' };
}

/** Consensi facoltativi, modificabili dall'interessato in qualsiasi momento. */
export async function aggiornaConsensi(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const immagini = bool(fd, 'consensoImmagini');
  const comunicaz = bool(fd, 'consensoComunicaz');
  const indirizzo = bool(fd, 'consensoIndirizzo');

  const attuale = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });

  await prisma.user.update({
    where: { id: me.id },
    data: {
      consensoImmagini: immagini,
      consensoImmaginiIl: immagini
        ? (attuale.consensoImmaginiIl ?? new Date())
        : null,
      consensoComunicaz: comunicaz,
      consensoComunicazIl: comunicaz ? (attuale.consensoComunicazIl ?? new Date()) : null,
      consensoIndirizzoIl: indirizzo ? (attuale.consensoIndirizzoIl ?? new Date()) : null,
      privacyAccettataIl: attuale.privacyAccettataIl ?? new Date(),
      privacyVersione: attuale.privacyVersione ?? VERSIONE_PRIVACY,
    },
  });

  revalidatePath('/profilo');
  return { ok: 'Preferenze di consenso aggiornate.' };
}

/** Richiesta di cancellazione dell'account: la registra e avvisa l'admin. */
export async function chiediCancellazione(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  // nel portale demo l'account è di tutti i visitatori: non si tocca
  if (inDemo) return { errore: NO_IN_DEMO };
  const me = await requireUser();
  const conferma = str(fd, 'conferma').trim().toUpperCase();
  if (conferma !== 'CANCELLA') {
    return { errore: 'Scrivi CANCELLA per confermare la richiesta.' };
  }

  await prisma.user.update({
    where: { id: me.id },
    data: { cancellazioneChiesta: new Date() },
  });

  revalidatePath('/profilo');
  revalidatePath('/admin/operatori');
  return {
    ok: 'Richiesta registrata. L’amministrazione procederà nei termini di legge.',
  };
}

// Le note sono passate in `src/actions/note.ts`: hanno un titolo, stanno anche
// sulle attività e le legge solo chi le ha scritte. Qui non ne resta niente.

/**
 * I dati mancanti, messi dalla persona al primo accesso: si scrivono solo
 * quelli che mancavano, e poi si entra.
 */
export async function completaProfilo(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const { datiMancanti } = await import('@/lib/profilo-mancante');
  const mancano = await datiMancanti(me.id);
  if (!mancano) redirect('/dashboard');

  const valori: { cognome?: string; telefono?: string; dataNascita?: Date; luogoNascita?: string } =
    {};
  if (mancano.cognome) {
    const cognome = str(fd, 'cognome');
    if (!cognome) return { errore: 'Scrivi il tuo cognome.' };
    valori.cognome = cognome;
  }
  if (mancano.telefono) {
    const telefono = str(fd, 'telefono');
    if (!telefono) return { errore: 'Scrivi il tuo numero di telefono.' };
    valori.telefono = telefono;
  }
  if (mancano.dataNascita) {
    const nascita = data(fd, 'dataNascita');
    if (!nascita) return { errore: 'Indica la tua data di nascita.' };
    if (nascita > new Date()) return { errore: 'La data di nascita è nel futuro.' };
    valori.dataNascita = nascita;
  }
  if (mancano.luogoNascita) {
    const luogo = str(fd, 'luogoNascita');
    if (!luogo) return { errore: 'Indica dove sei nato.' };
    valori.luogoNascita = luogo;
  }

  await prisma.user.update({ where: { id: me.id }, data: valori });
  redirect('/dashboard');
}

/**
 * L'aspetto, per sé: il tema della squadra o uno di accessibilità, e il testo
 * più grande. Non tocca nessun altro.
 */
export async function salvaAspetto(_prev: StatoForm, fd: FormData): Promise<StatoForm> {
  const me = await requireUser();
  const scelto = str(fd, 'tema');
  const tema = eTemaPersonale(scelto) && scelto !== 'squadra' ? scelto : null;
  await prisma.user.update({
    where: { id: me.id },
    data: {
      tema,
      testoGrande: bool(fd, 'testoGrande'),
      testoGrandeMobile: bool(fd, 'testoGrandeMobile'),
    },
  });
  revalidatePath('/', 'layout');
  return { ok: tema ? 'Tema cambiato: vale solo per te.' : 'Segui il tema della squadra.' };
}

/**
 * La levetta notte/giorno, dal chip col proprio nome. Vale solo per sé: la
 * squadra sceglie solo quello di partenza. Con un tema ad alto contrasto la
 * levetta passa fra il suo scuro e il suo chiaro.
 */
export async function impostaNotte(notte: boolean): Promise<void> {
  // chi apre una pagina pubblica (l'invito di una squadra ospite) non ha un
  // profilo: la scelta resta sul suo telefono, in un biscotto
  const me = await getCurrentUser();
  if (!me) {
    (await cookies()).set(COOKIE_MODO, notte ? 'scuro' : 'chiaro', {
      maxAge: 365 * 86_400,
      sameSite: 'lax',
      path: '/',
    });
    revalidatePath('/', 'layout');
    return;
  }
  const u = await prisma.user.findUnique({ where: { id: me.id }, select: { tema: true } });
  await prisma.user.update({
    where: { id: me.id },
    data: u?.tema?.startsWith('contrasto')
      ? { tema: notte ? 'contrasto-scuro' : 'contrasto-chiaro' }
      : { modo: notte ? 'scuro' : 'chiaro' },
  });
  revalidatePath('/', 'layout');
}
