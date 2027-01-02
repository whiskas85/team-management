/**
 * L'aiuto in linea: una voce per pagina, più qualche argomento che attraversa
 * più pagine. Lo legge il «?» accanto al titolo di ogni pagina, che apre la
 * voce di quella pagina, e la pagina Aiuto, che le mostra tutte e le cerca.
 *
 * Scritto per chi usa il gestionale, non per chi lo programma: cosa si fa qui,
 * e i gesti che servono. Quando una pagina cambia, si cambia anche qui.
 *
 * Nei testi i pulsanti si disegnano, non si descrivono: un segnaposto fra
 * doppie quadre diventa la copia del pulsante vero (TestoAiuto). Così chi
 * legge «premi Paga» ha già visto com'è fatto, e sulla pagina lo riconosce.
 *
 *   [[p:icona|Testo]]   pulsante pieno, l'azione principale
 *   [[g:icona|Testo]]   pulsante bordato; senza testo resta solo l'icona
 *   [[d:icona|Testo]]   pulsante rosso
 *   [[x]]               il cestino rosso
 *   [[si]] [[forse]] [[no]]   le icone di risposta delle card, accese
 *   [[adesione]]        i tre pulsanti grandi della scheda attività
 *   [[b:tono|Testo]]    un badge (ok, warn, danger, info, neutro); b:tono:icona con l'icona
 *   [[v|Testo]]         una vista scelta nel selettore in cima alla pagina
 *   [[i:icona]]         un'icona da sola; [[i:titolare|piena]] la disegna piena
 *   [[naviga]]          il pulsantino «Naviga» delle card
 *   **testo**           in grassetto: il nome di un riquadro da cercare sulla pagina
 *
 * L'icona è facoltativa ([[p|Salva]]) e deve essere un nome di Icona.
 */

export type Passo = { titolo: string; testo: string };

export type VoceAiuto = {
  /** Il percorso della pagina, con [id] per i pezzi che cambiano. Vuoto: un argomento. */
  percorso?: string;
  /** Chiave per i link: /aiuto#chiave. */
  chiave: string;
  titolo: string;
  /** Cosa si fa qui, in una o due frasi. */
  cosa: string;
  /** Chi la vede, se non tutti. */
  perChi?: string;
  passi: Passo[];
  /** Altre parole con cui qualcuno la cercherebbe. */
  parole?: string;
  area:
    | 'Primi passi'
    | 'Operativo'
    | 'Squadra'
    | 'Soldi'
    | 'Comunicazione'
    | 'Amministrazione'
    | 'Altre squadre'
    | 'Account';
};

/** Un segnaposto nei testi: [[tipo:argomento|testo]], con argomento e testo facoltativi. */
export const SEGNAPOSTO = /\[\[(\w+)(?::([^|\]]+))?(?:\|([^\]]*))?\]\]/g;

export const AIUTO: VoceAiuto[] = [
  // ------------------------------------------------------------ primi passi
  {
    chiave: 'muoversi',
    area: 'Primi passi',
    titolo: 'Muoversi nel gestionale',
    cosa: 'Gli strumenti che trovi su ogni pagina: il menu, i preferiti, la ricerca, l’aiuto e il riquadro col tuo nome.',
    passi: [
      { titolo: 'Il menu', testo: 'Sul computer è la colonna a sinistra: ogni gruppo apre le sue pagine in riquadri grandi, e [[g:menu|Tutto]] le apre tutte insieme, con la ricerca già pronta. Sul telefono è la barra in basso: quattro scorciatoie, le [[g:avvisi|Notifiche]] e [[g:menu|Menu]] per aprire tutto il resto. Vedi solo le pagine che i tuoi incarichi permettono; un numero accanto a una voce vuol dire che lì c’è qualcosa che ti aspetta.' },
      { titolo: 'Accorciare il menu', testo: 'Nel menu, la matita [[modifica]] ti fa scegliere cosa vedere: tocca una voce per nasconderla o rimetterla. Le voci nascoste non spariscono: le trovi con la ricerca, e con l’occhietto [[i:occhio]] tornano a vedersi, tratteggiate. Vale solo per te.' },
      { titolo: 'I preferiti', testo: 'La stellina [[i:titolare]] accanto al titolo mette la pagina fra i **Preferiti**; quando è piena [[i:titolare|piena]] c’è già, e toccandola la togli. Sul computer i preferiti stanno in fondo alla colonna del menu, sotto una riga, e si aprono con un tocco; sul telefono stanno in cima al menu e diventano le scorciatoie della barra in basso. Per riordinarli tieni premuta una voce finché si stacca, poi trascinala.' },
      { titolo: 'Cercare', testo: 'Sul computer, la casella **Cerca…** in alto trova pagine, attività, persone e documenti: scrivi, scegli con le frecce e premi Invio. Si apre anche da tastiera con Ctrl+K oppure /.' },
      { titolo: 'L’aiuto', testo: 'Il [[i:aiuto]] accanto al titolo spiega la pagina in cui sei; in cima alla finestra puoi cercare in tutto l’aiuto. Questa pagina, con tutte le spiegazioni, si apre dal riquadro del tuo nome.' },
      { titolo: 'Il tuo nome', testo: 'In alto a destra, callsign e foto: toccali per vedere i tuoi incarichi (i badge colorati, come [[b:warn|Team Leader]]: spiegano perché vedi certe pagine), aprire **Il mio profilo** e l’**Aiuto**, scegliere ☀ Chiaro o ☾ Scuro, ed **Esci**.' },
      { titolo: 'Le notifiche', testo: 'Se su questo dispositivo sono spente, in Home trovi il riquadro con [[p:avvisi|Attiva le notifiche]]. Valgono dispositivo per dispositivo: telefono e computer si accendono separatamente. Su iPhone prima installa il gestionale (Condividi → Aggiungi a Home) e aprilo da lì.' },
    ],
    parole: 'menu preferiti stellina ricerca cerca scorciatoie tastiera notifiche barra telefono iphone installare',
  },
  {
    chiave: 'colori',
    area: 'Primi passi',
    titolo: 'Colori, badge e pulsanti',
    cosa: 'Un colore vuol dire la stessa cosa in tutto il gestionale: a colpo d’occhio capisci se c’è da fare qualcosa.',
    passi: [
      { titolo: 'Verde: a posto', testo: '[[b:ok|Pagato]] [[b:ok|Valido]] [[b:ok|Nuova]] — confermato, in regola, oppure una novità che non hai ancora aperto.' },
      { titolo: 'Giallo: da fare o in attesa', testo: '[[b:warn|Non hai risposto]] [[b:warn|Parziale]] [[b:warn|In attesa]] — qualcosa aspetta te, o tu aspetti qualcun altro.' },
      { titolo: 'Rosso: c’è un problema', testo: '[[b:danger|Da pagare]] [[b:danger|Scaduto]] [[b:danger:chiave|Iscrizioni chiuse]] — qualcosa blocca, manca o è scaduto.' },
      { titolo: 'Blu e grigio', testo: '[[b:info|Su invito]] è un’informazione; [[b:neutro|Conclusa]] è neutro, non c’è niente da fare.' },
      { titolo: 'Le tre risposte', testo: '[[si]] ci sono, [[forse]] forse, [[no]] non ci sono: gli stessi colori tornano nei conteggi delle card, negli elenchi dei partecipanti e nei sondaggi.' },
      { titolo: 'I pulsanti', testo: 'Quello pieno, come [[p:salva|Salva]], è l’azione principale; quelli bordati, come [[g:modifica|Modifica]], sono le azioni di contorno; il cestino [[x]] elimina e chiede sempre conferma. Alcuni mostrano solo l’icona (sul telefono succede più spesso): passaci sopra col mouse, o tienili premuti, per leggerne il nome.' },
    ],
    parole: 'legenda significato colori verde giallo rosso badge etichette pulsanti icone',
  },
  // ------------------------------------------------------------ operativo
  {
    percorso: '/dashboard',
    chiave: 'home',
    area: 'Operativo',
    titolo: 'Home',
    cosa: 'La pagina che si apre entrando: cosa devi sistemare, i tuoi numeri della stagione e le prossime attività, a cui rispondi senza aprirle.',
    passi: [
      { titolo: 'Gli avvisi in cima', testo: 'Sotto il saluto compare solo quello che ti riguarda, con il pulsante per sistemarlo: il certificato che manca, è scaduto o sta per scadere, una quota da saldare, il modulo d’iscrizione da compilare.' },
      { titolo: 'I tuoi numeri', testo: 'Presenze della stagione, **Parola mantenuta** (quante volte sei venuto quando avevi detto «ci sono»), l’ultima volta in campo e dove si va più spesso. Sotto, i riquadri Certificato, Iscrizione, Tessera FIGT e Da saldare: verde a posto, giallo o rosso da guardare. Certificato e Da saldare si toccano per aprire la pagina.' },
      { titolo: 'Da gestire', testo: 'Solo per chi ha un incarico: i contatori del lavoro in sospeso — richieste d’iscrizione, certificati da vagliare, pagamenti da confermare, rimborsi da erogare, nuovi contatti. Ogni riquadro porta dove sbrigarlo.' },
      { titolo: 'Oggi e prossime attività', testo: 'Rispondi dalla card con [[si]] [[forse]] [[no]]: la risposta scelta resta accesa, e toccandola di nuovo la togli. [[naviga]] apre il percorso in Google Maps (dal ritrovo al campo, o il tuo itinerario se guidi; la freccina accanto fa scegliere solo il ritrovo o dritto al campo); [[b:ok|Nuova]] vuol dire che non l’hai ancora aperta. Tocca la card per la scheda completa, o **Calendario completo →** per tutte.' },
    ],
    parole: 'cruscotto riepilogo inizio home avvisi numeri statistiche',
  },
  {
    percorso: '/notifiche',
    chiave: 'notifiche',
    area: 'Operativo',
    titolo: 'Notifiche',
    cosa: 'Tutto quello che ti è arrivato e quello che devi fare, in un posto solo, con la data e l’ora in cui è arrivato.',
    passi: [
      { titolo: 'Dove sono', testo: 'La campanella [[avvisi]]: sul telefono nella barra in basso, sul computer in alto accanto al tuo nome. Il numero dice quante ti aspettano.' },
      { titolo: 'Da fare', testo: 'Una quota da pagare, la reiscrizione, un sondaggio, un passaggio a cui rispondere. Toccala e ti porta lì. **Resta finché non l’hai fatta davvero**: aprirla non basta.' },
      { titolo: 'Le scritte verdi', testo: 'Sotto alcune notifiche c’è quello che puoi fare subito: **Carica certificato** e **Paga** aprono già il modulo; **Accetta**, **Rifiuta** e le risposte a un sondaggio valgono appena le tocchi.' },
      { titolo: 'Da leggere', testo: 'Le attività nuove, i messaggi in bacheca, gli avvisi: passano nello storico quando li apri.' },
      { titolo: 'Passate', testo: 'In [[v|Passate]] c’è lo storico, mese per mese: quando è arrivata e com’è finita (pagata, letta, hai risposto). Resta per un anno.' },
      { titolo: 'Anche senza notifiche sul telefono', testo: 'Gli avvisi arrivano qui anche se sul tuo dispositivo le notifiche sono spente.' },
    ],
    parole: 'campanella avvisi da fare storico badge numero notifica arrivata',
  },
  {
    percorso: '/calendario',
    chiave: 'calendario',
    area: 'Operativo',
    titolo: 'Calendario',
    cosa: 'Tutte le attività della squadra: da qui rispondi se ci sei e apri la scheda di ognuna. Chi gestisce le crea e risponde agli inviti delle altre squadre.',
    passi: [
      { titolo: 'Le viste', testo: 'In cima scegli come guardarle: [[v|In programma]] le prossime, in card; [[v|Mese]] la griglia del mese — scorri di lato per cambiare mese, [[g|Oggi]] per tornare a questo, tocca un giorno per vederne le attività; [[v|Storico]] quelle passate, con chi c’era davvero e il tuo [[b:ok|c’eri]] o [[b:danger|non c’eri]].' },
      { titolo: 'I filtri', testo: 'Sopra a ogni vista tocchi quello che vuoi vedere: **Bozze** o **A calendario** (chi gestisce), **Per la squadra**, **Per tutti** o **Su invito**, e le tipologie (es. PLR). Nello stesso gruppo puoi sceglierne più d’una; il numero dice quante ne trovi. Restano anche cambiando vista, finché non premi **Togli i filtri**.' },
      { titolo: 'Leggere una card', testo: 'In alto la tipologia e a chi è aperta (· tutti, · squadra, · su invito), poi titolo, data e campo. Sotto i conteggi: [[i:presente]] quanti ci sono — con (schierati/posti) se i posti sono contati — [[i:forse]] i forse e [[i:assente]] chi non c’è. A destra lo stato: [[b:ok|Nuova]], [[b:ok|In corso]], [[b:warn|Terminata]]. La quota, se c’è, è in giallo: [[b:warn|a pagamento · 10,00 €]].' },
      { titolo: 'Rispondere', testo: 'Nel piede della card: [[si]] ci sono, [[forse]] forse, [[no]] non ci sono. La scelta resta accesa; toccala di nuovo per togliere la risposta. Con [[b:danger:chiave|Iscrizioni chiuse]] non ci si segna più. Per lasciare una nota (es. «arrivo tardi») apri la scheda.' },
      { titolo: 'Nuova attività (admin)', testo: 'Apri il riquadro **Nuova attività** e premi [[p:aggiungi|Crea attività]], oppure nella vista Mese tocca un giorno e compila **Aggiungi attività**. Nasce [[b:warn|Bozza]]: la vede solo chi gestisce finché non la rilasci dalla sua scheda.' },
      { titolo: 'Inviti delle altre squadre (admin)', testo: 'La vista [[v|Inviti]] raccoglie le attività a cui ci invitano le squadre collegate. [[p:approva|Accetta]] la porta da noi come bozza (scegli la nostra tipologia e le quote per i nostri); [[g:rifiuta|Rifiuta]] chiede un motivo, che leggono loro; [[g:grafici|Sondaggio]] chiede alla squadra «Partecipiamo?»; [[g:elimina|Cancella]] lo toglie senza avvisarli.' },
    ],
    parole: 'eventi giocate partite allenamenti adesioni presenze inviti mese storico rispondere segnarsi',
  },
  {
    percorso: '/calendario/[id]',
    chiave: 'attivita',
    area: 'Operativo',
    titolo: 'Scheda dell’attività',
    cosa: 'Tutto su un’attività: quando e dove, la tua risposta, chi viene, quote, allegati e commenti. Chi gestisce da qui la modifica, la rilascia e fa l’appello.',
    passi: [
      { titolo: 'In cima', testo: 'Accanto al titolo leggi la tua risposta — [[b:ok|Ci sono]] [[b:warn|Forse]] [[b:danger|Non ci sono]] o [[b:warn|Non hai risposto]] — e, se c’è una scadenza, il conto alla rovescia alla chiusura delle adesioni. Una fascia colorata avvisa se l’attività è in bozza, annullata, in corso o terminata.' },
      { titolo: 'La tua adesione', testo: 'Nel riquadro **La tua adesione** scegli [[adesione]] e, se vuoi, scrivi una nota (es. «arrivo tardi»). Tocca di nuovo la risposta scelta per toglierla. Senza certificato valido non ti puoi segnare: c’è [[p|Carica il certificato]]. Se è valido oggi ma scade prima dell’attività ti segni lo stesso, con un avviso: rinnovalo in tempo, perché quel giorno senza certificato non partecipi — l’appello non ti lascia spuntare. Se i posti sono già coperti puoi segnarti lo stesso, ma rischi di finire in riserva.' },
      { titolo: 'Gare con formazione', testo: 'Dove ci sono titolari e riserve il riquadro diventa **La tua disponibilità**: tu dici se ci sei, poi il Team Leader ti schiera e sotto leggi come (titolare, TOC o riserva). In gara va chi è schierato titolare.' },
      { titolo: 'La quota', testo: 'Se l’attività si paga, sotto la risposta vedi quanto: il posto è confermato quando la quota è saldata, dalla pagina **Miei pagamenti**. Se avevi già pagato e poi non vieni, c’è [[g:incassa|Chiedi il rimborso]].' },
      { titolo: 'Il kit a noleggio', testo: 'Per i nuovi, dove l’attività lo offre: spunta **Mi serve il kit a noleggio** insieme a «Ci sono» o «Forse». Chi organizza lo conferma — allora il prezzo si aggiunge alla quota — oppure lo rifiuta con un motivo: senza kit non si gioca, e l’adesione viene tolta. Chi organizza vede il riquadro **Kit a noleggio**, con quanti ne restano, [[g:approva|Conferma]] e [[g:annulla|Rifiuta]].' },
      { titolo: 'Dove e come arrivare', testo: 'Campo, ritrovo con la sua ora e una mappa sola con i due punti, P · Parcheggio e R · Ritrovo. Accanto a ogni posto [[p:naviga|Naviga]] apre il navigatore; se i posti sono due c’è anche il percorso intero, prima il ritrovo e poi il campo.' },
      { titolo: 'Chi viene', testo: 'Il riquadro **Risposte, quote e assicurazioni** elenca chi ha risposto, diviso in Ci sono, Forse e Non ci sono, e quanti della squadra non hanno ancora risposto. Il pulsante [[g:condividi]] in alto a destra nella scheda copia il link dell’attività, da mandare a chi vuoi.' },
      { titolo: 'Allegati, commenti, debriefing', testo: 'In **Allegati** trovi il book di missione e gli altri documenti: si leggono aprendoli, senza scaricarli. In fondo [[g:miPiace|Mi piace]] e [[g:commento|Commenta]]; a giornata finita, il **Debriefing** scritto dal Team Leader.' },
      { titolo: 'Per il Team Leader', testo: 'Nell’elenco schieri ognuno con [[g|Titolare]] [[g|TOC]] [[g|Riserva]] (— lo toglie) e con [[g:squadra|Sostituisci]] fai entrare una riserva al posto di un titolare. [[g:invita|Aggiungi partecipanti]] segna qualcuno a mano. Dall’inizio compare l’**Appello**: spunta chi c’è e premi [[g:approva|Salva l’appello]]; chi non è assicurato sta in rosso, in cima. L’appello lo fanno anche i **referenti** dell’attività, pure senza essere team leader. Fatto l’appello, in cima alla scheda resta scritto **Appello salvato** con l’ora, chi l’ha fatto e quanti c’erano; accanto a ogni nome c’è com’è registrato. [[g:modifica|Luoghi e titolo]] sistema campo e ritrovo, [[g:calendario|Organizza una riunione]] ne crea una già collegata.' },
      { titolo: 'Per l’admin: modifica', testo: '[[g:modifica|Modifica]] apre le schede Cosa e quando, Dove, Responsabili, Partecipanti, Pagamenti e Note. Nelle quote si spuntano le voci del listino, o se ne aggiunge una con **+ aggiungi una quota**; separate per chi è in squadra e per gli esterni. In fondo alla finestra c’è **Elimina attività**.' },
      { titolo: 'In macchina', testo: 'Il riquadro **In macchina** dice chi porta la macchina e con chi. Se vieni, [[p:macchina|Metto la macchina]] mette la tua: poi inviti chi carichi dalla pagina **Il viaggio**. Se qualcuno ti offre un posto, lo leggi qui e rispondi con [[p|Rispondi]].' },
      { titolo: 'Per l’admin: stato', testo: 'Una bozza si rilascia dalla fascia in cima: [[g:squadra|Rilascia alla squadra]], [[g:invita|Rilascia su invito]] o [[p:rilascia|Rilascia a tutti]] la rendono visibile e aprono le adesioni; lo stesso fa la scheda **Rilascio** di [[g:modifica|Modifica]], salvando insieme le modifiche. Finita la giornata, [[g:concludi|Concludi]] sta nella fascia «Terminata». In fondo al riquadro principale restano [[g:chiave|Blocca iscrizioni]], [[g:concludi|Concludi]] (le presenze restano quelle dell’appello), [[d:annulla|Annulla]] col motivo, o [[g:bozza|Riporta in bozza]].' },
      { titolo: 'Squadre ospiti', testo: 'Da rilasciata, **Squadre ospiti** → [[g:aggiungi|Invita una squadra]]: nasce un link da mandare al loro referente, oppure — se hanno il gestionale collegato — l’attività arriva direttamente nel loro calendario. Per ognuna vedi quanti vengono, cosa devono e cosa hanno pagato; [[g:chiave|Permessi]] decide se possono modificarla e invitare altre squadre, [[p:incassa|Conferma incasso]] registra un loro pagamento.' },
      { titolo: 'Organizzata da un’altra squadra', testo: 'In cima c’è il riquadro di chi organizza, con chi viene squadra per squadra. Solo l’admin vede quanto chiedono: [[g:pagamenti|Info pagamenti]] mostra come pagarli, [[p:incassa|Paga 20,00 €]] segnala il versamento. Se ce lo permettono, [[g:invita|Invita un’altra squadra]] propone una nostra collegata.' },
    ],
    parole: 'evento giocata mappa parcheggio ritrovo quota formazione titolare riserva appello ospiti allegati book rilasciare annullare concludere macchina passaggio',
  },
  {
    percorso: '/calendario/[id]/viaggio/[id]',
    chiave: 'viaggio',
    area: 'Operativo',
    titolo: 'Il viaggio',
    cosa: 'Una macchina che va a un’attività: l’itinerario, chi c’è a bordo e i conti di carburante e caselli. La vedono chi guida, chi è a bordo e chi è invitato.',
    passi: [
      { titolo: 'Due modi', testo: 'In cima all’itinerario chi guida sceglie **Punto di ritrovo** (ci si trova in uno o più posti) o **Passo a prenderli** (una tappa per passeggero, dove dice lui). Cambiando modo le tappe ripartono da zero.' },
      { titolo: 'Ritrovi e chi ci sale', testo: '[[g:aggiungi|Aggiungi un punto di ritrovo]]: un nome («Bar Puccini») e l’indirizzo; incollando il link di Maps il nome si scrive da solo. Sotto ogni ritrovo chi ci sale, come chips: la crocetta lo toglie, **+ aggiungi** ce ne porta un altro. Chi non ha ancora un ritrovo sta nel riquadro arancione.' },
      { titolo: 'Itinerario', testo: 'Partenza, tappe e arrivo, ognuno con [[g:naviga|Naviga]]. Chi guida ha [[p:naviga|Tutto il viaggio in Maps]], con le tappe in fila, e le riordina trascinandole dalla maniglia [[i:maniglia]]. La partenza la vede solo chi guida. Le date nascono sul giorno dell’attività: si sceglie solo l’ora. [[g:calendario|Pianifica gli orari]] calcola gli orari a ritroso dall’arrivo, coi tempi di strada e il **margine per tappa** scelto accanto, arrotondati ai 5 minuti prima; è un suggerimento: ogni orario si cambia direttamente nell’itinerario e si salva da solo.' },
      { titolo: 'A bordo', testo: 'Chi guida invita con [[p:invita|Invita]]: in cima chi porta più spesso, poi chi all’attività viene. Chi è invitato risponde con [[p:approva|Salgo]] o [[g:rifiuta|No, grazie]], anche dalla pagina dell’attività. Gli inviti e le richieste da guardare accendono il numero sul **Calendario**. Una macchina è **privata**: la vedono solo gli invitati e chi è a bordo. Chi guida può renderla **visibile a chi viene** (in cima alla scheda A bordo): allora chi non ha un posto può premere [[g:macchina|Chiedo un passaggio]], se ci sono posti liberi: chi guida risponde con [[p:approva|Lo porto]] o [[g:rifiuta|No]]. Più tardi si scende con [[g:esci|Scendo]].' },
      { titolo: 'Il tuo indirizzo', testo: 'Se ti passano a prendere scegli tu dove: casa dal profilo è solo un suggerimento. Lo vede soltanto chi guida, per quel viaggio, e si cancella da solo una settimana dopo l’attività. Gli altri passeggeri vedono solo il tuo nome. Il consenso lo dai la prima volta e vale anche per i passaggi dopo (allora dalla pagina dell’attività basta [[p:approva|Salgo, da casa]]); lo togli dal profilo, in **Privacy e consensi**.' },
      { titolo: 'Costi', testo: 'Si calcola da solo: i chilometri dal percorso (contati andata e ritorno, o solo andata se lo scegli in cima alla scheda), il prezzo del carburante dai distributori vicino alla partenza (o dalla media nazionale della settimana), i caselli stimati dai chilometri di autostrada a pagamento. Chi guida sceglie alimentazione (benzina, diesel, GPL, metano o elettrica: per l’elettrica la corrente costa 0,40 €/kWh, da correggere col suo prezzo) e consumo in [[g:modifica|La macchina e le correzioni]], che si ricordano per la volta dopo, e lì corregge km, prezzo e caselli se ha i numeri veri. Ognuno segna quello che ha pagato con [[g:aggiungi|Ho pagato]]; quello che nessuno segna l’ha pagato chi guida. **Come si divide** dice la parte di ognuno e chi deve quanto a chi: è solo un conto, i soldi non passano dal gestionale.' },
    ],
    parole: 'macchina macchinata passaggio auto carpooling viaggio tappe ritrovo carburante benzina casello pedaggio spese dividere',
  },
  {
    percorso: '/debriefing',
    chiave: 'debriefing',
    area: 'Operativo',
    titolo: 'Debriefing',
    cosa: 'Il racconto delle giocate fatte, scritto da chi c’era: cosa ha funzionato, cosa rifare, cosa no.',
    passi: [
      { titolo: 'Leggere', testo: 'Ogni debriefing porta alla sua attività. Quelli che non hai ancora letto sono segnati **nuovo**.' },
      { titolo: 'Scrivere (Team Leader)', testo: 'Si scrive dalla scheda dell’attività, quando è cominciata: [[p:bozza|Scrivi il debriefing]]. Finché è in bozza lo vedi solo tu; spunta **Pubblicato** e [[p:salva|Salva]] per farlo leggere a tutti. Per correggerlo, [[g:modifica|Modifica]].' },
    ],
    parole: 'resoconto analisi dopo partita racconto',
  },
  {
    percorso: '/ice',
    chiave: 'ice',
    area: 'Operativo',
    titolo: 'ICE · emergenze',
    cosa: 'I dati per soccorrere qualcuno: chi avvisare, il suo telefono, gruppo sanguigno, allergie e note mediche.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Da dove vengono', testo: 'Ognuno li scrive nel proprio profilo, scheda **Dati**, in **Emergenze e dati sanitari**.' },
      { titolo: 'In campo', testo: 'Mentre un’attività è in corso, admin e Team Leader trovano nella scheda il riquadro **ICE · chi c’è**, chiuso: si apre con la freccia e mostra solo i dati di chi è presente.' },
    ],
    parole: 'emergenza soccorso sanitari allergie gruppo sanguigno ice',
  },
  // ------------------------------------------------------------ account
  {
    percorso: '/profilo',
    chiave: 'profilo',
    area: 'Account',
    titolo: 'Il mio profilo',
    cosa: 'La tua pagina: i tuoi dati, la situazione (presenze, certificato, tessera, quote, credito) e le impostazioni personali.',
    passi: [
      { titolo: 'Le mie casse e come essere pagato', testo: 'Nella scheda **Pagamenti**. In cima quello che devi pagare, poi le casse che gestisci: quella che ti sei creato ([[g:aggiungi|Crea la mia cassa]]) e quelle che ti ha affidato la segreteria, con [[g:incassa|Apri]]. Sotto, dove ricevi i soldi che la squadra ti deve: **Direttamente a me**, con i tuoi metodi, o in una delle tue casse. Scegliendo una cassa i metodi sono i suoi, un elenco solo, e quando un’altra cassa ti paga l’entrata si scrive da sola.' },
      { titolo: 'I metodi', testo: '[[g:aggiungi|Aggiungi metodo]]: bonifico con intestatario e IBAN, PayPal, Satispay. Chi registra l’uscita in cassa li trova già pronti: un link diventa «Paga», un IBAN si copia. Da Android, con l’app installata, puoi anche **condividere** il tuo link o l’IBAN dall’app che lo mostra: scegli questa app e arrivi al modulo già compilato.' },
      { titolo: 'Foto e copertina', testo: 'La macchina fotografica sulla foto e quella sulla copertina aprono la scelta dell’immagine: la trascini, la ingrandisci e premi [[p:salva|Salva]]. Le vedono anche i compagni, sulla tua scheda.' },
      { titolo: 'Le schede', testo: '**Panoramica**: in breve chi sei, chi avvisare in emergenza e la tua situazione (presenze, certificato, tessera, quote, credito). **Attività**: a cosa hai partecipato quest’anno. **Pagamenti**: quello che devi, le tue casse e come essere pagato. **Dati**: quello che compili tu. **Impostazioni**: notifiche, aspetto, privacy, email, password. [[g:modifica]] sulla copertina porta ai dati.' },
      { titolo: 'I dati', testo: 'Ogni sezione si apre toccandone il titolo e ha il suo pulsante: [[p:salva|Salva anagrafica]], [[p:salva|Salva recapiti]], [[p:salva|Salva dati di emergenza]]. Quelle ancora incomplete si aprono da sole.' },
      { titolo: 'Emergenze e dati sanitari', testo: 'Chi avvisare, il suo telefono, gruppo sanguigno, allergie e terapie: li legge solo chi deve soccorrerti.' },
      { titolo: 'Verifica in due passaggi', testo: 'Facoltativa. [[p:scudo|Attiva]] mostra un codice QR da inquadrare con Google Authenticator (o un’app simile); scrivi il codice di sei cifre e si accende. Da lì, all’accesso, dopo la password ti chiede il codice dell’app. Salva i **codici di recupero**: se perdi il telefono ognuno ti fa entrare una volta. Senza telefono né codici, l’admin la spegne dalla tua scheda.' },
      { titolo: 'L’app sul telefono', testo: 'Se usi il gestionale dal browser, [[p|Installa l’app]] lo mette fra le app del telefono. Su Android basta un tocco; su iPhone mostra i passaggi (Condividi → «Aggiungi alla schermata Home»), ed è l’unico modo per ricevere le notifiche.' },
      { titolo: 'Notifiche', testo: '**Notifiche sul dispositivo**: [[p|Attiva le notifiche qui]] le accende su questo telefono o computer, [[g:whatsapp|Mandami una prova]] verifica che arrivino, [[g|Disattiva]] le spegne.' },
      { titolo: 'App collegate', testo: 'Se entri in qualche app con il tuo account del gestionale (un gioco, un sito di tornei), qui le vedi con cosa sanno di te, e [[g|Togli l’accesso]] quando vuoi.' },
      { titolo: 'La mia email', testo: 'Dice se la tua email è [[b:ok|verificata]]. Se non lo è, [[p:email|Mandami l’email di verifica]] ti manda un link: aprilo e premi «Confermo». Serve per la password: se la dimentichi, il link per entrare arriva all’email dell’account. Gli avvisi del gestionale arrivano solo come notifiche.' },
      { titolo: 'Aspetto, privacy, password', testo: '**Aspetto e accessibilità** sceglie il tema (vedi «Chiaro, scuro e accessibilità»). **Privacy e consensi** per rileggere l’informativa e cambiare i consensi; **Cambia password** chiede quella attuale.' },
      { titolo: 'Partecipazioni', testo: 'Nella scheda **Attività**, quelle dell’anno a cui hai partecipato.' },
    ],
    parole: 'copertina schede account dati personali email verifica password foto tema accessibilità notifiche consensi privacy anagrafica recapiti',
  },
  {
    chiave: 'tema',
    area: 'Account',
    titolo: 'Chiaro, scuro e accessibilità',
    cosa: 'Come cambiare l’aspetto del gestionale solo per te.',
    passi: [
      { titolo: 'Chiaro / Scuro', testo: 'Tocca il tuo nome in alto a destra e scegli ☀ Chiaro o ☾ Scuro: vale solo per te, su tutti i tuoi dispositivi.' },
      { titolo: 'Temi di accessibilità', testo: 'Nel profilo, scheda **Impostazioni**, **Aspetto e accessibilità**: il tema della squadra, l’alto contrasto (scuro o chiaro) per chi vede poco, i temi per daltonici rosso-verde e blu-giallo. **Testo più grande** ingrandisce tutto, pulsanti compresi, e si somma a qualunque tema: si sceglie a parte **sul computer** e **sul telefono**. Guarda l’anteprima e premi [[p:salva|Salva l’aspetto]].' },
    ],
    parole: 'tema notte giorno chiaro scuro daltonici ipovedenti contrasto testo grande aspetto',
  },
  {
    percorso: '/assistente',
    chiave: 'assistente',
    area: 'Account',
    titolo: 'Assistente',
    cosa: 'Chiavi per collegare un assistente AI al gestionale: fa quello che potresti fare tu, e nient’altro.',
    passi: [
      { titolo: 'Creare una chiave', testo: '[[p:chiave|Nuova chiave]]: dalle un nome (es. «Claude sul portatile») e i giorni di validità, poi [[p:chiave|Crea la chiave]]. Copiala subito con **Copia la chiave**, o **Copia il comando pronto** per Claude Code: chiusa la finestra non si rilegge più.' },
      { titolo: 'Sicurezza', testo: 'Una chiave è come la tua password: chi ce l’ha lavora a nome tuo, con i tuoi stessi permessi e niente di più. In **Le tue chiavi** vedi quando è stata usata; se un computer non è più tuo, revocala col cestino [[x]].' },
    ],
    parole: 'ai mcp chiave claude assistente',
  },
  // ------------------------------------------------------------ squadra
  {
    percorso: '/certificati',
    chiave: 'certificati',
    area: 'Squadra',
    titolo: 'Miei certificati',
    cosa: 'Il tuo certificato medico e la tua tessera FIGT. Senza un certificato valido non ti puoi segnare alle attività che lo richiedono.',
    passi: [
      { titolo: 'Caricare', testo: '[[p:carica|Aggiungi certificato]]: scegli il tipo (agonistico o non agonistico), la data di rilascio e il file (PDF o foto), poi [[p:carica|Carica certificato]]. Resta [[b:warn|In attesa]] finché l’amministrazione non lo approva, di solito in un paio di giorni.' },
      { titolo: 'Quale serve', testo: 'Il non agonistico basta per allenamenti e partite ordinarie; per gare e tornei serve l’agonistico, che copre anche tutto il resto. Entrambi valgono 364 giorni dal rilascio.' },
      { titolo: 'Scadenza', testo: 'Il certificato in corso mostra i giorni che mancano. Prima della scadenza ti avvisa la Home, e l’avviso ti dice anche a quali attività sei segnato dopo quella data: carica il rinnovo per tempo, perché senza non partecipi.' },
      { titolo: 'Storico e tessera', testo: 'In **Gli altri caricamenti** finiscono quelli scaduti, in attesa o rifiutati. Sotto c’è la **Tessera FIGT**: la registra l’amministrazione quando sei tesserato.' },
    ],
    parole: 'certificato medico agonistico scadenza visita tessera figt',
  },
  {
    percorso: '/operatori/[id]',
    chiave: 'operatore',
    area: 'Squadra',
    titolo: 'Scheda operatore',
    cosa: 'La scheda di un compagno: callsign, incarichi, presenze e come contattarlo.',
    passi: [{ titolo: 'Contatti', testo: 'Telefono e WhatsApp, se li ha resi visibili.' }],
    parole: 'persona compagno atleta',
  },
  {
    percorso: '/admin/operatori',
    chiave: 'operatori',
    area: 'Squadra',
    titolo: 'Operatori',
    cosa: 'Chi è nel club, con stato, incarichi, certificato e tessera.',
    perChi: 'Chi gestisce la squadra',
    passi: [
      { titolo: 'Le viste (admin)', testo: '[[v|Libro atleti]] chi scende in campo; [[v|Tutti]] anche gli altri; [[v|Avvisi]] chi riceve le notifiche sul telefono e chi va cercato in un altro modo; [[v|Compleanni]] l’età e i giorni che mancano, dal più vicino.' },
      { titolo: 'Amministrazione e segreteria', testo: 'Vedono chi è in regola con iscrizione e certificato nella stagione in corso.' },
      { titolo: 'La scheda', testo: 'Aprendo un operatore: anagrafica ([[p:salva|Salva anagrafica]]), certificati, iscrizioni e tessere, pagamenti, presenze e affidabilità. In **Ruoli, stato e accesso** cambi incarichi e stato e premi [[g:salva|Aggiorna]].' },
      { titolo: 'Password e cancellazione', testo: '**Genera una nuova password** ne crea una provvisoria e la mostra una volta sola: non parte nessuna email, gliela consegni tu. In fondo, la cancellazione definitiva di tutti i suoi dati.' },
    ],
    parole: 'atleti squadra membri compleanni ruoli libro password',
  },
  {
    percorso: '/admin/nuovi',
    chiave: 'nuovi',
    area: 'Squadra',
    titolo: 'Nuovi',
    cosa: 'Chi si sta avvicinando al team: chi torna e chi no, e quando è il momento di invitarlo.',
    perChi: 'Chi gestisce la squadra',
    passi: [
      { titolo: 'Da approvare', testo: 'Chi si è appena registrato aspetta in cima: [[p|Approva]] lo fa entrare, [[d|Rifiuta e cancella]] cancella i suoi dati.' },
      { titolo: 'Seguirli', testo: 'Per ognuno: quante volte è venuto, l’ultima volta, l’ultimo accesso e se riceve le notifiche (se no, gli avvisi automatici non gli arrivano: va sentito a mano).' },
      { titolo: 'Invitarlo in squadra', testo: '[[g:invita|Invita]] manda la richiesta d’iscrizione: passa in «attesa compilazione» e trova il modulo nella sua pagina. Il cestino [[x]] lo elimina.' },
    ],
    parole: 'registrazioni prova reclute approvare',
  },
  {
    percorso: '/admin/contatti',
    chiave: 'contatti',
    area: 'Squadra',
    titolo: 'Contatti',
    cosa: 'Chi chiamare prima che diventi un nuovo: persone interessate che non si sono ancora registrate.',
    perChi: 'Chi gestisce la squadra',
    passi: [
      { titolo: 'Aggiungere', testo: '[[p:aggiungi|Aggiungi contatto]] a mano, oppure [[g:chiave|Collega un sito]] perché arrivino dal modulo del vostro sito.' },
      { titolo: 'Sentirli', testo: 'Da ogni contatto [[g:telefono]] chiama, [[g:whatsapp|WhatsApp]] scrive, [[g:email]] manda una mail. Annota com’è andata e premi [[g:salva|Salva la nota]].' },
    ],
    parole: 'interessati lead rubrica sito',
  },
  {
    percorso: '/admin/rinnovi',
    chiave: 'rinnovi',
    area: 'Amministrazione',
    titolo: 'Rinnovi e iscrizioni',
    cosa: 'Le iscrizioni dell’anno in una pagina: si mandano, si segue a che punto è ognuno, e chi finisce è in squadra.',
    perChi: 'Chi gestisce le iscrizioni',
    passi: [
      { titolo: 'L’anno', testo: 'In cima c’è l’anno a cui si riferiscono le iscrizioni: [[g:calendario|Cambia anno]] per sceglierne un altro, o crearne uno nuovo.' },
      { titolo: 'I modelli', testo: 'Nella scheda **Modelli** prepari «Iscrizione nuovi», «Reiscrizione tesserati»…: quali dati chiedere (e quali obbligatori), i testi da accettare (anche facoltativi, come le foto), i documenti da firmare — dal tuo Word con [[g:carica|Importa da Word]] e i segnaposto come {nome} — o da un PDF con i campi, la quota e a chi inoltrare i documenti firmati.' },
      { titolo: 'Mandarle', testo: 'Nella scheda **Invia** la squadra è già tutta spuntata, i nuovi no (in cima chi ha giocato di più): scegli il modello di ogni gruppo e [[p:invita|Manda le iscrizioni]].' },
      { titolo: 'Seguirle', testo: '**In corso** mostra a che punto è ognuno, con la barra: dati, letture, documenti e quote, ognuna per quanto è stata pagata e confermata dalla cassa (il merchandising non conta). In cima, voce per voce, quanti hanno pagato; sotto ogni persona quali quote ha pagato, quali aspettano la conferma della cassa e quali mancano. Quando è tutto fatto e la cassa ha confermato la quota, la pratica si chiude da sola e passa nelle **Completate**: la persona è in squadra per quell’anno.' },
      { titolo: 'Chi vede cosa', testo: 'Dai ruoli si può dare a qualcuno solo una parte della pagina: **Vedere rinnovi e iscrizioni in corso e completate** (senza pulsanti né documenti firmati) o **Mandare rinnovi e iscrizioni**, che aggiunge la scheda **Invia**. I modelli, l’anno, i documenti e le rifiutate restano a chi gestisce le iscrizioni.' },
    ],
    parole: 'rinnovo reiscrizione iscrizione modelli firma documenti liberatoria quota anno',
  },
  {
    percorso: '/admin/mappe',
    chiave: 'mappe',
    area: 'Amministrazione',
    titolo: 'Mappe',
    cosa: 'Come «Cerca» trova i posti: con la ricerca di Google, se c’è la chiave, se no con OpenStreetMap.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Collegare Google', testo: 'Su Google Cloud crea un progetto, attiva **Places API (New)** e crea una chiave limitata a quella API. Incollala qui e premi [[p:salva|Salva e prova la chiave]]: si prova subito con una ricerca vera.' },
      { titolo: 'Quanto costa', testo: 'Google regala 5000 ricerche al mese. Il **limite** (di serie 4500) si ferma prima: arrivati lì, fino al mese dopo si cerca su OpenStreetMap. Così non si paga niente.' },
      { titolo: 'Senza chiave', testo: 'Tutto funziona lo stesso con OpenStreetMap. Anche con la chiave, se Google non trova niente si cerca su OpenStreetMap.' },
    ],
    parole: 'google maps places chiave api ricerca posti coordinate',
  },
  {
    percorso: '/admin/posta',
    chiave: 'posta',
    area: 'Comunicazione',
    titolo: 'Email della squadra',
    cosa: 'Gli account email della squadra (noreply@, segreteria@, presidente@…): quali sono, chi li usa e da quale partono le email automatiche.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Il dominio, una volta sola', testo: 'In fondo, **Domini della squadra**: scrivi il dominio e chi ne tiene la posta (Aruba, Gmail / Google Workspace, Outlook, Libero, Yahoo, iCloud, o un altro con i suoi server). Gli account possono stare solo su questi domini. Da Outlook / Microsoft 365 si può solo mandare.' },
      { titolo: 'Gli account', testo: '[[g:aggiungi|Aggiungi]] l’indirizzo. La password si prova subito; se non la sai lasciala vuota, la mette chi leggerà la posta. **Mandami una prova** manda un’email a te; il cestino toglie l’account e cancella la password (le email restano dal fornitore).' },
      { titolo: 'Chi li usa', testo: '[[p:aggiungi|Assegna]] un account a una o più persone: **Legge e risponde** (lo trova in «Posta», con le notifiche) oppure **Manda soltanto** (scrive da quell’indirizzo senza vedere cosa arriva: adatto alla noreply).' },
      { titolo: 'Non leggi la posta degli altri', testo: 'Qui gli account si gestiscono, non si leggono. Per dare la lettura a te stesso serve la password della casella, e chi la leggeva già riceve un avviso.' },
      { titolo: 'Email automatiche', testo: 'Per ogni tipo (password e verifiche, certificati, iscrizioni, safeguarding) scegli da quale account parte. Quelle senza una scelta usano la **Predefinita**, e ci tornano se l’account scelto si toglie o la sua password non va più. Chi gestisce una di queste funzioni sceglie anche da sé, fra i suoi account, in «Le mie email».' },
    ],
    parole: 'email mail smtp imap aruba google workspace posta server casella account mittente dominio noreply automatiche assegnare',
  },
  {
    percorso: '/posta/account',
    chiave: 'mie-email',
    area: 'Comunicazione',
    titolo: 'Le mie email',
    cosa: 'Gli account email della squadra che puoi usare. Te li assegna l’admin.',
    perChi: 'Chi ha un account assegnato',
    passi: [
      { titolo: 'Collegare', testo: 'Se c’è scritto [[b:warn|da collegare]], premi **Metti la password**: è quella della casella, non del gestionale. Si prova subito e vale per tutti quelli che usano quell’account.' },
      { titolo: 'Firma e notifiche', testo: 'Con la matita: la firma è tua, per quell’account; le notifiche si accendono solo sugli account che leggi.' },
      { titolo: 'Email automatiche', testo: 'Se gestisci certificati, iscrizioni o safeguarding, qui scegli da quale dei tuoi account partono le loro email.' },
    ],
    parole: 'email mail account casella firma password notifiche mittente noreply',
  },
  {
    percorso: '/posta',
    chiave: 'mia-posta',
    area: 'Comunicazione',
    titolo: 'Posta',
    cosa: 'Le email degli account che leggi: leggere, rispondere, scrivere. Compare nel menu quando l’admin te ne assegna uno.',
    perChi: 'Chi ha un account assegnato',
    passi: [
      { titolo: 'Leggere', testo: 'In alto gli account, se ne leggi più di uno, e le **cartelle**; sotto la ricerca nella cartella aperta. Il pallino verde segna le non lette. **Non letta** la rimette com’era, **Sposta in…** la mette in un’altra cartella, il cestino la butta (dal cestino, per sempre).' },
      { titolo: 'Immagini spente', testo: 'Le immagini da internet non si caricano da sole: dicono a chi ha scritto che hai aperto l’email. Se ti fidi, **Mostra immagini**.' },
      { titolo: 'Scrivere', testo: '[[p:modifica|Scrivi]]: in **Da** scegli l’account, e la firma cambia con lui. **Rispondi** e **Inoltra** partono dalla casella dove l’email è arrivata. Gli allegati, 20 MB in tutto; una copia resta fra le inviate.' },
      { titolo: 'Notifiche', testo: 'Ogni minuto si guarda se è arrivata posta: la notifica dice chi ha scritto e l’oggetto, e apre l’email.' },
      { titolo: 'Chi la legge', testo: 'Solo chi ce l’ha assegnata: in «Le mie email» vedi chi altro legge lo stesso account. Le email restano dal fornitore, qui non se ne salva nessuna.' },
    ],
    parole: 'email mail casella inbox leggere rispondere inoltrare allegati cestino notifiche',
  },
  {
    percorso: '/admin/squadra',
    chiave: 'mia-squadra',
    area: 'Squadra',
    titolo: 'La mia squadra',
    cosa: 'Il biglietto da visita della squadra: nome, nome del gestionale, motto, logo, recapiti, referenti — e il tema dei colori.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Collegamenti esterni', testo: 'In un posto solo: il portale federale FIGT (bastano utenza e password: codice dell’associazione e affiliazioni li legge il gestionale, e per le polizze prova usa l’affiliazione attiva quel giorno — l’elenco si rilegge con [[g:riapri|Rileggi dal portale]]), i gestionali delle altre squadre e WhatsApp.' },
      { titolo: 'Profilo e logo', testo: 'Compila e premi [[p:salva|Salva il profilo]]. Sono anche i dati che vedono le squadre collegate; [[p:collegamento|Condividi il profilo]] li manda a chi vuoi.' },
      { titolo: 'Rubrica delle email', testo: 'Ogni indirizzo si scrive una volta sola: email dei certificati, inoltri dei moduli, Responsabile safeguarding, email della squadra e mittente lo scelgono da qui. Cambiandolo con la matita cambia ovunque; se è scritto a mano dentro un testo, sotto la voce si legge dove.' },
      { titolo: 'Tema', testo: 'Il colore d’accento (preso dal logo, fra quelli pronti o libero) e il fondo di partenza, poi [[p:salva|Salva il tema]]. Il contrasto lo sistema il gestionale; chiaro o scuro lo sceglie poi ognuno per sé.' },
      { titolo: 'Referenti', testo: 'Chi rappresenta la squadra verso fuori, col callsign e i recapiti scelti: [[p:salva|Salva i referenti]].' },
      { titolo: 'Configurazione guidata', testo: 'La procedura del primo accesso — squadra, tema, portale FIGT, campi — si rifà quando vuoi da [[g:naviga|Configurazione guidata]].' },
    ],
    parole: 'rubrica email indirizzi mail logo nome motto tema colori accento referenti profilo squadra configurazione guidata primo accesso',
  },
  {
    percorso: '/mercatino',
    chiave: 'mercatino',
    area: 'Squadra',
    titolo: 'Usato',
    cosa: 'Il mercatino fra soci: attrezzatura usata che passa di mano.',
    passi: [
      { titolo: 'Cercare', testo: 'Scrivi cosa cerchi e premi [[g:cerca|Filtra]]; la spunta **Solo quelli ancora in vendita** nasconde il venduto.' },
      { titolo: 'Vendere', testo: '[[p:aggiungi|Metti in vendita]] crea l’annuncio in bozza. Aggiungi le foto (con **usa come copertina** scegli quella che si vede in bacheca) e le voci con [[p:aggiungi|Aggiungi voce]], ognuna col suo prezzo, poi [[p|Pubblica]]. [[g|Ritira]] lo toglie dalla vendita: resta leggibile, segnato come ritirato.' },
      { titolo: 'Comprare', testo: 'Per ora ci si accorda fuori dal gestionale, col venditore. Sotto l’annuncio [[g:miPiace|Mi piace]] e [[g:commento|Commenta]]. Leggi il **Regolamento** del mercatino.' },
    ],
    parole: 'usato vendita attrezzatura annunci mercatino',
  },
  {
    percorso: '/merchandising',
    chiave: 'merchandising',
    area: 'Squadra',
    titolo: 'Merchandising',
    cosa: 'Quello che il team fa fare — magliette, mimetiche, patch — da ordinare e pagare come una quota.',
    passi: [
      { titolo: 'Ordinare', testo: 'Apri un articolo: ogni voce (una taglia, un colore) ha il suo prezzo. Regola la quantità con − e + e premi [[p:carrello|Aggiungi]]. Quando hai finito, vai al **Carrello** dal menu.' },
      { titolo: 'Per l’admin', testo: '[[p:aggiungi|Nuovo articolo]] crea una scheda in bozza: foto, voci con i prezzi, e [[p|Pubblica]].' },
    ],
    parole: 'magliette patch ordini carrello mimetiche',
  },
  {
    percorso: '/mercatino/carrello',
    chiave: 'carrello',
    area: 'Squadra',
    titolo: 'Carrello',
    cosa: 'Quello che hai messo da parte nel merchandising, da mandare in un ordine solo.',
    passi: [
      { titolo: 'Inviare l’ordine', testo: 'Controlla i pezzi, aggiungi una nota se serve e premi [[p:carrello|Invia l’ordine]]. Nasce una quota fra i tuoi pagamenti, al prezzo di oggi.' },
      { titolo: 'I tuoi ordini', testo: 'Sotto, gli ordini inviati con lo stato della quota. Finché non è incassata puoi ancora ritirarlo.' },
    ],
    parole: 'carrello ordine merchandising',
  },
  // ------------------------------------------------------------ soldi
  {
    percorso: '/pagamenti',
    chiave: 'miei-pagamenti',
    area: 'Soldi',
    titolo: 'Miei pagamenti',
    cosa: 'Le tue quote — associative, tessere, attività — con quanto devi, quanto hai versato e come pagare.',
    passi: [
      { titolo: 'Leggere lo stato', testo: 'Ogni voce ha il suo badge: [[b:danger|Da pagare]], [[b:warn|Parziale]], [[b:ok|Pagato]]. Quella che hai segnalato e aspetta la conferma è **In verifica**. Se chi tiene la cassa non trova i soldi, annulla la segnalazione: ti arriva un avviso con il motivo e la quota torna [[b:danger|Da pagare]].' },
      { titolo: 'Pagare', testo: 'Premi [[p:incassa|Paga]] sulla quota. Nella finestra tocca un metodo: il link (PayPal, Satispay…) apre il pagamento, l’IBAN si copia. Poi scegli il metodo usato e premi [[p:incassa|Segnala il pagamento]]: la segreteria lo conferma quando vede arrivare i soldi.' },
      { titolo: 'Correggere', testo: 'Sbagliato qualcosa? Sulla quota segnalata c’è [[g:incassa|Correggi la segnalazione]]: cambi metodo o importo finché la segreteria non conferma.' },
      { titolo: 'Credito', testo: 'Se hai soldi versati e non usati, **Il tuo credito** li mostra; pagando una quota della stessa cassa ti viene proposto [[p:incassa|Paga col credito]].' },
      { titolo: 'Quota che non serve più', testo: 'Se hai pagato un’attività annullata o a cui non vai più: [[g:freccia|Credito]] tiene i soldi per la prossima quota, [[g|Chiedi rimborso]] li chiede indietro.' },
    ],
    parole: 'quote soldi pagare paypal bonifico iban credito rimborso segnalare',
  },
  {
    percorso: '/admin/pagamenti',
    chiave: 'pagamenti',
    area: 'Soldi',
    titolo: 'Pagamenti (segreteria)',
    cosa: 'Tutte le quote del club: da incassare, da confermare, incassate, più le squadre ospiti e quello che dobbiamo alle altre squadre.',
    perChi: 'Segreteria',
    passi: [
      { titolo: 'I filtri', testo: 'Da gestire (con il numero di cose in sospeso), Da incassare, Scaduti, Rimborsi, Incassati, Gestiti fuori, Tutti.' },
      { titolo: 'Confermare un pagamento', testo: 'Chi ha segnalato di aver pagato sta in **Da gestire**: controlla e premi [[g:incassa|Incassa]], poi [[p:incassa|Registra l’incasso]]. Un importo più basso del dovuto resta come acconto. Se i soldi non sono arrivati, [[g:annulla|Annulla]] toglie la segnalazione, con il motivo scritto: la quota torna da pagare e la persona viene avvisata con quel motivo. Incassato per sbaglio? [[g:annulla|Annulla incasso]] lo riporta indietro: indichi quanto è arrivato davvero e perché; se c’era una segnalazione scegli se torna da confermare o se si toglie (e allora la persona viene avvisata). Il credito usato torna credito. Quando qualcuno segnala un pagamento, a chi gestisce la cassa arriva una notifica con chi, quanto, come e quando: «✓ Conferma» registra l’incasso da lì, «Controlla» apre la cassa.' },
      { titolo: 'Rimborsi e credito', testo: 'Per un rimborso richiesto: [[g:incassa|Eroga]] e [[p:incassa|Registra l’erogazione]]. Oppure [[g|Credito]] lascia i soldi alla persona per un’altra quota. [[g|Non gestito]] segna una quota pagata fuori dal gestionale.' },
      { titolo: 'A mano', testo: 'Il riquadro **Registra pagamento** crea una quota (iscrizione, tessera, torneo…), anche già incassata.' },
      { titolo: 'Squadre ospiti e altre squadre', testo: 'Per ogni squadra ospite: dovuto, pagati, da confermare e scoperti; [[p:incassa|Conferma incasso]] mette in cassa quello che hanno segnalato. Solo per l’admin, **Da pagare ad altre squadre**: le attività di altri a pagamento, col resto da versare.' },
    ],
    parole: 'incassi quote conferma segreteria ospiti rimborsi acconto',
  },
  {
    percorso: '/admin/cassa',
    chiave: 'cassa-club',
    area: 'Soldi',
    titolo: 'Cassa del club',
    cosa: 'Il registro unico dei movimenti: le quote incassate dalle attività e le entrate e uscite scritte a mano.',
    perChi: 'Segreteria',
    passi: [
      { titolo: 'Come si paga', testo: 'In cima, i metodi del club: tocca la card per vederli, [[g:aggiungi|Aggiungi metodo]] o la matita per cambiarli, la maniglia per l’ordine in cui li trova chi paga. Ogni cassa ha i suoi, e si impostano allo stesso modo. Li cambia chi ha il permesso «Metodi di pagamento del club».' },
      { titolo: 'Movimento a mano', testo: '[[p:incassa|Registra entrata]] o [[g:pagamenti|Registra uscita]], con categoria e metodo, e se vuoi lo scontrino, la fattura o la ricevuta (foto o PDF): nel registro compare con 📎 e si apre con un tocco. Un’uscita può andare **a un operatore** (un rimborso, una spesa anticipata): scelta la persona compare la fascia **Metodi di pagamento** con i suoi metodi — «Paga» per i link, «Copia IBAN» — e la ritrovi in fondo all’uscita nel registro, da aprire e chiudere. Un acquisto può caricare direttamente il magazzino.' },
      { titolo: 'Correggere', testo: '[[g:modifica|Modifica]] su un movimento scritto a mano; il cestino [[x]] lo elimina. Su una quota incassata o un versamento a credito la matita corregge metodo, data e tariffa trattenuta; la cifra pagata si corregge dalla quota.' },
      { titolo: 'PayPal «beni e servizi»', testo: 'Se chi ha pagato ha scelto «beni e servizi», PayPal si tiene una tariffa. Mentre incassi, o dopo con la matita, spunta **Pagato come «beni e servizi»**: il gestionale propone quanto è stato trattenuto (si corregge) e in cassa entra il netto. Per chi ha pagato la quota resta saldata per intero. La tariffa si cambia nel metodo di pagamento.' },
    ],
    parole: 'registro entrate uscite saldo contabilità cassa',
  },
  {
    percorso: '/cassa',
    chiave: 'mia-cassa',
    area: 'Soldi',
    titolo: 'La tua cassa',
    cosa: 'Una cassa privata (es. un corso): i pagamenti che finiscono lì, le entrate e uscite a mano, il saldo. Funziona come la cassa del club; chi tiene più casse le trova ognuna come voce del menu.',
    perChi: 'Chi gestisce una cassa',
    passi: [
      { titolo: 'Confermare', testo: 'Chi ha segnalato di aver pagato aspetta te: [[g:incassa|Incassa]] e poi [[p:incassa|Registra l’incasso]]. A chi è in ritardo [[g:whatsapp|Sollecita]] manda un promemoria su WhatsApp. Se i soldi non sono arrivati, [[g:annulla|Annulla]] toglie la segnalazione, con il motivo scritto: la quota torna da pagare e la persona viene avvisata con quel motivo. Incassato per sbaglio? [[g:annulla|Annulla incasso]] lo riporta indietro: indichi quanto è arrivato davvero e perché; se c’era una segnalazione scegli se torna da confermare o se si toglie (e allora la persona viene avvisata). Il credito usato torna credito. Quando qualcuno segnala un pagamento, a chi gestisce la cassa arriva una notifica con chi, quanto, come e quando: «✓ Conferma» registra l’incasso da lì, «Controlla» apre la cassa.' },
      { titolo: 'Credito', testo: '[[p:incassa|Registra versamento]] tiene dei soldi come credito della persona; [[g:pagamenti|Restituisci]] glieli rende.' },
      { titolo: 'Come si paga', testo: 'I metodi della tua cassa: [[g:aggiungi|Aggiungi metodo]] o [[g:modifica|Modifica]], con IBAN, link, e se li usano anche le squadre esterne.' },
      { titolo: 'Movimenti a mano', testo: '[[p:incassa|Registra entrata]] per i soldi che non hanno un pagante (un fondo iniziale, un contributo), [[g:pagamenti|Registra uscita]] per le spese. Entrano nel saldo e nel registro in fondo alla pagina, dove si correggono.' },
      { titolo: 'PayPal «beni e servizi»', testo: 'Se PayPal si è tenuto la tariffa, mentre incassi o dopo con la matita nel registro spunta **Pagato come «beni e servizi»**: in cassa entra il netto, e per chi ha pagato la quota resta saldata per intero.' },
    ],
    parole: 'cassa corso incassi gestore credito saldo entrata uscita fondo iniziale',
  },
  {
    percorso: '/admin/metodi',
    chiave: 'metodi',
    area: 'Soldi',
    titolo: 'Metodi di pagamento',
    cosa: 'Stanno in cima alla Cassa del club. Con cosa si pagano le quote del club: nome, descrizione e istruzioni (IBAN, link PayPal o Satispay…).',
    perChi: 'Admin',
    passi: [
      { titolo: 'Con cosa si paga', testo: 'Scegli il tipo e compaiono i suoi campi: **Bonifico** chiede intestatario e IBAN (controllato mentre salvi), **PayPal** e **Satispay** il link. Chi paga trova il pulsante che apre il link, o quelli per copiare IBAN, intestatario e causale. Un avviso giallo dice se manca qualcosa.' },
      { titolo: 'PayPal e Satispay Business', testo: 'Scegli **Business collegato** invece di «Solo il link». Per PayPal servono Client ID e Secret (developer.paypal.com, «Apps & Credentials», «Live»); per Satispay il token di attivazione (business.satispay.com, «Negozi online»). Si controllano mentre salvi e restano cifrate. Chi paga preme «Paga con …», trova l’importo già scritto e la quota si salda da sola, senza conferma di chi tiene la cassa e con la tariffa di PayPal già tolta. Chi era convocato passa titolare, e un rinnovo a cui mancava solo la quota si completa. Se paga due volte, il di più diventa suo credito. Con le chiavi di prova il metodo lo vede solo chi configura, che può fare un pagamento finto. I rimborsi si fanno dal sito di PayPal o Satispay.' },
      { titolo: 'Allegato obbligatorio', testo: 'Chi segnala di aver pagato con questo metodo deve allegare un file, col titolo che scegli (es. «Ricevuta» per il bonifico). Chi conferma lo apre accanto al pagamento.' },
      { titolo: 'Aggiungere', testo: '[[p:aggiungi|Aggiungi metodo]]; per cambiarne uno [[g:modifica|Modifica]].' },
      { titolo: 'Le spunte', testo: '**Chi paga può dichiararlo da sé**: chi paga lo segnala da solo (la segreteria conferma comunque). **Lo usano anche le squadre esterne**: lo vedono le collegate per versare la loro parte.' },
    ],
    parole: 'paypal iban satispay bonifico contanti metodi',
  },
  {
    percorso: '/admin/tariffe',
    chiave: 'tariffe',
    area: 'Soldi',
    titolo: 'Tariffario',
    cosa: 'Le voci con cui si compongono le quote: quota associativa, tessera, partita, giocata dei nuovi, noleggi…',
    perChi: 'Admin',
    passi: [
      { titolo: 'Aggiungere e cambiare', testo: '[[p:aggiungi|Aggiungi tariffa]] e [[g:modifica|Modifica]]. Il tariffario vale per una stagione.' },
      { titolo: 'Usi', testo: 'Ogni voce dice dove si usa: nelle quote di un’attività compaiono solo quelle giuste. Una voce **al giorno** conta per ogni giorno dell’attività; una voce **polizza** paga la polizza giornaliera. Il prezzo del kit a noleggio dei nuovi è la voce con l’uso **Noleggio attrezzatura**; quanti kit ci sono si scrive nell’attività.' },
    ],
    parole: 'listino prezzi voci quote tariffe',
  },
  {
    percorso: '/admin/casse',
    chiave: 'casse',
    area: 'Soldi',
    titolo: 'Casse private',
    cosa: 'Le casse accanto a quella del club (es. un istruttore): chi le gestisce e come si paga.',
    perChi: 'Segreteria',
    passi: [
      { titolo: 'Casse personali', testo: 'Ognuno può crearsi la sua dal proprio profilo, se il suo ruolo ha «Crearsi una cassa personale»: qui compaiono con scritto di chi sono. Come per le altre si vedono i totali, non chi ha pagato.' },
      { titolo: 'Creare', testo: '[[p:aggiungi|Nuova cassa]]; poi, sulla cassa, scegli la persona e [[g:aggiungi|Abilita]] per farne un gestore. Il gestore trova la cassa nel suo menu e conferma i pagamenti da lì. [[g:modifica|Modifica]] per nome e metodi.' },
    ],
    parole: 'casse istruttore corso',
  },
  {
    percorso: '/admin/ordini',
    chiave: 'ordini',
    area: 'Soldi',
    titolo: 'Ordini',
    cosa: 'Il merchandising ordinato dalla squadra e quanti pezzi chiedere al fornitore.',
    perChi: 'Segreteria',
    passi: [
      { titolo: 'Il giro', testo: 'In alto i pezzi da ordinare al fornitore, sommati per voce, e il valore delle quote. Mandato l’ordine, premi [[p|Chiudi il giro]]: gli ordini passano a «ordinato al fornitore» e il riepilogo riparte da zero.' },
      { titolo: 'Quello che è già in casa', testo: 'Se in **Magazzino** ci sono abbastanza pezzi, l’ordine non passa dal fornitore: si legge «in casa, da consegnare» e il suo pulsante è [[g:freccia|consegnato]]. I pezzi vanno a chi ha ordinato per primo.' },
    ],
    parole: 'ordini fornitore merchandising giro',
  },
  // ------------------------------------------------------------ comunicazione
  {
    percorso: '/bacheca',
    chiave: 'bacheca',
    area: 'Comunicazione',
    titolo: 'Bacheche',
    cosa: 'Le comunicazioni che restano: si sa quando sono uscite e chi le ha lette. Ogni bacheca ha i suoi lettori e chi ci scrive.',
    passi: [
      { titolo: 'Leggere', testo: 'Apri una bacheca dal menu o da qui. Sotto ogni messaggio metti una reazione o [[g:commento|Rispondi]]; con @ nomini qualcuno e gli arriva una notifica.' },
      { titolo: 'Scrivere', testo: 'Chi scrive in una bacheca ha [[p:aggiungi|Scrivi]]: il messaggio nasce in bozza e parte, con la notifica, quando premi [[p|Rilascia]]. Il pulsante [[g|3/12 letto]] mostra chi l’ha ricevuto e chi l’ha letto.' },
      { titolo: 'Documenti', testo: 'In **Documenti** chi scrive [[g:carica|Carica]] PDF, immagini o file Office, e li richiama nei messaggi con la @.' },
      { titolo: 'Per l’admin', testo: '[[p:aggiungi|Nuova bacheca]] e [[g:impostazioni|Configura]]: nome, chi la legge, chi ci scrive e chi modera.' },
    ],
    parole: 'annunci news comunicazioni bacheca messaggi letto',
  },
  {
    percorso: '/chat',
    chiave: 'chat',
    area: 'Comunicazione',
    titolo: 'Chat',
    cosa: 'I messaggi fra persone, nei gruppi e nelle attività. Le legge solo chi è dentro, tranne quelle aperte delle attività.',
    passi: [
      { titolo: 'Le chat che ci sono già', testo: 'Ogni attività ha la sua: ci entri rispondendo «ci sono» o «forse», ed esci se non vieni. Quella degli allenamenti di solito è **aperta**: la leggi anche se non partecipi. Poi la **Rosa** della stagione, per chi è in squadra, e **Nuovi**. La chat di un’attività si archivia un mese dopo.' },
      { titolo: 'Dall’attività', testo: 'Sulla sua card, e nella scheda vicino a [[g:condividi|Condividi]], c’è [[g:chat|Chat]], con quanti messaggi hai da leggere. Se non c’è, la chat è di chi partecipa: rispondi «ci sono» o «forse» e compare. Se non partecipi, da una chat aperta le notifiche non ti arrivano: le accendi con la campanella. Dentro la scheda ci sono gli ultimi messaggi e la casella per rispondere: per rileggere il resto, «Apri la chat».' },
      { titolo: 'Aprirne una', testo: '[[p:aggiungi|Nuova chat]]: una persona, o un gruppo con il suo nome. Chi crea il gruppo lo amministra. I nuovi stanno in un gruppo a parte, e li trova solo chi ha il permesso di vederli. Un nuovo risponde a chi gli scrive, ma non comincia lui.' },
      { titolo: 'Su un messaggio', testo: 'Toccalo (sul computer: tasto destro), per rispondere, reagire, copiarlo, tenerlo in cima, segnalarlo; se è tuo anche per cambiarlo, eliminarlo e vedere chi l’ha letto. Una spunta: inviato. Due: letto.' },
      { titolo: 'Allegare', testo: 'La graffetta manda [[g:immagine|Galleria]], [[g:campi|Posizione]], [[g:certificato|Documento]] (anche ZIP e mappe), [[g:sondaggio|Sondaggio]] e [[g:calendario|Attività]], a cui si risponde «ci sono» direttamente dalla chat; sul telefono la fotocamera scatta subito. La faccina apre le emoticon e le GIF. Nella chat di un’attività i documenti vanno anche fra i suoi allegati.' },
      { titolo: 'Chi c’è, documenti, notifiche', testo: 'Tocca il nome della chat, in alto. Da lì si silenzia, e chi la amministra aggiunge e toglie persone.' },
      { titolo: 'Chi può leggere', testo: 'Solo chi è nella chat, nemmeno l’admin da fuori. Quella **aperta** di un’attività la legge e ci scrive chi vede l’attività; quella **riservata**, come per le gare, solo chi partecipa. Un messaggio segnalato arriva al moderatore da solo, senza il resto.' },
      { titolo: 'Rispondere, inoltrare, condividere', testo: 'Trascina un messaggio a destra per citarlo, a sinistra per inoltrarlo in un’altra chat. Foto, documenti, vocali, posizioni e collegamenti hanno accanto il pulsante [[g:inoltra|Inoltra]]. Toccandolo trovi anche **Condividi con un’altra app**: i file che il telefono non passa da solo, come certi ZIP, finiscono fra i download e da lì si aprono con l’app che serve, per esempio ATAK.' },
      { titolo: 'Sceglierne più d’uno', testo: 'Tieni premuto in un punto qualsiasi della riga di un messaggio, o dal suo menu **Seleziona più messaggi**: poi ogni tocco ne aggiunge o ne toglie uno, e [[g:inoltra|Inoltra]] in basso li manda insieme, nello stesso ordine. Con uno solo, i tre puntini [[g:puntini]] in alto aprono il suo menu: sul telefono è la strada per le foto. I sondaggi restano nella loro chat.' },
      { titolo: 'Sfondo e tema', testo: 'Dai tre puntini [[g:puntini]] di una chat scegli il disegno di sfondo, il suo colore, se vederla chiara o scura e il colore dei messaggi. [[v|Questa chat]] cambia solo quella, [[v|Tutte le chat]] le altre; dai tre puntini accanto alla ricerca si cambia per tutte. Lo vedi solo tu.' },
      { titolo: 'Sondaggi', testo: 'Graffetta, poi [[g:sondaggio|Sondaggio]]: [[v|Nuovo]] apre il modulo dei sondaggi, [[v|Già creato]] ne manda uno che c’è già. Quello fatto per la chat lo vota chi è dentro, e sta anche nella pagina [[v|Sondaggi]].' },
      { titolo: 'Chi scrive', testo: 'Tocca la faccia o il nome: banner, frase, recapiti, le chat in comune e [[g:profilo|Profilo]].' },
      { titolo: 'Vocali', testo: 'Tieni premuto [[g:microfono|il microfono]] e parla: lasciandolo, parte. Scorri in su per bloccarlo e parlare a mani libere, a sinistra per annullare.' },
      { titolo: 'Chi è, e cosa c’è', testo: 'Nei gruppi, sotto al nome, c’è quanti sono online adesso. Toccando il nome si apre la scheda: la persona, le notifiche, le foto, i documenti e le chat che avete in comune. I tre puntini [[g:puntini]] accanto hanno le stesse cose a portata di mano.' },
      { titolo: 'Per chi le gestisce', testo: 'I tre puntini [[g:puntini]] accanto alla ricerca: chi aggiungere alle chat dei nuovi e della rosa (in quella dei nuovi entra solo chi ha il permesso di vederli), e la chiave di GIPHY per le GIF.' },
    ],
    parole: 'messaggi whatsapp telegram gruppo privata vocale gif foto sondaggio sfondo colore tema online inoltra seleziona silenzia spunte rosa nuovi',
  },
  {
    percorso: '/sondaggi',
    chiave: 'sondaggi',
    area: 'Comunicazione',
    titolo: 'Sondaggi',
    cosa: 'Domande alla squadra: trovare una data, sapere chi viene, prendere una decisione, scegliere fra più cose.',
    passi: [
      { titolo: 'Votare', testo: 'In [[v|Aperti]] trovi quelli [[b:warn|da rispondere]]. Apri il sondaggio e tocca la tua risposta: si salva subito, e finché è aperto puoi cambiarla. Se manca la tua scelta, scrivila e premi [[g:aggiungi|Proponi]]. Con **voto segreto** si vedono i conti, non chi ha votato cosa.' },
      { titolo: 'Risultati', testo: '[[v|Storico]] tiene quelli chiusi, con la risposta che ha vinto.' },
      { titolo: 'Crearne uno (admin e Team Leader)', testo: '[[p:aggiungi|Nuovo sondaggio]]: scegli il tipo — Trovare una data, Sapere chi viene, Prendere una decisione, Scegliere fra cose — e premi [[p:aggiungi|Apri il sondaggio e avvisa]].' },
      { titolo: 'Dal risultato all’attività', testo: 'Su «Trovare una data» o «Sapere chi viene», chi gestisce il sondaggio trova [[p|Crea l’attività]]: nasce in bozza con la data che ha vinto e dentro chi ha detto di esserci. [[g|Chiudi]] ferma il voto e lo manda nello storico, [[g|Riapri]] lo riprende, [[g:modifica|Modifica]] cambia domanda e risposte.' },
      { titolo: 'Dall’invito di un’altra squadra', testo: 'Un sondaggio «Partecipiamo?» aperto da un invito: accettando l’invito, chi ha detto «ci sono» è già segnato presente e chi ha detto «forse» fra i forse.' },
    ],
    parole: 'votazione domanda date voto decisione',
  },
  {
    percorso: '/segnalazioni',
    chiave: 'segnalazioni',
    area: 'Comunicazione',
    titolo: 'Segnalazioni',
    cosa: 'Per raccontare un problema o una proposta a chi gestisce il club: la leggono solo l’admin e i moderatori, e puoi restare anonimo.',
    passi: [
      { titolo: 'Scrivere', testo: 'Scegli un **canale** (es. Tornei, Comportamenti, Idee), scrivi di cosa si tratta, aggiungi foto o documenti se servono. In **Come la firmi** scegli col tuo nome o anonima: anonima, il nome non lo vede nessuno, nemmeno l’admin. Poi [[p:rilascia|Invia la segnalazione]].' },
      { titolo: 'Seguirla', testo: 'In **Le tue segnalazioni aperte** vedi lo stato e le risposte: ti arrivano anche se era anonima, e puoi rispondere con [[p:commento|Invia]]. Chiusa, scende nello storico.' },
      { titolo: 'Per chi gestisce', testo: 'Rispondi a chi ha segnalato, chiudi o riapri la segnalazione, oppure [[g:avvisi|Crea sondaggio]] per chiedere il parere della squadra. L’admin crea i canali con [[p:aggiungi|Nuovo canale]].' },
    ],
    parole: 'problema proposta reclamo anonimo segnalare',
  },
  {
    percorso: '/note',
    chiave: 'note',
    area: 'Comunicazione',
    titolo: 'Note',
    cosa: 'I tuoi appunti su persone e attività: li leggi solo tu, nemmeno l’admin li vede.',
    perChi: 'Chi ha un incarico',
    passi: [
      { titolo: 'Scrivere', testo: '[[p:aggiungi|Nuova nota]] qui, oppure dalla scheda di una persona o di un’attività, dove nasce già collegata. Nell’elenco dei partecipanti c’è [[g:bozza|Nota]] accanto a ognuno: il numero dice quante ne hai già.' },
      { titolo: 'Ritrovarle', testo: 'Cerca nel titolo o nel testo; [[g:modifica|Modifica]] per correggerne una.' },
    ],
    parole: 'appunti privati note',
  },
  {
    percorso: '/admin/messaggi',
    chiave: 'messaggi',
    area: 'Comunicazione',
    titolo: 'Messaggi WhatsApp',
    cosa: 'Compleanni, promemoria e solleciti su WhatsApp, mandati dal tuo numero.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Collegamento', testo: 'Collega il tuo WhatsApp; [[g:riapri|Aggiorna rubrica]] rilegge i contatti, [[d:esci|Scollega]] lo stacca.' },
      { titolo: 'Preparare i messaggi', testo: '[[g:calendario|Prepara quelli di oggi]], [[g:pagamenti|Solleciti quote]] mettono in coda i messaggi (quelli del certificato in scadenza sono in Certificati medici → WhatsApp); [[p:rilascia|Manda tutti (5)]] li invia uno alla volta.' },
      { titolo: 'Modelli', testo: '[[p:aggiungi|Nuovo modello]] per scrivere i testi che usa.' },
    ],
    parole: 'whatsapp messaggi automatici solleciti compleanni',
  },
  // ------------------------------------------------------------ amministrazione
  {
    percorso: '/admin/inviti',
    chiave: 'invio-richieste',
    area: 'Amministrazione',
    titolo: 'Invio richieste di iscrizione',
    cosa: 'Per mandare il modulo d’iscrizione della stagione: a chi rinnova e ai nuovi.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'Inviare', testo: 'Scrivi il testo che leggeranno, spunta i destinatari (già tesserati, tesserati in passato, nuovi contatti) e premi [[p|Invia a 3 operatori]]. Passano in «attesa compilazione» e trovano il modulo nella loro pagina.' },
    ],
    parole: 'iscrizione rinnovo modulo stagione',
  },
  {
    percorso: '/admin/richieste',
    chiave: 'richieste',
    area: 'Amministrazione',
    titolo: 'Richieste di iscrizione',
    cosa: 'I moduli compilati, da accettare o rifiutare.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'Decidere', testo: 'Controlla i dati, la quota e la validità, poi [[p:approva|Accetta in squadra]]: genera la quota da incassare e prepara la riga della tessera. Oppure [[d:rifiuta|Rifiuta]] con un motivo, che resta a storico.' },
      { titolo: 'Storico', testo: 'Sotto, **Tutte le iscrizioni** della stagione con il loro stato.' },
    ],
    parole: 'iscrizione moduli accettare squadra',
  },
  {
    percorso: '/admin/certificati',
    chiave: 'certificati-admin',
    area: 'Amministrazione',
    titolo: 'Certificati medici',
    cosa: 'I certificati di tutti: da vagliare, in scadenza, scaduti, e chi non l’ha mai caricato.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'I filtri', testo: 'Si apre su **Da guardare**: i certificati da vagliare, gli scaduti e quelli in scadenza, senza chi ha già rinnovato. Se non c’è niente, lo dice e mostra i prossimi a scadere. Poi Da vagliare, In scadenza, Scaduti, Senza certificato, Validi, Tutti.' },
      { titolo: 'Vagliare', testo: '[[g:apri|Apri allegato]] per guardarlo, poi [[p:approva|Approva]] o [[d:rifiuta|Rifiuta]] col motivo.' },
      { titolo: 'Caricare per qualcuno', testo: '[[p:carica|Carica per un operatore]] se il certificato te l’hanno dato a mano. [[g:scarica|Scarica tutti]] prende i file in un archivio solo.' },
      { titolo: 'Le schede', testo: 'In cima: **Certificati** (l’elenco), **Mail** (le email automatiche), per l’admin **WhatsApp** (i messaggi del certificato in scadenza) e **Log**.' },
      { titolo: 'Il log', testo: 'In **Log** c’è tutto quello che è partito per i certificati, dal più recente: le email (all’approvazione e prima della scadenza), i messaggi WhatsApp e gli avvisi automatici di scadenza mandati alla persona come notifica. Per ognuno: quando, di chi è il certificato, a chi è andato e cosa diceva; in rosso quello che non è partito e perché. Si filtra per tipo e si cerca una persona.' },
      { titolo: 'Email all’approvazione', testo: 'In **Mail**, [[g:aggiungi|Nuova email]] con «Quando approvi il certificato»: parte appena premi Approva, ai destinatari che scegli (la persona, anche se non ha verificato l’email, e altri indirizzi separati da virgola), col file del certificato in allegato se lo spunti.' },
      { titolo: 'Email prima della scadenza', testo: 'Sempre in **Mail**, «Prima della scadenza» con i giorni: crea un’email per ogni tappa (per esempio 30, 10 e 0, il giorno stesso), ognuna col suo testo. Partono di giorno; con più tappe parte quella raggiunta, e chi ha già rinnovato non riceve niente.' },
      { titolo: 'I segnaposto', testo: 'Nell’oggetto e nel testo tocca un segnaposto — {nome}, {cognome}, {codiceFiscale}, {scadenza}, {giorni}… — e si scrive dove sei: quando l’email parte diventa il dato vero. Il testo si scrive in **Markdown** (**grassetto**, elenchi, link), in **HTML** (una pagina tua, con la grafica che vuoi) o in testo semplice, e accanto c’è l’**anteprima** coi dati di una persona d’esempio; passando dal Markdown all’HTML il testo si converte da solo. Sopra la casella del Markdown ci sono gli strumenti: [[g|B]] grassetto, [[g|I]] corsivo, titoli, citazione, elenchi, link, riga e pulsante. Spuntando **✦ Stile della squadra** l’email parte nella cornice del gestionale — nome in cima, firma con logo, nome e motto, riga «email automatica, non rispondere» — messa al momento dell’invio: il tuo testo resta Markdown, com’è. **✦ Stile della squadra a tutte** la accende su tutte in un colpo. Il pulsante **Vai ai miei certificati** lo metti tu dove vuoi con «+ Pulsante»: porta dritto alla pagina dei certificati (dopo l’accesso, se serve). [[g|Mandami una prova]] la manda a te con l’ultimo certificato approvato come esempio. Sotto, **Ultime partite** dice a chi è andata e se qualcosa non è partito.' },
      { titolo: 'WhatsApp', testo: 'I modelli dei messaggi per il certificato in scadenza, [[g:certificato|Prepara i certificati in scadenza]] per metterli in coda e [[p:rilascia|Manda tutti]] per mandarli. Il numero si collega in Messaggi.' },
    ],
    parole: 'certificati approvare scadenza vagliare email mail allegato segnaposto whatsapp promemoria log registro inviati',
  },
  {
    percorso: '/admin/tessere',
    chiave: 'tessere',
    area: 'Amministrazione',
    titolo: 'Tessere FIGT',
    cosa: 'Le tessere le emette la federazione: qui si importano dal portale e si abbinano alle persone.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'Collegare il portale', testo: 'Utenza e password del portale federale si impostano in La mia squadra → Collegamenti esterni: da qui [[g:collegamento|Collega il portale]] porta lì.' },
      { titolo: 'Importare', testo: '[[p:tessera|Importa dal portale]] legge le tessere dell’anno; [[p:operatori|Importa anagrafiche]] prende i dati completi dei tesserati. Sono solo letture: sul portale non cambia niente.' },
      { titolo: 'Abbinare', testo: 'Le tessere che non si attribuiscono con certezza restano da abbinare: [[g:operatori|Proponi abbinamenti]] suggerisce a chi.' },
    ],
    parole: 'figt tessera federazione portale asnwg',
  },
  {
    percorso: '/admin/polizze',
    chiave: 'polizze',
    area: 'Amministrazione',
    titolo: 'Polizze giornaliere',
    cosa: 'Chi viene da fuori nelle attività in programma, e chi va ancora assicurato.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'Assicurare', testo: 'Per ogni ospite vedi se la quota è saldata e se i dati sono completi. Quando è pronto, [[g:tessera|Assicura]] attiva la polizza sul portale. I soci non compaiono: hanno la tessera annuale.' },
      { titolo: 'Automatiche', testo: 'Si possono attivare da sole poco prima dell’attività. Ogni card dice se per quella attività partono **automatiche** o vanno fatte **a mano** («· generale» se lo decide l’impostazione generale); il pulsante [[g:impostazioni|Automatiche]] sulla card la cambia solo per quella attività.' },
      { titolo: 'Il numero nel menu', testo: 'Si accende solo quando serve qualcuno, e solo per le attività vicine: da quanti giorni prima lo scegli in **Quando avvisare** (di partenza 14). Per le attività **a mano** conta le polizze pronte da fare; per quelle **automatiche** quelle che mancano, se in cassa non bastano.' },
    ],
    parole: 'assicurazione polizza giornaliera ospiti',
  },
  {
    percorso: '/admin/assicurazioni',
    chiave: 'assicurazioni-emesse',
    area: 'Amministrazione',
    titolo: 'Assicurazioni emesse',
    cosa: 'Tutte le polizze giornaliere fatte: chi è coperto, per quale attività e giorno, i numeri di polizza, chi le ha stipulate e quando.',
    perChi: 'Amministrazione',
    passi: [
      { titolo: 'Valida o scaduta', testo: 'Una polizza vale fino all’ora scritta dal portale; se non c’è, fino a mezzanotte del giorno coperto.' },
      { titolo: 'Stipulata da', testo: 'Chi ha premuto Assicura, oppure «in automatico» se è partita da sola poco prima dell’attività.' },
    ],
    parole: 'assicurazioni polizze elenco storico stipulate',
  },
  {
    percorso: '/assicurazioni',
    chiave: 'mie-assicurazioni',
    area: 'Operativo',
    titolo: 'Mie assicurazioni',
    cosa: 'La polizza giornaliera che ti copre quando giochi senza tessera annuale: i numeri da dare se succede qualcosa in campo.',
    passi: [
      { titolo: 'Valide', testo: 'In cima quella di oggi (o di un giorno che deve venire). Il pallino nel menu la conta finché vale, poi si spegne da solo.' },
      { titolo: 'Quanto vale', testo: 'Fino all’ora scritta sulla polizza; se non c’è, fino a mezzanotte del giorno coperto. Poi passa nello storico.' },
      { titolo: 'Cosa c’è', testo: 'Il numero della polizza prova, quello della polizza infortuni AIG, il giorno coperto e i tuoi dati di assicurato.' },
    ],
    parole: 'assicurazione polizza giornaliera prova infortuni aig copertura nuovi',
  },
  {
    percorso: '/admin/segnalazioni',
    chiave: 'messaggi-segnalati',
    area: 'Amministrazione',
    titolo: 'Messaggi segnalati',
    cosa: 'I commenti che qualcuno ha trovato fuori posto, col motivo.',
    perChi: 'Moderatori e admin',
    passi: [
      { titolo: 'Decidere', testo: '[[g|Va bene così]] lo lascia dov’è, [[d|Togli il messaggio]] lo rimuove.' },
    ],
    parole: 'moderazione commenti segnalati',
  },
  {
    percorso: '/admin/tipologie',
    chiave: 'tipologie',
    area: 'Amministrazione',
    titolo: 'Tipologie di attività',
    cosa: 'Partita, allenamento, riunione…: le voci della tendina quando crei un’attività, con il loro colore e le loro regole.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Aggiungere', testo: '[[p:aggiungi|Aggiungi tipologia]] e [[g:modifica|Modifica]]: nome e colore nel calendario.' },
      { titolo: 'Le regole', testo: '**Richiede il certificato** (e **agonistico**, se il non agonistico non basta); **Riservata alla squadra**: non si rilascia a tutti; **Prevede titolari e riserve**: il Team Leader compone la formazione; **È una riunione**: si crea al volo da un’attività; **Chat aperta**: la legge chi vede l’attività, spenta solo chi partecipa.' },
    ],
    parole: 'tipi categorie colori calendario tipologie',
  },
  {
    percorso: '/admin/campi',
    chiave: 'campi',
    area: 'Amministrazione',
    titolo: 'Campi da gioco',
    cosa: 'I luoghi dove si gioca, divisi per la squadra che li gestisce.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Aggiungere', testo: '[[p:aggiungi|Aggiungi campo]] con indirizzo e posizione; [[g:campi|Mappa]] per vederlo, [[g:modifica|Modifica]] per correggerlo.' },
      { titolo: 'Posizione', testo: 'Le coordinate del campo diventano il punto P · Parcheggio sulla mappa dell’attività.' },
    ],
    parole: 'luoghi campi mappa coordinate',
  },
  {
    percorso: '/admin/stagioni',
    chiave: 'stagioni',
    area: 'Amministrazione',
    titolo: 'Stagioni',
    cosa: 'L’anno sportivo: dentro ci stanno iscrizioni, tessere, tariffario e attività.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Nuova stagione', testo: '[[p:aggiungi|Nuova stagione]] con le date, poi [[p:rilascia|Apri]]: diventa la stagione in corso. Con **Azzera la rosa** spuntata (è il modo normale) chi era in squadra passa in «da riconfermare» e rientra con una nuova richiesta di iscrizione.' },
      { titolo: 'Rosa', testo: '[[g:operatori|Ricostruisci la rosa]] per una stagione passata: segni chi c’era.' },
    ],
    parole: 'anno sportivo stagione rosa',
  },
  {
    percorso: '/admin/statistiche',
    chiave: 'statistiche',
    area: 'Amministrazione',
    titolo: 'Statistiche',
    cosa: 'L’andamento della stagione: atleti, eventi, affluenza, cassa, presenze per persona, campi, tipologie e incassi.',
    perChi: 'Admin',
    passi: [{ titolo: 'Grafici', testo: 'Si leggono dall’alto: i numeri di sintesi, poi gli eventi per mese, la copertura media e i certificati in regola, e i dettagli.' }],
    parole: 'numeri grafici presenze affidabilità statistiche',
  },
  {
    percorso: '/admin/magazzino',
    chiave: 'magazzino',
    area: 'Amministrazione',
    titolo: 'Magazzino',
    cosa: 'Quello che il team ha in casa e quello che ha ordinato al fornitore.',
    perChi: 'Segreteria',
    passi: [
      { titolo: 'Articoli', testo: '[[p:aggiungi|Aggiungi articolo]]; [[g|Rettifica]] corregge la giacenza, [[g|Modifica]] i dati.' },
      { titolo: 'Riordini', testo: '[[p:carrello|Nuovo riordino]], [[g:aggiungi|Aggiungi riga]], [[g:incassa|Paga]] e, quando arriva, [[g|Ricevi la merce]]. Un acquisto registrato in cassa può caricare la merce qui.' },
    ],
    parole: 'scorte giacenze riordino magazzino',
  },
  {
    percorso: '/admin/ruoli',
    chiave: 'ruoli',
    area: 'Amministrazione',
    titolo: 'Ruoli',
    cosa: 'Chi può fare cosa: ogni ruolo è un elenco di azioni, pagina per pagina. I ruoli si sommano: una persona può averne più d’uno.',
    perChi: 'Chi gestisce i ruoli (di partenza, l’Admin)',
    passi: [
      { titolo: 'I ruoli', testo: 'Ogni card dice a cosa serve il ruolo, quante azioni permette e quante persone ce l’hanno. [[b:danger|Admin]] può sempre tutto e non si modifica.' },
      { titolo: 'Modificarne uno', testo: 'Apri il ruolo: l’albero delle azioni è diviso per aree (Calendario, Persone, Pagamenti…) e pagine. Spunta quello che può fare; alcune azioni hanno tre scelte — **No**, **Solo le sue** (per esempio le attività di cui è referente) e **Su tutto**. [[g|Tutto]] e [[g|Niente]] fanno un’area intera. Poi [[p:salva|Salva il ruolo]].' },
      { titolo: 'Nuovo ruolo', testo: '[[p:aggiungi|Nuovo ruolo]]: un nome, e si parte da zero o dalla copia di un altro (es. «Segreteria, ma senza magazzino»). I ruoli creati si possono eliminare.' },
      { titolo: 'Fabbrica', testo: 'I ruoli di partenza non si eliminano: si modificano e, da dentro, [[g:riapri|Ripristina le impostazioni di fabbrica]] li riporta com’erano.' },
      { titolo: 'Chi può cosa e registro', testo: '**Chi può cosa** mette le azioni contro i ruoli in una tabella sola. **Registro**: ogni modifica, con chi l’ha fatta e quando.' },
      { titolo: 'Assegnarli', testo: 'Dalla scheda della persona, in **Ruoli, stato e accesso**, o a più persone insieme da Operatori → Tutti. Un ruolo che dà più poteri di quelli che hai lo assegna solo un Admin.' },
      { titolo: 'Vedi come', testo: 'Dalla scheda di una persona, [[g:profilo|Vedi come]] mostra l’app come la vede lei: menu, pagine, pulsanti. Quello che fai resta a nome tuo; [[g|Torna a te]] nella fascia in alto.' },
    ],
    parole: 'permessi incarichi ruoli admin',
  },
  {
    percorso: '/admin/sistema',
    chiave: 'sistema',
    area: 'Amministrazione',
    titolo: 'Stato del sistema',
    cosa: 'Come sta il gestionale e quanto disco usa: i controlli di salute, i grafici dello spazio, l’alleggerimento dei file e l’archivio degli anni passati.',
    perChi: 'Admin',
    passi: [
      { titolo: 'I numeri in cima', testo: '**Disco usato** (verde fino all’80%, giallo fino al 90%, poi rosso), quanto pesano **allegati** e **database**, e quanto ha fatto **risparmiare** l’alleggerimento dei file.' },
      { titolo: 'I controlli', testo: 'Database, disco, lavori automatici, alleggerimento dei PDF, posta, WhatsApp, guasti nelle pagine, memoria: ognuno con [[b:ok|✓ ok]], [[b:warn|! attenzione]] o [[b:danger|✕ guasto]] e il perché. Se i lavori automatici si fermano, avvisi e certificati sono fermi.' },
      { titolo: 'I grafici', testo: 'Come è occupato il disco, come cresce negli ultimi 90 giorni (una misura al giorno), gli allegati per anno e per tipo, le tabelle più grandi del database. Passando sopra una linea si legge il valore di quel giorno. [[g:riapri|Misura adesso]] rifà la misura.' },
      { titolo: 'Alleggerimento', testo: 'PDF e foto si alleggeriscono da soli quando si caricano. Per quelli caricati prima c’è [[p:scarica|Alleggerisci quelli già caricati]]: lavora per 40 secondi alla volta, e se ne restano si preme di nuovo.' },
      { titolo: 'Archivio degli anni', testo: 'Per ogni anno: file, PDF, peso e quanti sono ancora da alleggerire. [[g:scarica|Scarica l’archivio]] dà uno zip con tutti gli allegati dell’anno e l’indice, da tenere fuori dal server.' },
    ],
    parole: 'sistema disco spazio salute health database allegati alleggerire pdf archivio anni grafici',
  },
  {
    percorso: '/admin/app',
    chiave: 'app-collegate',
    area: 'Amministrazione',
    titolo: 'App collegate',
    cosa: 'Le app esterne (un gioco, un sito di tornei) che fanno entrare le persone con l’account del gestionale: «Accedi con …». Il gestionale fa da fornitore di identità con OpenID Connect.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Aggiungere un’app', testo: '[[p:aggiungi|Nuova app]]: un nome (lo legge la persona quando le si chiede il permesso), gli indirizzi di ritorno esatti e il tipo. Con un suo server riceve un **client_secret**, mostrato una volta sola: copialo subito. Solo nel browser o sul telefono non ha segreto, e si protegge con PKCE.' },
      { titolo: 'Collegarla', testo: 'A chi programma l’app servono l’emittente (o l’indirizzo «Configurazione»), il **client_id** e il segreto. Qualsiasi libreria OpenID Connect sa fare il resto. Gli ambiti sono openid, profile (nome, callsign), email, squadra (squadra, stato, ruoli).' },
      { titolo: 'Cosa vede la persona', testo: 'La prima volta entra (se non è già dentro) e le si chiede il permesso, dicendo cosa saprà l’app; dopo torna subito all’app. Dal suo profilo, in «App collegate», toglie l’accesso quando vuole.' },
      { titolo: 'Spegnere o cambiare', testo: '[[g:modifica|Modifica]] per nome, indirizzi e «Attiva»; [[g:chiave|Nuovo segreto]] se quello vecchio è finito dove non doveva (va cambiato anche nell’app); il cestino la elimina.' },
    ],
    parole: 'app collegate openid oidc oauth accedi con login identità sso gioco torneo client secret',
  },
  {
    percorso: '/admin/errori',
    chiave: 'guasti',
    area: 'Amministrazione',
    titolo: 'Guasti',
    cosa: 'Gli errori capitati nei browser della squadra, con cosa si stava facendo: servono a chi aggiusta il gestionale.',
    perChi: 'Admin',
    passi: [{ titolo: 'Pulire', testo: '[[g|Pulisci i guardati]] toglie quelli già visti.' }, { titolo: 'Con l’assistente', testo: 'Un assistente collegato può leggerli e segnarli guardati per conto dell’admin. Non riceve i nomi delle persone né i link per entrare.' }],
    parole: 'errori bug guasti',
  },
  // ------------------------------------------------------------ altre squadre
  {
    percorso: '/admin/squadre',
    chiave: 'squadre',
    area: 'Altre squadre',
    titolo: 'Squadre esterne',
    cosa: 'Le squadre che conosciamo: recapiti, campi che gestiscono, inviti e collegamento.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Aggiungere', testo: '[[p:aggiungi|Aggiungi squadra]] a mano, oppure [[g:scarica|Importa da FIGT]].' },
      { titolo: 'La scheda', testo: '[[g:modifica|Modifica]] i dati, [[p:aggiungi|Aggiungi campo]] per i campi che gestisce, [[g:collegamento|Collegamenti]] per collegare il suo gestionale. L’icona della catena [[i:collegamento]] indica le squadre collegate.' },
    ],
    parole: 'squadre esterne anagrafica',
  },
  {
    percorso: '/admin/collegamenti',
    chiave: 'collegamenti',
    area: 'Altre squadre',
    titolo: 'Squadre collegate',
    cosa: 'Collegare il nostro gestionale a quello di altre squadre, per condividere attività, numeri e pagamenti.',
    perChi: 'Admin',
    passi: [
      { titolo: 'Collegarsi', testo: '[[p:aggiungi|Nuovo link]] crea un link (o QR) da mandare all’altra squadra; se il link ce l’hanno mandato loro, incollalo nella casella e premi [[p:collegamento|Continua]]. Un link non ancora usato si [[g:annulla|Revoca]].' },
      { titolo: 'Richieste arrivate', testo: 'Fra le richieste di collegamento: [[p:approva|Accetta il collegamento]] scegliendo la squadra dell’anagrafica, oppure [[g:rifiuta|Rifiuta]]. La nota dice se ci hanno proposto per una loro attività.' },
      { titolo: 'Collegamenti attivi', testo: '[[g:riapri|Riprova adesso]] se la sincronizzazione si è fermata; [[g:annulla|Scollega]] chiude il collegamento: le attività già condivise restano, congelate.' },
    ],
    parole: 'federazione collegamento link qr gestionale',
  },
  {
    chiave: 'attivita-condivise',
    area: 'Altre squadre',
    titolo: 'Attività con altre squadre',
    cosa: 'Come funzionano inviti, numeri e pagamenti con le squadre collegate.',
    passi: [
      { titolo: 'Invitare', testo: 'Nella scheda dell’attività, [[g:aggiungi|Invita una squadra]]: se è collegata l’attività arriva nel loro calendario, altrimenti nasce un link da mandare. Con [[g:chiave|Permessi]] decidi se possono modificarla e invitare altre squadre.' },
      { titolo: 'Essere invitati', testo: 'L’invito arriva in Calendario → [[v|Inviti]]: [[p:approva|Accetta]] (con la nostra tipologia e le quote), [[g:rifiuta|Rifiuta]], o [[g:grafici|Sondaggio]] per chiedere alla squadra.' },
      { titolo: 'I numeri', testo: 'I nostri presenti arrivano da soli all’organizzatore; i «forse» solo se premi [[g:forse|Manda anche i «forse»]].' },
      { titolo: 'Pagare l’organizzatore', testo: 'Solo l’admin vede quanto chiedono. [[p:incassa|Paga 20,00 €]] segnala il versamento; quando lo confermano diventa un’uscita del registro. Se poi si aggiunge qualcuno, si paga il resto.' },
      { titolo: 'Re-inviti', testo: 'Se ti lasciano invitare altre squadre, [[g:invita|Invita un’altra squadra]] propone una tua collegata: la invita l’organizzatore, collegandosi se serve.' },
    ],
    parole: 'federazione inviti ospiti organizzatore pagamenti fra squadre',
  },
];

/** Il testo senza segnaposto, con le parole che i pulsanti disegnati dicono: per cercare. */
export function testoPiano(testo: string): string {
  return testo
    .replace(SEGNAPOSTO, (_, tipo: string, arg?: string, t?: string) => {
      if (tipo === 'si') return 'ci sono';
      if (tipo === 'forse') return 'forse';
      if (tipo === 'no') return 'non ci sono';
      if (tipo === 'adesione') return 'ci sono forse non ci sono';
      if (tipo === 'x') return 'cestino elimina';
      if (tipo === 'naviga') return 'naviga';
      if (tipo === 'i') return arg === 'titolare' ? 'stellina' : '';
      return t ?? '';
    })
    .replace(/\*\*/g, '');
}

/** La voce di una pagina: vince il percorso più preciso. */
export function aiutoPer(pathname: string): VoceAiuto | null {
  let migliore: { v: VoceAiuto; peso: number } | null = null;
  for (const v of AIUTO) {
    if (!v.percorso) continue;
    const re = new RegExp(
      '^' + v.percorso.replace(/\[[^\]]+\]/g, '[^/]+').replace(/\//g, '\\/') + '(\\/.*)?$',
    );
    if (!re.test(pathname)) continue;
    // più pezzi fissi = più preciso
    const peso = v.percorso.split('/').filter((p) => p && !p.startsWith('[')).length * 10 +
      v.percorso.split('/').length;
    if (!migliore || peso > migliore.peso) migliore = { v, peso };
  }
  return migliore?.v ?? null;
}

const normale = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Cerca nell'aiuto: tutte le parole devono esserci, titolo e cosa pesano di più. */
export function cercaAiuto(testo: string): VoceAiuto[] {
  const parole = normale(testo).split(/\s+/).filter((p) => p.length > 1);
  if (parole.length === 0) return [];
  return AIUTO.map((v) => {
    const alto = normale(`${v.titolo} ${testoPiano(v.cosa)} ${v.parole ?? ''}`);
    const basso = normale(v.passi.map((p) => `${p.titolo} ${testoPiano(p.testo)}`).join(' '));
    let punti = 0;
    for (const p of parole) {
      if (alto.includes(p)) punti += 3;
      else if (basso.includes(p)) punti += 1;
      else return { v, punti: 0 };
    }
    return { v, punti };
  })
    .filter((x) => x.punti > 0)
    .sort((a, b) => b.punti - a.punti)
    .map((x) => x.v);
}
