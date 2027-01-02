/**
 * Il catalogo dei permessi: **cosa si può fare nel gestionale**, pagina per
 * pagina, come un albero — area, pagina, azione.
 *
 * I ruoli (Admin, Segreteria, Team leader… e quelli che la squadra crea) sono
 * nel database e sono solo un elenco di queste chiavi. Il codice non chiede mai
 * «è admin?», chiede «può fare `pagamenti.incassa`?»: così cambiare chi fa cosa
 * è spuntare una casella, non riscrivere il gestionale.
 *
 * Regole:
 * - le chiavi sono **stabili**: rinominare un titolo si può, cambiare una
 *   chiave vuol dire perdere quel permesso su tutti i ruoli salvati;
 * - un'azione con `ambito` ha due livelli: `chiave` vale su tutto,
 *   `chiave:proprie` solo sulle cose proprie (l'attività di cui si è
 *   referenti, la cassa di cui si è gestori, ciò che si è scritto);
 * - un'azione `attributo` non è un potere ma un modo di essere (es. «è un
 *   atleta»): l'Admin non ce l'ha per il solo fatto di essere Admin;
 * - i `preset` sono le impostazioni di fabbrica dei ruoli di partenza, e
 *   riproducono esattamente il gestionale com'era prima dei ruoli
 *   configurabili.
 *
 * Questo file non tocca il database e si può usare anche nel browser.
 */

/** I ruoli di fabbrica: la chiave resta, il nome si può cambiare. */
export const RUOLI_FABBRICA = [
  'ADMIN',
  'AMMINISTRAZIONE',
  'SEGRETERIA',
  'TL',
  'MODERATORE',
  'ATLETA',
] as const;
export type RuoloFabbrica = (typeof RUOLI_FABBRICA)[number];

export type Azione = {
  chiave: string;
  titolo: string;
  /** Cosa permette, detto a chi spunta la casella. */
  spiega?: string;
  /** Ha anche il livello «solo le proprie»: qui si dice cosa sono le proprie. */
  ambito?: string;
  /** Un modo di essere, non un potere: l'Admin non lo eredita. */
  attributo?: boolean;
  /** Di fabbrica: i ruoli che ce l'hanno su tutto, e quelli solo sulle proprie. */
  preset: RuoloFabbrica[];
  presetProprie?: RuoloFabbrica[];
};

export type Pagina = { chiave: string; titolo: string; azioni: Azione[] };
export type Area = { chiave: string; titolo: string; pagine: Pagina[] };

const A = 'ADMIN';
const AM = 'AMMINISTRAZIONE';
const SE = 'SEGRETERIA';
const TL = 'TL';
const MO = 'MODERATORE';
const AT = 'ATLETA';

export const CATALOGO: Area[] = [
  {
    chiave: 'calendario',
    titolo: 'Calendario e attività',
    pagine: [
      {
        chiave: 'calendario.attivita',
        titolo: 'Attività',
        azioni: [
          {
            chiave: 'calendario.bozze',
            titolo: 'Vedere bozze e attività non rilasciate',
            preset: [A],
          },
          {
            chiave: 'calendario.gestisci',
            titolo: 'Creare e modificare le attività',
            spiega: 'Tutto: date, quote, posti, destinatari, tipologia.',
            ambito: 'le attività di cui si è organizzatori',
            preset: [A],
            presetProprie: [AM, SE, TL, MO, AT],
          },
          {
            chiave: 'calendario.logistica',
            titolo: 'Sistemare luoghi e titolo',
            spiega: 'Ritrovo, campo, parcheggio e titolo delle attività della squadra.',
            preset: [TL],
          },
          { chiave: 'calendario.rilascia', titolo: 'Rilasciare le bozze', preset: [A] },
          {
            chiave: 'calendario.stato',
            titolo: 'Annullare, concludere, riaprire',
            spiega: 'Sulle proprie (da organizzatore) solo annullare.',
            ambito: 'le attività di cui si è organizzatori',
            preset: [A],
            presetProprie: [AM, SE, TL, MO, AT],
          },
          {
            chiave: 'calendario.iscrizioni',
            titolo: 'Bloccare e riaprire le iscrizioni',
            preset: [A],
          },
          { chiave: 'calendario.elimina', titolo: 'Eliminare le attività', preset: [A] },
          {
            chiave: 'calendario.inviti',
            titolo: 'Inviti da altre squadre',
            spiega: 'Vedere gli inviti ricevuti, accettarli o rifiutarli.',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'calendario.campo',
        titolo: 'In campo',
        azioni: [
          {
            chiave: 'calendario.schiera',
            titolo: 'Schierare e aggiungere partecipanti',
            spiega: 'Titolari, riserve, TOC; iscrivere altri; togliere chi non viene.',
            preset: [A, TL],
          },
          {
            chiave: 'calendario.storico',
            titolo: 'Vedere lo storico delle risposte',
            spiega:
              'Sotto «ha risposto il …», ogni cambio di risposta (ci sono, forse, non ci sono, la nota) e quando.',
            ambito: 'le attività di cui è referente',
            preset: [A],
            presetProprie: [AM, SE, TL, MO, AT],
          },
          {
            chiave: 'calendario.appello',
            titolo: 'Fare l’appello',
            ambito: 'le attività di cui è referente',
            preset: [A, TL],
            presetProprie: [AM, SE, MO, AT],
          },
          {
            chiave: 'calendario.allegati',
            titolo: 'Caricare il book e gli allegati',
            ambito: 'le attività di cui è referente',
            preset: [A, TL],
            presetProprie: [AM, SE, MO, AT],
          },
          {
            chiave: 'calendario.ospiti',
            titolo: 'Invitare squadre ospiti',
            spiega: 'Aggiungere e togliere squadre ospiti, i loro numeri e permessi.',
            preset: [A, TL],
          },
          {
            chiave: 'calendario.condividi',
            titolo: 'Condividere l’attività e mandare il link',
            ambito: 'le attività di cui è referente',
            preset: [A, TL],
            presetProprie: [AM, SE, MO, AT],
          },
          {
            chiave: 'calendario.riunioni',
            titolo: 'Organizzare riunioni',
            preset: [A, TL],
          },
          {
            chiave: 'calendario.noleggi',
            titolo: 'Decidere i kit a noleggio',
            preset: [A, TL],
          },
          {
            chiave: 'calendario.ice',
            titolo: 'Vedere i contatti di emergenza di chi c’è',
            spiega: 'Il riquadro ICE dell’attività in corso.',
            preset: [A, TL],
          },
          {
            chiave: 'calendario.quote',
            titolo: 'Vedere le quote di tutti',
            preset: [A, SE],
          },
          {
            chiave: 'calendario.coperture',
            titolo: 'Vedere certificati e coperture dei partecipanti',
            preset: [A, AM],
          },
        ],
      },
      {
        chiave: 'calendario.debriefing',
        titolo: 'Debriefing',
        azioni: [
          { chiave: 'debriefing.vedi', titolo: 'Leggere il debriefing', preset: [A, TL, AT] },
          {
            chiave: 'debriefing.scrivi',
            titolo: 'Scrivere e correggere tutti i debriefing',
            spiega: 'Chi ne ha scritto uno può sempre correggere il suo.',
            preset: [A, TL],
          },
        ],
      },
    ],
  },
  {
    chiave: 'persone',
    titolo: 'Persone',
    pagine: [
      {
        chiave: 'persone.operatori',
        titolo: 'Operatori',
        azioni: [
          {
            chiave: 'persone.vedi',
            titolo: 'Vedere l’elenco e le schede',
            spiega: 'Anagrafica intera, certificati, tessere, storico.',
            preset: [A, AM, SE],
          },
          {
            chiave: 'persone.tabella',
            titolo: 'Tabella completa e azioni in blocco',
            spiega: 'Senza, l’elenco mostra solo la regolarità.',
            preset: [A],
          },
          { chiave: 'persone.crea', titolo: 'Creare operatori', preset: [A] },
          {
            chiave: 'persone.modifica',
            titolo: 'Modificare l’anagrafica degli altri',
            preset: [A],
          },
          {
            chiave: 'persone.ruoli',
            titolo: 'Assegnare ruoli e cambiare lo stato',
            preset: [A],
          },
          {
            chiave: 'persone.accesso',
            titolo: 'Password, link di accesso, verifica in due passaggi',
            spiega: 'Generare password, mandare il link, spegnere la verifica a chi l’ha persa.',
            preset: [A],
          },
          { chiave: 'persone.elimina', titolo: 'Cancellare operatori', preset: [A] },
          {
            chiave: 'persone.note',
            titolo: 'Scrivere note private',
            preset: [A, AM, SE, TL],
          },
          {
            chiave: 'persone.sanitari',
            titolo: 'Vedere i dati sanitari e di emergenza',
            preset: [A, AM, TL],
          },
          {
            chiave: 'persone.ice',
            titolo: 'Pagina ICE (emergenze di tutti)',
            preset: [A],
          },
          {
            chiave: 'persone.metodi_altrui',
            titolo: 'Modificare i metodi per essere pagati degli altri',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'persone.nuovi',
        titolo: 'Nuovi e contatti',
        azioni: [
          {
            chiave: 'nuovi.vedi',
            titolo: 'Vedere nuovi e contatti per intero',
            spiega:
              'Nome e cognome completi, scheda apribile, contatti dal sito. Nelle chat: scrivergli, aggiungerli a un gruppo e stare nella loro.',
            preset: [A, AM, SE],
          },
          {
            chiave: 'nuovi.decidi',
            titolo: 'Accogliere o rifiutare le registrazioni',
            preset: [A, AM, SE],
          },
          {
            chiave: 'nuovi.iscrizioni',
            titolo: 'Inviti di iscrizione e moduli da approvare',
            spiega:
              'Tutta la pagina «Rinnovi e iscrizioni», modelli e documenti firmati compresi: con questa le due qui sotto non servono.',
            preset: [A, AM],
          },
          {
            chiave: 'nuovi.iscrizioni_vedi',
            titolo: 'Vedere rinnovi e iscrizioni in corso e completate',
            spiega:
              'Solo guardare: a che punto è ognuno e le quote pagate. Niente documenti firmati, rifiuti e modelli.',
            preset: [A],
          },
          {
            chiave: 'nuovi.iscrizioni_invia',
            titolo: 'Mandare rinnovi e iscrizioni',
            spiega:
              'La scheda «Invia»: mandarle subito o programmarle, e cambiare gli invii programmati. Comprende vedere quelle in corso e completate.',
            preset: [A],
          },
        ],
      },
    ],
  },
  {
    chiave: 'carte',
    titolo: 'Certificati, tessere, assicurazioni',
    pagine: [
      {
        chiave: 'carte.certificati',
        titolo: 'Certificati medici',
        azioni: [
          {
            chiave: 'certificati.gestisci',
            titolo: 'Approvare, rifiutare e caricare per altri',
            spiega: 'Vedere e scaricare quelli di tutti, email automatiche.',
            preset: [A, AM],
          },
          {
            chiave: 'certificati.whatsapp',
            titolo: 'Messaggi WhatsApp dei certificati',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'carte.tessere',
        titolo: 'Tessere FIGT',
        azioni: [
          { chiave: 'tessere.gestisci', titolo: 'Gestire le tessere', preset: [A, AM] },
          {
            chiave: 'tessere.portale',
            titolo: 'Collegare il portale federale e importare anagrafiche',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'carte.assicurazioni',
        titolo: 'Assicurazioni',
        azioni: [
          {
            chiave: 'assicurazioni.gestisci',
            titolo: 'Gestire polizze e coperture',
            preset: [A, AM],
          },
          {
            chiave: 'assicurazioni.attiva',
            titolo: 'Attivare la polizza giornaliera',
            preset: [A, AM, SE],
          },
          {
            chiave: 'assicurazioni.info',
            titolo: 'Scrivere le informazioni della polizza',
            preset: [A],
          },
        ],
      },
    ],
  },
  {
    chiave: 'soldi',
    titolo: 'Pagamenti e casse',
    pagine: [
      {
        chiave: 'soldi.pagamenti',
        titolo: 'Pagamenti del club',
        azioni: [
          {
            chiave: 'pagamenti.gestisci',
            titolo: 'Quote, incassi e rimborsi del club',
            preset: [A, SE],
          },
          {
            chiave: 'pagamenti.correggi',
            titolo: 'Modificare o eliminare movimenti già incassati',
            preset: [A],
          },
          {
            chiave: 'pagamenti.squadre',
            titolo: 'Pagamenti ad altre squadre',
            preset: [A],
          },
          {
            chiave: 'cassa.club',
            titolo: 'Modificare i movimenti della cassa del club',
            preset: [A],
          },
          {
            chiave: 'metodi.club',
            titolo: 'Metodi di pagamento del club',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'soldi.casse',
        titolo: 'Casse private',
        azioni: [
          {
            chiave: 'casse.gestisci',
            titolo: 'Creare casse e sceglierne i gestori',
            preset: [A, SE],
          },
          {
            chiave: 'casse.metodi',
            titolo: 'Metodi di pagamento di tutte le casse',
            spiega: 'Chi gestisce una cassa sistema sempre i metodi della sua.',
            preset: [A, SE],
          },
          {
            chiave: 'casse.propria',
            titolo: 'Crearsi una cassa personale',
            spiega:
              'Dal proprio profilo, una a testa. La gestisce solo chi se la crea; la segreteria ne vede i totali.',
            preset: [A, AM, SE, TL, MO, AT],
          },
        ],
      },
      {
        chiave: 'soldi.magazzino',
        titolo: 'Magazzino e ordini',
        azioni: [
          {
            chiave: 'magazzino.gestisci',
            titolo: 'Magazzino, riordini e ordini',
            preset: [A, SE],
          },
        ],
      },
    ],
  },
  {
    chiave: 'comunicazione',
    titolo: 'Comunicazione',
    pagine: [
      {
        chiave: 'comunicazione.bacheca',
        titolo: 'Bacheca',
        azioni: [
          { chiave: 'bacheca.crea', titolo: 'Creare e configurare bacheche', preset: [A] },
          {
            chiave: 'bacheca.modera',
            titolo: 'Moderare tutte le bacheche',
            spiega: 'Il moderatore di una bacheca modera sempre la sua.',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'comunicazione.chat',
        titolo: 'Chat',
        azioni: [
          {
            chiave: 'chat.privata',
            titolo: 'Scrivere in privato',
            spiega:
              'Vale solo per chi è in squadra, e ai nuovi scrive chi ha il permesso di vederli. Un nuovo può rispondere a chi gli ha scritto, non cominciare.',
            preset: [A, AM, SE, TL, MO, AT],
          },
          {
            chiave: 'chat.gruppi',
            titolo: 'Creare gruppi',
            spiega: 'Chi crea un gruppo lo amministra. Vale solo per chi è in squadra.',
            preset: [A, AM, SE, TL, MO, AT],
          },
          {
            chiave: 'chat.squadra',
            titolo: 'Decidere chi sta nelle chat della rosa e dei nuovi',
            spiega:
              'Aggiunge e toglie persone oltre a quelle che ci sono da sole. Per quella dei nuovi serve anche il permesso di vederli. Non fa leggere le chat in cui non si è.',
            preset: [A],
          },
          {
            chiave: 'chat.gif',
            titolo: 'Collegare la ricerca delle GIF',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'comunicazione.conversazioni',
        titolo: 'Conversazioni e annunci',
        azioni: [
          {
            chiave: 'chat.modera',
            titolo: 'Cancellare commenti e messaggi altrui',
            preset: [A, MO],
          },
          {
            chiave: 'annunci.ritira',
            titolo: 'Ritirare annunci e commenti altrui',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'comunicazione.segnalazioni',
        titolo: 'Segnalazioni',
        azioni: [
          {
            chiave: 'segnalazioni.gestisci',
            titolo: 'Leggere e chiudere le segnalazioni',
            preset: [A, MO],
          },
          {
            chiave: 'segnalazioni.canali',
            titolo: 'Creare e togliere i canali',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'comunicazione.sondaggi',
        titolo: 'Sondaggi',
        azioni: [
          { chiave: 'sondaggi.crea', titolo: 'Fare sondaggi', preset: [A, TL] },
          {
            chiave: 'sondaggi.gestisci',
            titolo: 'Gestire i sondaggi di tutti',
            spiega: 'Chi ha fatto un sondaggio gestisce sempre il suo.',
            preset: [A],
          },
        ],
      },
      {
        chiave: 'comunicazione.messaggi',
        titolo: 'Messaggi e novità',
        azioni: [
          {
            chiave: 'messaggi.whatsapp',
            titolo: 'Messaggi WhatsApp e collegamento',
            preset: [A],
          },
          { chiave: 'novita.gestisci', titolo: 'Pubblicare le novità', preset: [A] },
        ],
      },
      {
        chiave: 'comunicazione.documenti',
        titolo: 'Statuto e regolamenti',
        azioni: [
          {
            chiave: 'documenti.scrivi',
            titolo: 'Aggiornare statuto e regolamenti',
            preset: [A, AM, SE],
          },
        ],
      },
      {
        chiave: 'comunicazione.safeguarding',
        titolo: 'Safeguarding',
        azioni: [
          {
            chiave: 'safeguarding.gestisci',
            titolo: 'Modello organizzativo, Responsabile e invio a tutti',
            spiega:
              'Aggiornare il modello contro abusi e discriminazioni e i contatti del Responsabile, e mandarli per email. Leggerli possono tutti.',
            preset: [A, AM, SE],
          },
        ],
      },
      {
        chiave: 'comunicazione.biglietti',
        titolo: 'Biglietti di auguri',
        azioni: [
          {
            chiave: 'biglietti.usa',
            titolo: 'Personalizzare e scaricare i biglietti di auguri',
            spiega: 'Scegliere un biglietto, cambiarne la dedica e scaricarlo o condividerlo.',
            preset: [A, AM, SE, TL, MO, AT],
          },
          {
            chiave: 'biglietti.gestisci',
            titolo: 'Creare i biglietti di auguri',
            spiega: 'Caricare gli sfondi, mettere i testi, provarli, accenderli e spegnerli.',
            preset: [A, AM, SE],
          },
        ],
      },
      {
        chiave: 'comunicazione.mercatino',
        titolo: 'Mercatino',
        azioni: [
          {
            chiave: 'mercatino.ufficiale',
            titolo: 'Annunci ufficiali e impostazioni del mercatino',
            preset: [A],
          },
        ],
      },
    ],
  },
  {
    chiave: 'squadra',
    titolo: 'Squadra e configurazione',
    pagine: [
      {
        chiave: 'squadra.dati',
        titolo: 'Dati di base',
        azioni: [
          {
            chiave: 'squadra.configura',
            titolo: 'La mia squadra e prima configurazione',
            preset: [A],
          },
          {
            chiave: 'squadra.rubrica',
            titolo: 'Rubrica delle email',
            spiega:
              'Cambiare e togliere gli indirizzi della squadra. Chi compila un modulo che li usa può comunque sceglierli e aggiungerne.',
            preset: [A],
          },
          { chiave: 'squadra.campi', titolo: 'Campi', preset: [A] },
          {
            chiave: 'squadra.tipologie',
            titolo: 'Tipologie di attività',
            preset: [A],
          },
          { chiave: 'squadra.esterne', titolo: 'Squadre esterne', preset: [A] },
          {
            chiave: 'squadra.collegamenti',
            titolo: 'Squadre collegate',
            preset: [A],
          },
          {
            chiave: 'squadra.stagioni',
            titolo: 'Stagioni e tariffario',
            preset: [A],
          },
          {
            chiave: 'squadra.feste',
            titolo: 'Effetti delle feste',
            spiega: 'Neve, fuochi, uova: quali accendere, in che periodo, e il logo delle feste.',
            preset: [A],
          },
          {
            chiave: 'squadra.statistiche',
            titolo: 'Statistiche: la scheda Cassa',
            spiega: 'Incassato, da incassare, noleggi e incassi per voce.',
            preset: [A],
          },
          {
            chiave: 'statistiche.squadra',
            titolo: 'Statistiche: la scheda Squadra',
            spiega: 'Rosa, affluenza media, certificati in regola, attività e adesioni per mese.',
            preset: [A, AM, SE, TL, MO, AT],
          },
          {
            chiave: 'statistiche.attivita',
            titolo: 'Statistiche: la scheda Attività',
            spiega: 'Attività per tipologia e campi più frequentati.',
            preset: [A, AM, SE, TL, MO, AT],
          },
          {
            chiave: 'statistiche.operatori',
            titolo: 'Statistiche: la scheda Operatori',
            spiega: 'Il podio delle presenze e i premi della squadra.',
            preset: [A, AM, SE, TL, MO, AT],
          },
        ],
      },
    ],
  },
  {
    chiave: 'sistema',
    titolo: 'Sistema',
    pagine: [
      {
        chiave: 'sistema.gestione',
        titolo: 'Gestione',
        azioni: [
          {
            chiave: 'sistema.ruoli',
            titolo: 'Gestire i ruoli',
            spiega: 'Creare, modificare, eliminare ruoli e ripristinarli.',
            preset: [A],
          },
          {
            chiave: 'sistema.vedi_come',
            titolo: 'Vedere l’app come un’altra persona',
            spiega: 'Per controllare cosa vede; le azioni restano a proprio nome.',
            preset: [A],
          },
          { chiave: 'sistema.stato', titolo: 'Stato del sistema e archivi', preset: [A] },
          { chiave: 'sistema.errori', titolo: 'Registro dei guasti', preset: [A] },
          {
            chiave: 'sistema.posta',
            titolo: 'Email della squadra: account, chi li usa, domini',
            spiega: 'Assegna gli account e li toglie. Non fa leggere la posta degli altri.',
            preset: [A],
          },
          {
            chiave: 'sistema.mappe',
            titolo: 'Ricerca dei posti con Google',
            spiega:
              'Mettere o togliere la chiave di Google per cercare i posti, e il limite del mese.',
            preset: [A],
          },
          { chiave: 'sistema.app', titolo: 'App collegate', preset: [A] },
          {
            chiave: 'sistema.siti',
            titolo: 'Siti collegati (contatti dal sito)',
            preset: [A],
          },
          {
            chiave: 'sistema.demo',
            titolo: 'Visite al portale demo',
            spiega:
              'Chi ha aperto la demo e con quale personaggio è entrato, con una notifica alla prima visita.',
            preset: [A],
          },
        ],
      },
    ],
  },
  {
    chiave: 'persona',
    titolo: 'Chi è',
    pagine: [
      {
        chiave: 'persona.caratteristiche',
        titolo: 'Caratteristiche',
        azioni: [
          {
            chiave: 'atleta',
            titolo: 'È un atleta: scende in campo',
            spiega:
              'Nel libro atleti: gli si chiede il certificato, si può schierare, può fare da referente, conta nelle statistiche.',
            attributo: true,
            preset: [AT],
          },
        ],
      },
    ],
  },
];

/** Tutte le azioni, in piano. */
export const AZIONI: Azione[] = CATALOGO.flatMap((a) => a.pagine.flatMap((p) => p.azioni));
const PER_CHIAVE = new Map(AZIONI.map((a) => [a.chiave, a]));

export type ChiavePermesso = (typeof AZIONI)[number]['chiave'];

export const azione = (chiave: string) => PER_CHIAVE.get(chiave);
export const PROPRIE = ':proprie';

/** Le chiavi valide che si possono salvare su un ruolo (con o senza «:proprie»). */
export function chiaveValida(k: string) {
  const [base, ambito] = k.split(':');
  const a = PER_CHIAVE.get(base);
  if (!a) return false;
  return ambito === undefined || (ambito === 'proprie' && !!a.ambito);
}

/** I permessi di fabbrica di un ruolo di partenza. */
export function presetDi(ruolo: RuoloFabbrica): string[] {
  if (ruolo === 'ADMIN') return AZIONI.filter((a) => !a.attributo).map((a) => a.chiave);
  return AZIONI.flatMap((a) =>
    a.preset.includes(ruolo)
      ? [a.chiave]
      : a.presetProprie?.includes(ruolo)
        ? [a.chiave + PROPRIE]
        : [],
  );
}

/** I nomi, i colori e le descrizioni di partenza dei ruoli di fabbrica. */
export const FABBRICA: Record<
  RuoloFabbrica,
  { nome: string; tono: string; descrizione: string; ordine: number }
> = {
  ADMIN: {
    nome: 'Admin',
    tono: 'danger',
    descrizione: 'Può tutto, sempre: non si modifica e non si elimina.',
    ordine: 0,
  },
  AMMINISTRAZIONE: {
    nome: 'Amministrazione',
    tono: 'info',
    descrizione: 'Iscrizioni, certificati medici, tessere e assicurazioni.',
    ordine: 1,
  },
  SEGRETERIA: {
    nome: 'Segreteria',
    tono: 'info',
    descrizione: 'Quote, pagamenti, casse e magazzino.',
    ordine: 2,
  },
  TL: {
    nome: 'Team Leader',
    tono: 'warn',
    descrizione: 'Schiera titolari e riserve, fa l’appello, sistema la logistica.',
    ordine: 3,
  },
  MODERATORE: {
    nome: 'Moderatore',
    tono: 'info',
    descrizione: 'Tiene pulite le conversazioni e gestisce le segnalazioni.',
    ordine: 4,
  },
  ATLETA: {
    nome: 'Atleta',
    tono: 'ok',
    descrizione: 'Scende in campo: libro atleti, certificato, referente delle sue attività.',
    ordine: 5,
  },
};

// ---------------------------------------------------------------- controllo

/** Quello che serve per decidere: i permessi già calcolati della persona. */
export type ConPermessi = { permessi: readonly string[] };

/** Può farlo su tutto? */
export const puo = (chi: ConPermessi, chiave: ChiavePermesso) => chi.permessi.includes(chiave);

/** Può farlo almeno sulle proprie? */
export const puoAlmeno = (chi: ConPermessi, chiave: ChiavePermesso) =>
  chi.permessi.includes(chiave) || chi.permessi.includes(chiave + PROPRIE);

/** Può farlo su questa cosa (che è sua o no)? */
export const puoSu = (chi: ConPermessi, chiave: ChiavePermesso, eSua: boolean) =>
  chi.permessi.includes(chiave) || (eSua && chi.permessi.includes(chiave + PROPRIE));

/** Rinnovi e iscrizioni: può mandarle (chi le gestisce può già tutto). */
export const mandaIscrizioni = (chi: ConPermessi) =>
  puo(chi, 'nuovi.iscrizioni') || puo(chi, 'nuovi.iscrizioni_invia');

/** Rinnovi e iscrizioni: può vedere quelle in corso e completate. */
export const vedeIscrizioni = (chi: ConPermessi) =>
  mandaIscrizioni(chi) || puo(chi, 'nuovi.iscrizioni_vedi');

/**
 * I permessi di una persona dai suoi ruoli: l'unione, e per un Admin tutto
 * (tranne gli attributi, che restano quelli dei suoi altri ruoli).
 */
export function permessiDaRuoli(ruoli: { chiave: string | null; permessi: string[] }[]): string[] {
  const s = new Set<string>();
  for (const r of ruoli) {
    if (r.chiave === 'ADMIN') {
      for (const a of AZIONI) if (!a.attributo) s.add(a.chiave);
    } else {
      for (const k of r.permessi) if (chiaveValida(k)) s.add(k);
    }
  }
  return [...s];
}
