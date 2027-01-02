# Regole del progetto

Indicazioni fisse di chi gestisce il gestionale: valgono per ogni modifica.

- **Ogni casella in cui si scrive Markdown ha la barra degli strumenti di
  formattazione.** Si usa sempre `components/EditoreMarkdown.tsx`, mai una
  `<textarea>` semplice: anche quando serve un'anteprima propria (modalità
  `controllato`, `senzaAnteprima`) o solo alcuni strumenti (`strumenti`,
  `altri`, es. `STRUMENTI_EMAIL`).
- **Le trasformazioni non toccano il testo di chi scrive.** Convertire un
  testo (Markdown → HTML, «stile della squadra», ecc.) cambia solo come si
  presenta: dentro, niente parole aggiunte, tolte o spostate. Quello che si
  vuole in più dentro il testo (un pulsante) lo inserisce chi scrive, con un
  comando apposta.
- **La cornice non si scrive mai dentro il testo.** Lo «stile della squadra»
  (nome in cima, firma con logo, nome e motto, riga «email automatica, non
  rispondere») è un'impostazione (`stileSquadra`): il Markdown salvato resta
  quello scritto, e la cornice la mette `componiCorpo` quando compone l'HTML
  (anteprima e invio). Così riapplicarla non accumula intestazioni.
- **Gli errori dei moduli si vedono:** `FormAzione` porta l'errore in vista;
  un modulo che «non salva» senza dire perché è un bug.
- **I permessi si chiedono per azione, mai per ruolo.** Ogni cosa che si può
  fare o vedere ha una chiave nel catalogo `src/lib/permessi.ts` (area →
  pagina → azione); il codice controlla `puo(me, 'pagamenti.gestisci')`,
  `puoSu(...)` per «solo le sue», `chiPuo(...)` nei filtri Prisma. Una
  funzione nuova porta la sua azione nel catalogo, con i preset di fabbrica.
- **Le finestre (modal) non cambiano misura.** Si aprono con un'altezza e la
  tengono, sul computer e sul telefono: cambiando scheda, aprendo un pannello o
  caricando qualcosa, il contenuto scorre dentro, la finestra resta ferma. Lo fa
  `components/Foglio.tsx`: ogni finestra passa da lì (`BottoneModale`), mai un
  contenitore fatto a mano che cresce col contenuto.
- **Mai due barre di scorrimento una dentro l'altra.** In una finestra scorre
  solo il contenuto della finestra (`Foglio`); dentro niente `overflow-y-auto`
  con un'altezza massima. Quello che deve restare in vista mentre si scorre
  (la barra delle schede) sta fermo con `sticky`, non in un'area che scorre per
  conto suo.
- **Card con un elenco e un'aggiunta: il pulsante sta in alto a destra.** In
  cima il titoletto (`titolo-sezione`), sotto il riepilogo come sottotitolo
  («5 operatori annunciati da 2 squadre»), e a destra, sulla stessa riga, il
  pulsante per aggiungere («Invita una squadra», «Aggiungi»). Non in un piede
  in fondo all'elenco. Esempio: `components/SquadreOspiti.tsx`.
- **I numeri da cambiare si cambiano lì dove si leggono.** Un numero grande,
  non una casella: − e + salvano subito, toccandolo diventa modificabile e si
  salva da solo. Niente pulsante «Segna/Salva» accanto (`ContaOperatori`).
- **Le tendine si cercano.** Un elenco da scegliere che non sia di pochissime
  voci (persone, squadre, campi, articoli, attività, tipologie, gruppi…) usa
  `components/TendinaCerca.tsx`, mai un `<select>` a mano: si apre con la
  ricerca in cima. Con 7 voci o meno resta da sola un `<select>` normale.
- **Un'email della squadra non si scrive in un modulo: si sceglie dalla
  rubrica.** Destinatari, inoltri, mittente, recapiti della squadra puntano a
  una voce di `IndirizzoRubrica` (`components/SceltaIndirizzi.tsx`,
  `lib/rubrica.ts`), mai a un testo con l'indirizzo dentro: così si cambia una
  volta sola, in «La mia squadra». Nel modulo c'è solo un pulsante, che apre la
  finestra con la ricerca: niente tendine né caselle. Restano fuori gli account delle persone e i
  contatti delle altre squadre, che hanno già la loro scheda.
- **Trovato un posto, il resto si compila da solo.** Dalle coordinate si
  ricavano via, città e provincia (`actions/mappe.ts`): chi scrive non deve
  ricopiare quello che la mappa sa già.
- **Nelle finestre, «Salva» sta in basso a destra, sempre in vista.** Il
  pulsante che salva e «Annulla» stanno nel piede fisso della finestra
  (`components/PiedeFinestra.tsx`): il modulo scorre, il piede no. Le schede in
  cima, se non ci stanno, si raggiungono con le frecce e con la rotellina
  (`SchedeModulo`).
- **I pulsanti stanno a destra, e quello che accetta per ultimo.** In una riga
  di pulsanti (un riquadro, una card, un piede) si allineano a destra; quello
  che conferma o accetta («Accetta l'iscrizione», «Firma», «Salva») è
  l'ultimo, il più a destra. Rifiuta, Annulla, «No» vengono prima.
- **«Modifica» non si scrive mai: è la matita.** Il pulsante che apre la
  modifica è solo l'icona `modifica` (mdi:pencil, piena), con il nome come
  `aria-label`/`title`. `BottoneModale` lo fa da sé quando l'etichetta comincia
  per «Modifica»; un link o un pulsante fatto a mano usa la stessa icona, senza
  scritta. Nei testi d'aiuto si dice «la matita».
- **Nelle righe di una card i pulsanti stanno sempre nello stesso posto.**
  Togli (cestino) e matita in alto a destra, sulla riga del titolo; l'azione
  principale («Manda ora», «Accetta») in basso a destra. Non vanno a capo
  insieme al testo, così non cambiano posto da una riga all'altra.
- **Nelle notifiche l'azione è una scritta verde sotto al testo**, a sinistra,
  come su Android: mai un pulsante. C'è solo se fa qualcosa in più del tocco
  sulla riga (apre già il modulo, o risponde da sola): `lib/notifiche-azioni.ts`.
- **Una riga che si evidenzia al passaggio lo fa per intero**, da bordo a bordo
  della card e con il suo margine dentro: niente contenuto a filo del grigio.
- **Finché il repository è pubblico, le modifiche pronte si rilasciano subito,
  produzione compresa:** provate e con la build a posto, vanno in produzione e
  poi sulla demo, senza risparmiare sulle build. **test e test2 per ora non si
  aggiornano** (gennaio 2027), finché chi gestisce non dice di riprendere. Se torna privato, i
  minuti di compilazione si contano: si raggruppano le modifiche e si chiede
  prima di rilasciare. Lo stato si controlla, non si dà per scontato.
