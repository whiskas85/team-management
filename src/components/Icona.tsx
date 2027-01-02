export type NomeIcona =
  // navigazione
  | 'dashboard'
  | 'calendario'
  | 'campi'
  | 'naviga'
  | 'macchina'
  | 'stellaVita'
  | 'profilo'
  | 'certificato'
  | 'pagamenti'
  | 'operatori'
  | 'nuovi'
  | 'tessera'
  | 'scudo'
  | 'iscrizioni'
  | 'grafici'
  | 'menu'
  | 'esci'
  | 'chiudi'
  // azioni
  | 'invita'
  | 'elimina'
  | 'rilascia'
  | 'squadra'
  | 'tutti'
  | 'concludi'
  | 'annulla'
  | 'bozza'
  | 'riapri'
  | 'incassa'
  | 'approva'
  | 'rifiuta'
  | 'carica'
  | 'fotocamera'
  | 'scarica'
  | 'salva'
  | 'aggiungi'
  | 'tutto'
  | 'modifica'
  | 'occhio'
  | 'occhioChiuso'
  | 'apri'
  | 'cerca'
  | 'chiave'
  | 'aiuto'
  | 'freccia'
  | 'maniglia'
  | 'allegato'
  | 'condividi'
  | 'collegamento'
  | 'duplica'
  | 'qrcode'
  | 'carrello'
  | 'appello'
  | 'presente'
  | 'forse'
  | 'assente'
  | 'titolare'
  | 'riserva'
  | 'telefono'
  | 'whatsapp'
  | 'email'
  | 'miPiace'
  | 'commento'
  | 'chat'
  // le chat
  | 'microfono'
  | 'faccina'
  | 'lucchetto'
  | 'inoltra'
  | 'immagine'
  | 'cancella'
  | 'rispondi'
  | 'puntina'
  | 'gif'
  | 'letto'
  | 'silenzio'
  | 'sondaggio'
  | 'play'
  | 'pausa'
  | 'copia'
  | 'segnala'
  | 'regolamento'
  | 'mercatino'
  | 'maglietta'
  | 'avvisi'
  | 'bacheca'
  | 'puntini'
  | 'impostazioni';

const PATHS: Record<NomeIcona, string> = {
  // ---------------------------------------------------------------- navigazione
  faccina: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14a4.2 4.2 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  // la freccia di «rispondi», girata: va via da qui
  inoltra: 'M14 6l6 6-6 6M20 12H10a6 6 0 0 0-6 6v1',
  immagine: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM4 16l4.5-4.5L16 19M13.5 16l2.5-2.5 4 4M15 9h.01',
  lucchetto: 'M6.5 11h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1ZM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  // il tasto che cancella all'indietro, come sulla tastiera
  cancella: 'M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7ZM11.5 9.5l5 5M16.5 9.5l-5 5',
  microfono: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5V21M9 21h6',
  rispondi: 'M10 6 4 12l6 6M4 12h10a6 6 0 0 1 6 6v1',
  puntina: 'M9 4h6l-.7 6 3.2 3.5h-11L9.7 10 9 4ZM12 13.5V21',
  gif: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM10 10.2a2 2 0 1 0 0 3.6V12H8.9M12.8 9.8v4.4M15.3 14.2V9.8h2.4M15.3 12h1.9',
  letto: 'M2.5 12.8l4.2 4.2L15.2 7.5M11.5 16.4l.7.6L20.8 7.5',
  silenzio: 'M6 16V11a6 6 0 0 1 9-5.2M18 11v5l1.5 2H6M10 20.5a2.2 2.2 0 0 0 4 0M4 4l16 16',
  sondaggio: 'M5 20V11M12 20V4M19 20v-6',
  play: 'M7 4.5v15l12.5-7.5L7 4.5Z',
  pausa: 'M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z',
  copia: 'M9 9h11v11H9zM15 9V4H4v11h5',
  segnala: 'M5 21V4h13l-2.5 4.5L18 13H5',
  dashboard: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6V11h-6v9Zm0-16v5h6V4h-6Z',
  calendario:
    'M7 3v2M17 3v2M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  campi:
    'M12 21s7-6.4 7-11a7 7 0 1 0-14 0c0 4.6 7 11 7 11Zm0-8.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z',
  naviga: 'M21 3 3 10.5l7.5 3L14 21l7-18Z',
  // un'auto vista di lato: il tetto, le due ruote
  macchina:
    'M3 16v-3.5L5 8h14l2 4.5V16h-2M5 16H3m4 0h10M7 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 12.5h14',
  // Stella della vita: il simbolo standard del soccorso. Solo la stella, senza
  // scritte, perché a 18 pixel qualsiasi testo sarebbe illeggibile.
  stellaVita:
    'M12 2.4 10 8.54 3.69 7.2 8 12l-4.31 4.8L10 15.46 12 21.6l2-6.14 6.31 1.34L16 12l4.31-4.8L14 8.54Z',
  profilo: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  certificato:
    'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7l-4-4Zm0 0v4h4M9 13h6M9 17h4',
  pagamenti: 'M3 7h18v12H3zM3 11h18M7 15h3',
  operatori:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M18 20a6 6 0 0 0-2-4.5',
  nuovi: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0M18 8v6M15 11h6',
  tessera: 'M3 6h18v12H3zM7 14h5M7 10.5h3M16 10h2v3h-2z',
  iscrizioni: 'M5 4h9l5 5v11H5zM14 4v5h5M8 13h8M8 17h5',
  grafici: 'M4 20V4M4 20h16M8 17V10M13 17V6M18 17v-4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  esci: 'M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 8l-4 4 4 4M6 12h9',
  chiudi: 'M6 6l12 12M18 6L6 18',

  // ---------------------------------------------------------------- azioni
  invita: 'M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0M18 8v6M15 11h6',
  elimina: 'M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-13M9 7V4h6v3',
  rilascia: 'M21 3 10.5 13.5M21 3l-6.5 18-4-8.5L2 8.5 21 3Z',
  squadra:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-7 9a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M18 20a6 6 0 0 0-2-4.5',
  tutti: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18',
  concludi: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 12.5l2.5 2.5 4.5-5',
  annulla: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM5.9 5.9l12.2 12.2',
  bozza: 'M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7l-4-4Zm0 0v4h4',
  riapri: 'M3.5 12a8.5 8.5 0 1 0 2.8-6.3M3 4v5h5',
  incassa: 'M17 6.8A6.5 6.5 0 0 0 7.6 12 6.5 6.5 0 0 0 17 17.2M4 10.5h8M4 13.5h8',
  approva: 'M4 12.5l5 5L20 6.5',
  rifiuta: 'M6 6l12 12M18 6L6 18',
  fotocamera:
    'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  carica: 'M12 16V4M8 8l4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  scarica: 'M12 4v12M8 12l4 4 4-4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
  salva: 'M5 4h11l3 3v13H5zM8 4v5h7M8 13h8v7H8z',
  aggiungi: 'M12 5v14M5 12h14',
  // mdi:pencil, piena (vedi PIENE)
  // la griglia delle app: nove quadratini pieni, per «tutto il menu»
  tutto:
    'M4.2 3.2h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM10.8 3.2h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM17.4 3.2h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM4.2 9.8h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM10.8 9.8h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM17.4 9.8h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM4.2 16.4h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM10.8 16.4h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1ZM17.4 16.4h2.4a1 1 0 0 1 1 1v2.4a1 1 0 0 1-1 1h-2.4a1 1 0 0 1-1-1v-2.4a1 1 0 0 1 1-1Z',
  modifica:
    'M20.71 7.04c.39-.39.39-1.04 0-1.41l-2.34-2.34c-.37-.39-1.02-.39-1.41 0l-1.84 1.83 3.75 3.75M3 17.25V21h3.75L17.81 9.93l-3.75-3.75L3 17.25Z',
  apri: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  cerca: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.5 16.5 21 21',
  chiave: 'M15.5 8.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM10.5 11.5 4 18v2h2l1-1h2v-2h2l1.5-1.5',
  freccia: 'M5 12h14M13 6l6 6-6 6',
  // il punto di domanda in un cerchio: l'aiuto della pagina
  aiuto:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.7 9.5a2.4 2.4 0 1 1 3.2 2.3c-.6.3-1 .9-1 1.6v.3M12 17h.01',
  // sei puntini: la presa per trascinare, e l'unico punto da cui si trascina
  maniglia: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  allegato:
    'M18.5 10.5 11 18a4 4 0 0 1-5.7-5.7l8-8a2.8 2.8 0 0 1 4 4l-8 8a1.6 1.6 0 0 1-2.2-2.2l7.1-7.1',
  condividi:
    'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  // due fogli sovrapposti: fare una copia (duplicare un modello)
  duplica:
    'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1ZM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  // due anelli di catena: due gestionali collegati
  collegamento:
    'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  qrcode:
    'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h2v2h-2ZM18 18h2v2h-2ZM14 18h2M18 14h2M7 7h0M17 7h0M7 17h0',
  carrello:
    'M3 4h2l2.2 10.2a1 1 0 0 0 1 .8h8.1a1 1 0 0 0 1-.8L19 8H6M10 19a1 1 0 1 1-2 0 1 1 0 0 1 2 0ZM18 19a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  telefono:
    'M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a1.5 1.5 0 0 1-1.7 1.5C11.6 18.3 5.7 12.4 5 4.2A1.5 1.5 0 0 1 6.5 3.5Z',
  whatsapp:
    'M12 3a9 9 0 0 0-7.7 13.7L3 21l4.4-1.2A9 9 0 1 0 12 3ZM9.4 8.3c.2-.5.4-.5.6-.5h.5c.2 0 .4 0 .6.5l.6 1.5c.1.2.1.4 0 .6l-.4.5c-.2.2-.3.4-.1.7a6 6 0 0 0 2.6 2.3c.3.1.5.1.7-.1l.5-.6c.2-.2.3-.2.6-.1l1.5.7c.3.2.4.3.4.6 0 .6-.4 1.4-1.4 1.6-1 .2-2.2-.2-3.9-1.4a9 9 0 0 1-2.8-3.4c-.4-1-.4-1.9 0-2.5Z',
  email:
    'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM3.6 7l8.4 6 8.4-6',
  presente: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 12.5l2.5 2.5 4.5-5',
  forse:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.7 9.5a2.4 2.4 0 1 1 3.2 2.3c-.6.3-1 .9-1 1.6v.3M12 17h.01',
  assente: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6',
  titolare: 'M12 3l2.6 5.6 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.4l6-.8L12 3Z',
  riserva: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  appello:
    'M9 5h6a1 1 0 0 1 1 1v1H8V6a1 1 0 0 1 1-1ZM8 7H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-2M9 13l2 2 4-4',
  maglietta: 'M9 4 4 6.5l1.5 4L8 10v9.5h8V10l2.5.5 1.5-4L15 4a3 3 0 0 1-6 0Z',
  mercatino: 'M4 8h16l-1.2 11a1 1 0 0 1-1 .9H6.2a1 1 0 0 1-1-.9L4 8Zm4 0V6a4 4 0 0 1 8 0v2',
  regolamento:
    'M12 6.5C10.5 5 8.5 4.4 6 4.4H4v13h2c2.5 0 4.5.6 6 2m0-13c1.5-1.5 3.5-2.1 6-2.1h2v13h-2c-2.5 0-4.5.6-6 2m0-13v13',
  miPiace:
    'M7 10.5v9.5H4.5a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1H7Zm0 0 4.3-6.8a1 1 0 0 1 1.8.5V9.5h5a2 2 0 0 1 2 2.4l-1.3 6.1a2 2 0 0 1-2 1.5H7',
  // mdi:comment-outline (è un profilo pieno, vedi PIENE): le chat
  chat: 'M9,22A1,1 0 0,1 8,21V18H4A2,2 0 0,1 2,16V4C2,2.89 2.9,2 4,2H20A2,2 0 0,1 22,4V16A2,2 0 0,1 20,18H13.9L10.2,21.71C10,21.9 9.75,22 9.5,22V22H9M10,16V19.08L13.08,16H20V4H4V16H10Z',
  commento: 'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9l-4 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  scudo:
    'M12 3l7.5 2.7v5.6c0 4.3-3.1 8.3-7.5 9.7-4.4-1.4-7.5-5.4-7.5-9.7V5.7L12 3Zm-3 8.8 2.2 2.2L15.5 10',
  // la campanella degli avvisi: accesa vuol dire che le notifiche arrivano
  avvisi:
    'M12 3a5 5 0 0 0-5 5c0 4-1.5 5.5-2 6h14c-.5-.5-2-2-2-6a5 5 0 0 0-5-5Zm-2 14a2 2 0 0 0 4 0',
  // la puntina della bacheca: il foglio attaccato al muro che resta li'
  bacheca: 'M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6Zm3 11v7',
  // l'occhietto: cosa si vede nel menu, e cosa è nascosto
  occhio:
    'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm9.5 2.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6Z',
  occhioChiuso:
    'M4 4l16 16M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.4M6.3 7.6A15.6 15.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5a9.4 9.4 0 0 0 4-.9M10 10a2.8 2.8 0 0 0 4 4',
  // i tre puntini in colonna: il resto di una schermata, accanto alla ricerca
  puntini: 'M14 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM14 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  // l'ingranaggio: si configura, non si modifica un contenuto
  impostazioni:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
};

/** Se un nome scritto altrove (i testi dell'aiuto) è un'icona che esiste. */
export const eIcona = (nome: string): nome is NomeIcona => Object.hasOwn(PATHS, nome);

/**
 * Le icone disegnate piene (prese da Material Design Icons) invece che di
 * contorno: la matita di «Modifica» è mdi:pencil.
 */
const PIENE = new Set<NomeIcona>(['play', 'pausa', 'tutto', 'modifica', 'puntini', 'chat']);

export function Icona({
  nome,
  size = 20,
  /**
   * Riempita invece che disegnata di contorno. Serve dove il pieno e il vuoto
   * sono due stati della stessa cosa — la stellina dei preferiti accesa o
   * spenta — e il solo colore non basterebbe a chi i colori li distingue male.
   */
  riempi = false,
}: {
  nome: NomeIcona;
  size?: number;
  riempi?: boolean;
}) {
  const piena = PIENE.has(nome);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={riempi || piena ? 'currentColor' : 'none'}
      stroke={piena ? 'none' : 'currentColor'}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={PATHS[nome]} />
    </svg>
  );
}
