# Il gestionale su un server pubblico

Come si porta il gestionale da questo PC a una macchina in affitto, con un nome
a dominio e un certificato valido. Il compose è `docker-compose.prod.yml`, il
proxy è Caddy con il suo `deploy/Caddyfile`.

Da quel momento il gestionale non sta più dentro la rete di casa: sta su
internet, con anagrafiche, recapiti e certificati medici dentro. Per questo il
database non pubblica porte e l'applicazione nemmeno: ci arriva il proxy, e
basta.

## La macchina vera, quella di adesso

> **Leggi questo prima dei capitoli numerati.** Da «1. La macchina» a «6.
> Controllo» c'è il trasloco **come era stato progettato**: Hetzner, ZeroTier,
> il TAK a fianco. Il trasloco poi si è fatto diversamente, e restano lì perché
> raccontano il ragionamento — non perché descrivano il server su cui gira il
> gestionale oggi. Quello è questo:

| | |
|---|---|
| indirizzo | `https://ops.zerodarkteam.it` |
| macchina | VPS Aruba Cloud, 2 vCPU, 4 GB, 80 GB, Ubuntu 24.04, datacenter in Italia |
| ssh | solo a chiave, **niente password**. Indirizzo, utente e chiave non stanno qui: vedi il riquadro sotto |
| codice | `/opt/gestionale`, **non** nella home |
| configurazione | `/opt/gestionale/.env.prod`, permessi 600, fuori dal repository |
| container | `zd-app`, `zd-db`, `zd-whatsapp`, `zd-proxy` (Caddy), `zd-radio` (TakRadio, Mumble) |
| TAK | **non installato**: vuole 8 GB tutti suoi e questa macchina ne ha 4 |

> **Questo repository è pubblico.** Indirizzo IP, nome utente e chiave del
> server non si scrivono qui dentro, nemmeno «tanto per comodità»: messi in un
> file versionato diventano leggibili da chiunque e restano nello storico anche
> dopo averli tolti. Stanno dove stanno le altre credenziali della squadra, e
> chi fa i rilasci li ha già. Lo stesso vale per `.env.prod`, che infatti sul
> server ha i permessi 600 e nel repository non c'è.

Il `ufw` è acceso, ma **Docker lo scavalca**: le porte pubblicate dai container
sono raggiungibili comunque. Se un domani si vuole chiudere qualcosa, va chiuso
nel compose o nel firewall del fornitore, non in `ufw`.

## Cosa gira sulla macchina

| servizio | tetto di memoria | porte aperte a internet |
|---|---|---|
| database | 2 GB | nessuna |
| gestionale | 2 GB | nessuna, ci arriva il proxy |
| ponte WhatsApp | 1 GB | nessuna |
| proxy (Caddy) | — | 80, 443 (tcp e udp) |
| TakRadio (Mumble) | 256 MB | 64738 (tcp e udp) |
| TAK server, a fianco | 8 GB | le sue, vedi sotto |

Sono 13 GB di tetti: **servirebbe una macchina da 16 GB**. Con 8 GB il TAK e il
gestionale si contenderebbero la memoria e a cadere sarebbe il primo che ne
chiede di più.

Ed è qui che il piano ha girato: il TAK è rimasto fuori, e con lui la macchina
da 16 GB. Quella in affitto ne ha 4 e le bastano — il gestionale da solo non
arriva al suo tetto di 2 GB. Il giorno in cui il TAK si vuole davvero, non si
aggiunge qui: si prende una macchina sua.

## 1. La macchina

Su Hetzner Cloud, un server con **16 GB di RAM** nella linea a vCPU condivise
(i nomi dei piani cambiano da un listino all'altro: conta la RAM), sistema
**Ubuntu 24.04**, datacenter in Germania o in Finlandia — i dati restano
nell'Unione Europea.

Nella creazione:

- **Backup** attivati: costano il 20% del server e tengono sette copie
  dell'intera macchina. Non sostituiscono il `pg_dump`, lo affiancano.
- **Firewall** di Hetzner con in ingresso solo 80/tcp, 443/tcp, 443/udp e le
  porte del TAK. La 22 **non** va aperta a internet: si entra da ZeroTier.
  *(Sul server vero la 22 è rimasta aperta sul nome pubblico, con accesso a
  sola chiave: si entra senza VPN.)*
- Una chiave SSH, non una password.

Appena accesa, dalla console di Hetzner:

```bash
curl -s https://install.zerotier.com | sudo bash
sudo zerotier-cli join <id-della-rete>
```

Si autorizza la macchina nel pannello di ZeroTier e da lì in poi ci si collega
col suo indirizzo 10.147.x.x.

## 2. Il dominio

Si crea un record `A` — per esempio `gestionale.tuodominio.it` — con l'indirizzo
**pubblico** della macchina (non quello ZeroTier), più un `AAAA` se c'è l'IPv6.

Va fatto **prima** di accendere Caddy: al primo avvio chiede subito il
certificato, e Let's Encrypt limita i tentativi falliti per ora. Si controlla
che il nome risponda con `nslookup gestionale.tuodominio.it`.

## 3. Docker e il codice

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER      # poi si esce e si rientra
git clone https://github.com/whiskas85/team-management.git gestionale
cd gestionale
```

Se il repository è privato serve una *deploy key* in sola lettura, creata
sulla macchina e aggiunta nelle impostazioni del repository su GitHub.

Tutti i comandi che seguono passano dallo stesso compose e dallo stesso nome di
progetto, così i volumi si chiamano `gestionale_*` come a casa:

```bash
alias zd='docker compose -p gestionale -f docker-compose.prod.yml --env-file .env.prod'
```

## 4. `.env.prod`

Sta solo sulla macchina, non nel repository.

```ini
POSTGRES_USER=zerodark
POSTGRES_PASSWORD=          # nuova: openssl rand -hex 24
POSTGRES_DB=zerodark
TZ=Europe/Rome

SESSION_SECRET=             # IDENTICA a quella del .env di casa
SEED_ADMIN_EMAIL=           # gli stessi del .env di casa
SEED_ADMIN_PASSWORD=
SEGRETO_WHATSAPP=           # nuovo: openssl rand -hex 16

DOMINIO=gestionale.tuodominio.it
EMAIL_CERTIFICATI=          # dove Let's Encrypt manda gli avvisi di scadenza
```

**`SESSION_SECRET` non si cambia.** Oltre a firmare le sessioni, è la chiave con
cui sono cifrate le credenziali del portale federale (`src/lib/segreti.ts`):
con una chiave nuova il trasloco riuscirebbe, ma l'attivazione delle polizze
smetterebbe di funzionare finché qualcuno non reinserisce l'utenza.

La password del database invece si cambia gratis: sulla macchina nuova il
database nasce vuoto, con la password che si sceglie qui.

## 5. Il trasloco dei dati

**A casa**, si ferma il gestionale — da qui in avanti nessuno scrive, e quello
che si copia è l'ultima versione dei dati:

```powershell
docker stop zd-app
docker exec zd-db pg_dump -U zerodark -d zerodark -Fc -f /tmp/prod.dump
docker cp zd-db:/tmp/prod.dump backup/prod.dump
docker run --rm -v gestionale_uploads:/dati -v ${PWD}/backup:/b alpine tar czf /b/uploads.tgz -C /dati .
scp backup/prod.dump backup/uploads.tgz <utente>@10.147.x.x:gestionale/
```

Il dump esce dal container con `docker cp` e non con `>`: in PowerShell 5.1 la
redirezione riscrive il file in UTF-16 e `pg_restore` non lo riconosce più.

**Sulla macchina**, prima il solo database, poi dentro i dati, poi il resto:

```bash
zd up -d db
docker cp prod.dump zd-db:/tmp/prod.dump
zd exec db pg_restore -U zerodark -d zerodark --no-owner /tmp/prod.dump
docker volume create gestionale_uploads
docker run --rm -v gestionale_uploads:/dati -v $PWD:/b alpine tar xzf /b/uploads.tgz -C /dati
zd up -d --build
```

L'ordine conta: se il gestionale partisse su un database vuoto, il seed ci
creerebbe l'admin di partenza e il ripristino andrebbe a sbattere sui suoi
dati. Col database già pieno, all'avvio le migrazioni trovano tutto applicato e
il seed non ha niente da fare.

La sessione WhatsApp non si trasloca: sulla macchina nuova il numero dedicato
si collega inquadrando il codice, come la prima volta.

## 6. Controllo

- `zd logs -f app` — le migrazioni risultano già applicate, l'app parte;
- `zd logs proxy` — il certificato è stato ottenuto;
- `https://gestionale.tuodominio.it` si apre **senza avvisi**, il badge accanto
  a ZERO DARK dice la stessa versione di casa, si entra, un certificato medico
  caricato prima del trasloco si apre.

Poi, a casa, `.\zd.ps1 down prod`: i volumi restano lì come copia di
riserva, ma il gestionale vero è uno solo. Il test resta a casa com'è.

## I lavori automatici

Il gestionale, per tutto il resto, fa qualcosa perche' qualcuno ha premuto un
pulsante. Le polizze giornaliere che si attivano da sole no: serve qualcosa che
si svegli quando non c'e' nessuno — la domenica mattina alle otto, quando si e'
gia' in viaggio.

Lo fa il `cron` della macchina, con una riga sola:

```bash
# la chiave, una volta sola: finisce in .env.prod, che ha i permessi 600
printf '
SEGRETO_LAVORI=%s
' "$(openssl rand -hex 24)" >> /opt/gestionale/.env.prod
zd up -d   # perche' il container la legga

chmod +x /opt/gestionale/deploy/lavori.sh
( crontab -l 2>/dev/null; echo '*/5 * * * * /opt/gestionale/deploy/lavori.sh' ) | crontab -
```

Lo script sta nel repository (`deploy/lavori.sh`): legge la chiave da
`.env.prod`, bussa a `/api/lavori` e scrive in `/var/log/zd-lavori.log` **solo
quando succede qualcosa**. Un giro a vuoto non lascia righe, altrimenti il
registro sarebbe illeggibile proprio il giorno che serve.

La porta risponde **404** a chi non ha la chiave — non «non autorizzato»: a chi
bussa a caso non si dice nemmeno che c'e' una porta. Ed e' un POST, cosi' non
parte per un link aperto per sbaglio.

Senza `SEGRETO_LAVORI` non esiste niente di tutto questo: e' la condizione
normale del test, dove attivare una polizza ne consumerebbe una vera.

## Il TAK a fianco

> **Non è stato fatto.** Sulla macchina in affitto ci sono 4 GB e il TAK ne
> vuole 8 suoi: si è deciso di lasciarlo fuori. Quello che segue vale se un
> giorno si prende una macchina apposta.

Il TAK ha la sua distribuzione ufficiale, col suo compose e il suo database, e
non sta in `docker-compose.prod.yml`: ogni suo aggiornamento lo romperebbe. Si
installa in una cartella sua, accanto a `gestionale/`.

Le sue porte non si pestano i piedi con quelle del gestionale — lui non usa né
la 80 né la 443 — ma vanno aperte nel firewall di Hetzner: quelle per i client
e quella per l'iscrizione dei certificati, secondo la sua configurazione.
L'interfaccia di amministrazione conviene lasciarla raggiungibile solo da
ZeroTier, come la SSH.

## TakRadio, la radio della squadra

Dal 3.79.0 sulla macchina gira anche **TakRadio**, il server Mumble della
radio push-to-talk (app Mumla Radio, ma anche Mumla e Mumble):
`takradio.zerodarkteam.it`, porta **64738 tcp e udp**.

| | |
|---|---|
| compose | `docker-compose.radio.yml`, progetto `radio`, container `zd-radio` |
| immagine | `mumblevoip/mumble-server`, serie 1.5 (la versione sta nel compose) |
| dati | volume `radio_radio-dati`: canali, utenti registrati, permessi, certificato |
| password SuperUser | `/opt/radio/.env.radio`, permessi 600 |
| backup | `/root/backup/radio-<data>.sqlite`, gli ultimi dieci, a ogni rilascio |
| script | `deploy/radio-server.sh avvia` / `stato` |

Pesa poco: 20-30 MB di memoria e quasi niente processore, perché inoltra la
voce senza elaborarla. La banda si consuma solo quando qualcuno parla, circa
40-70 kbit/s per ogni ascoltatore.

- **Il rilascio la crea e la aggiorna** (passo 5b), con un backup del
  database prima. Un suo guaio non ferma il gestionale: diventa un avviso
  nell'esito del lavoro. Alla fine il lavoro prova la porta da internet, come
  un telefono, e avvisa se non risponde. «prova» ne mostra lo stato.
- **Il nome**: `takradio` nel DNS di zerodarkteam.it, un CNAME verso
  `ops.zerodarkteam.it` (o un A con lo stesso indirizzo). Caddy non c'entra:
  Mumble non è traffico web.
- **La porta** 64738, tcp e udp, va aperta nel firewall del fornitore se c'è
  (Docker scavalca `ufw`, vedi sopra).
- **La password del SuperUser** serve nell'app per «Accesso amministratore»
  (canali, utenti registrati, permessi). La prima volta nasce a caso nel file
  qui sopra. Per sceglierla: un secret del repository
  `RADIO_SUPERUSER_PASSWORD`, che il rilascio porta al server per stdin e mai
  nel log; al rilascio dopo, la radio usa quella.
- **Il certificato** è quello che il server si crea al primo avvio, nel
  volume. Non va sostituito con uno di Let's Encrypt: l'app ricorda l'impronta
  del server, e un certificato rinnovato ogni due mesi la cambierebbe.

## I rilasci, da qui in avanti

> **Dal 3.29.0 il nostro gestionale è la squadra ospitata «zerodark»**, come
> tutte le altre (vedi «Le squadre ospitate»): `/opt/squadra-zerodark`,
> container `zd-sq-zerodark-app` e `zd-sq-zerodark-whatsapp`, database
> `sq_zerodark` nel Postgres comune. `docker-compose.prod.yml` tiene solo il
> proxy. Il rilascio costruisce le immagini su GitHub, porta «zerodark» alla
> versione nuova con `squadra-server.sh aggiorna zerodark <versione>` (backup,
> e ritorno indietro se non risponde) e lascia le altre squadre alla loro. Il
> passaggio l'ha fatto `squadra-server.sh migra-produzione`, una volta: i
> volumi di prima (`gestionale_db-data`, `gestionale_uploads`,
> `gestionale_whatsapp`) restano come copia. «zerodark» non si toglie né si
> cancella per sbaglio: `rimuovi` ed `elimina` vogliono `FORZA=1`.
>
> I passi a mano qui sotto descrivono com'era prima; oggi, senza GitHub:
>
> ```bash
> cd /opt/gestionale && git pull --ff-only
> V=$(grep -m1 '"version"' package.json | sed -E 's/.*"([0-9.]+)".*/\1/')
> docker build -t gestionale-app:$V -t gestionale-app:latest .
> docker build -t gestionale-whatsapp:$V -t gestionale-whatsapp:latest ./whatsapp
> bash deploy/squadra-server.sh aggiorna zerodark $V
> ```


Sulla macchina, dentro **`/opt/gestionale`**. L'alias `zd` non esiste in una
sessione ssh non interattiva: o lo si rimette a mano, o si scrive il compose per
esteso.

```bash
alias zd='docker compose -p gestionale -f docker-compose.prod.yml --env-file .env.prod'

cd /opt/gestionale

# 1. la rete di sicurezza, prima di toccare qualsiasi cosa
mkdir -p /root/backup
docker exec zd-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/prima.dump'
docker cp zd-db:/tmp/prima.dump /root/backup/prod-$(date +%F-%H%M).dump

# 2. il codice nuovo e le immagini, costruite su GitHub (job «pubblica»)
git pull --ff-only
V=$(grep -m1 '"version"' package.json | sed -E 's/.*"([0-9.]+)".*/\1/')
for img in gestionale-app gestionale-whatsapp; do
  docker pull ghcr.io/whiskas85/$img:$V && docker tag ghcr.io/whiskas85/$img:$V $img:$V \
    && docker tag ghcr.io/whiskas85/$img:$V $img:latest
done
zd up -d --no-build --pull never   # oppure, senza registro: zd up -d --build
for r in $(docker network ls --format '{{.Name}}' | grep '^zd-bordo-'); do
  docker network connect "$r" zd-proxy 2>/dev/null || true
done

# 3. il proxy, che da solo non se ne accorge
zd restart proxy

# 4. la scia del rilascio, prima di andarsene
docker image prune -f --filter until=24h
docker builder prune -f --max-used-space 10gb 2>/dev/null || docker builder prune -f --keep-storage 10gb
```

> Gli stessi passi li fa l'automazione **Rilascio** su GitHub (Actions →
> Rilascio → Run workflow → «rilascio»), che è il modo normale di farli. Questi
> restano per quando GitHub non c'è.

Le quattro righe, una per una:

- **Il `pg_dump` legge l'utente e il database dalle variabili del container**
  invece di scriverli a mano: se un giorno cambiano in `.env.prod`, il comando
  continua a funzionare e non fa un backup vuoto credendo di averlo fatto.
  L'ora nel nome serve a distinguere due rilasci nello stesso giorno.
- **Le immagini non si costruiscono più qui.** Le costruisce GitHub (job
  «pubblica» del Rilascio, su una macchina sua da 16 GB) e le mette nel
  registro `ghcr.io/whiskas85`; il server le scarica col nome della versione.
  La build sul server prendeva quasi un giga di memoria per qualche minuto, e
  su 4 GB era la ragione per tenere mezza macchina libera. Se il registro non
  le ha, o il server non è x86, l'automazione torna a costruirle qui. Per
  scaricarle il server entra nel registro col token del lavoro, che scade a
  fine lavoro, ed esce subito dopo. I test (`test`, `test2`) invece si
  costruiscono ancora qui: portano un ramo qualsiasi, non una versione.
- **`git pull --ff-only`** si rifiuta di fare merge: se sul server qualcuno ha
  modificato un file, è meglio saperlo adesso che scoprirlo in un conflitto a
  metà build.
- **`zd restart proxy` non è facoltativo.** Il `Caddyfile` è montato dentro il
  container come file, e `up -d` non ricrea il proxy se il suo compose non è
  cambiato: senza questo passo le modifiche al Caddyfile — per esempio il tetto
  del corpo delle richieste — restano lettera morta, e i sintomi che ne vengono
  sembrano difetti dell'applicazione.
- **La pulizia.** Ogni ricostruzione lascia dietro l'immagine vecchia senza tag
  e la sua cache di build. Il 20 settembre 2026 erano diventate 41 immagini e
  57 GB di cache: **l'80% del disco**, accumulato in quattro giorni di rilasci.
  `image prune` toglie le immagini senza tag, `builder prune` tiene la cache
  sotto i 10 GB — quella recente resta, perché è lei che fa durare una
  ricostruzione due minuti invece di sette. Prima il limite era una settimana,
  e il 24 settembre una settimana di rilasci era tornata a 57 GB: un tetto in
  gigabyte non si sfonda comunque si rilasci. Il nome dell'opzione è cambiato
  fra le versioni di Docker (`--max-used-space`, prima `--keep-storage`), per
  questo la riga ne prova due.
- **Le reti `zd-bordo-*`** sono quelle fra il proxy e le altre istanze della
  macchina, una per istanza (`zd-bordo-test`, `zd-bordo-test2`,
  `zd-bordo-sq-<squadra>`): in ognuna ci sono solo il proxy e quell'app, così
  ops, test, test2 e le squadre ospitate non si vedono fra loro. Le creano gli
  script dell'istanza; il ciclo le ricollega al proxy, che le perde se l'`up`
  lo ricrea. Il proxy raggiunge la produzione come `zd-app`, mai come `app`:
  in ognuna di quelle reti `app` è un'altra istanza.
  **L'`until` sulle immagini non è una decorazione.** Senza, la
  pulizia si porta via anche la build appena sostituita, che è il paracadute
  del punto qui sotto: con `until=24h` il ritorno indietro resta possibile per
  tutta la giornata, che è il tempo in cui un guaio salta fuori.

Per il controllo finale non basta che il sito risponda:

```bash
curl -s https://ops.zerodarkteam.it/login | grep -o 'v[0-9]\+\.[0-9]\+\.[0-9]\+' | head -1   # la versione nuova
docker logs zd-app --tail 20                                              # migrazioni e avvio
docker exec zd-proxy caddy validate --config /etc/caddy/Caddyfile         # "Valid configuration"
df -h /                                                                   # quanto è rimasto
```

**Se qualcosa è andato storto**, l'immagine di prima è ancora lì senza tag
(`docker images -f dangling=true`): si riparte da quella con
`docker run` o rimettendola nel compose, senza aspettare una ricompilazione. E
il database si rimette com'era con il dump del passo 1.

## L'ambiente di test, sulla stessa macchina

Da fine settembre 2026 il test non gira più solo sul PC di chi sviluppa: c'è
anche qui, su **https://test.zerodarkteam.it**, con una sua copia del codice
che può stare su un ramo qualunque. Si comanda dall'automazione **Rilascio**:

| modo | cosa fa |
|---|---|
| `test` | porta il test al ramo scritto nel campo «ramo» e lo ricostruisce. La prima volta lo crea da zero |
| `test-copia-dati` | copia database e allegati della produzione nel test. La produzione la legge soltanto |
| `test-azzera` | porta il test al ramo scelto e lo svuota: database e allegati cancellati, come un gestionale appena nato. Restano l'admin di partenza e gli account di prova. Serve a provare il primo accesso |
| `prova` | alla fine dice anche su che codice è il test e se si raggiunge da fuori |

Il lavoro lo fa `deploy/test-server.sh`, che si può lanciare anche a mano dal
server (`bash /opt/gestionale/deploy/test-server.sh stato`).

| | |
|---|---|
| codice | `/opt/gestionale-test`, staccato dal ramo scelto |
| configurazione | `/opt/gestionale-test/.env.test`, chiavi generate lì la prima volta, permessi 600 |
| password | `/opt/gestionale-test/ACCESSO.txt`: quella del proxy e quella dell'admin di partenza |
| container | `zd-test-app` (1 GB di tetto), `zd-test-db` (512 MB) |
| volumi | `gestionale-test_db-data`, `gestionale-test_uploads` |
| proxy | lo stesso Caddy della produzione, con `siti/test.caddy` scritto dallo script |

**Le password non passano dall'automazione.** Su un repository pubblico i log
di GitHub li legge chiunque: per questo lo script le scrive in `ACCESSO.txt`, e
si leggono entrando sulla macchina:

```bash
cat /opt/gestionale-test/ACCESSO.txt
```

**Perché il test non tocca la produzione.**

- Ha il suo database e i suoi allegati. Il proxy vede l'app di test sulla rete
  `zd-bordo-test` (o `zd-bordo-test2`), dove ci sono soltanto loro due: il
  database vero sta nella rete del gestionale, e dal test non si raggiunge;
  test e test2 non si vedono nemmeno fra loro, e si parlano solo come due
  squadre qualsiasi, dal loro indirizzo pubblico.
- Ha un'altra `SESSION_SECRET`. Le sessioni di un ambiente non valgono
  nell'altro, e le credenziali del portale federale copiate dalla produzione
  restano cifrate con la chiave vera: illeggibili, ed è voluto.
- `AMBIENTE=test`: la fascia di avviso in cima, e l'attivazione delle polizze
  sul portale rifiutata.
- `DEBUG_LOGIN=1`: sulla pagina di accesso i pulsanti per entrare come una
  figura qualunque, senza password, con i loro account di prova. «Admin»
  entra come il primo amministratore che trova. Senza password vuol dire che
  il vero lucchetto del test è quello del proxy: la sua password va data solo
  a chi prova.
- Niente ponte WhatsApp (l'indirizzo del ponte non esiste), niente lavori
  automatici (`SEGRETO_LAVORI` vuoto, e il cron sveglia solo la produzione),
  niente notifiche push (nessuna chiave VAPID).
- Tetti di memoria più bassi della produzione: se il test impazzisce, a cadere
  è lui.

**Dentro ci sono i dati veri**, dopo una copia: anagrafiche e certificati
medici. Per questo davanti al gestionale c'è una password del proxy, e chi non
la conosce non vede nemmeno la pagina di accesso. La si dà solo a chi prova.

**Il nome nel DNS.** Serve un record per `test.zerodarkteam.it` che porti a
questa macchina: un `CNAME` verso `ops.zerodarkteam.it`, oppure un `A` con lo
stesso indirizzo. Finché il nome non punta qui, lo script non scrive la voce
per Caddy: chiederebbe un certificato che non può avere, e Let's Encrypt conta
i tentativi falliti. Il test gira lo stesso, e al primo «test» dopo il DNS il
proxy lo prende da solo.

**Per toglierlo:**

```bash
cd /opt/gestionale-test
docker compose -p gestionale-test -f docker-compose.test.yml --env-file .env.test down   # -v per cancellare anche i dati
rm /opt/gestionale/siti/test.caddy
docker exec zd-proxy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
```

## Le squadre ospitate

Un'altra squadra può avere il suo gestionale **sulla nostra macchina, col suo
nome** (es. `https://gestionale.pippo.it`). Per lei è un gestionale suo a tutti
gli effetti: database, allegati, chiavi, identità e admin suoi. Con noi si
parla solo se ci si collega come due squadre qualsiasi
(`docs/COLLEGAMENTO-SQUADRE.md`).

**Una demo** può stare su un nostro sottodominio (es. `demo.zerodarkteam.it`):
basta il record DNS su Aruba e lo stesso modo **squadra-nuova**. Restano
esclusi i nomi già in uso: `ops`, `test…`, `www` e il dominio nudo.

**1. La squadra, sul pannello dove ha comprato il dominio.** Un record che
porta il suo nome qui:

| Tipo  | Nome          | Valore                  |
|-------|---------------|-------------------------|
| CNAME | `gestionale`  | `ops.zerodarkteam.it.`  |

(o un record **A** con l'indirizzo di questa macchina). Meglio un sottodominio
che `www`, che di solito è già il loro sito.

**Cambiare nome dopo** si può: modo **squadra-dominio** (campi `squadra` e
`dominio`, il nuovo, già puntato qui). Lo script controlla il nuovo nome e il
DNS, aggiorna `DOMINIO` e tiene il vecchio come redirect 308 verso il nuovo
per sei mesi (`DOMINIO_PRECEDENTE`, `PRECEDENTE_FINO` in `.env.squadra`), così
i link già girati funzionano. Il gestionale, ripartito col nuovo indirizzo,
manda alle squadre collegate un messaggio firmato «trasloco» con la stessa
chiave di sempre: loro aggiornano l'indirizzo e il collegamento resta in
piedi.

**2. Noi, da GitHub.** Actions → Rilascio → Run workflow, modo
**squadra-nuova**, con:

- `squadra`: un nome breve, minuscole e trattini (`pippo`): diventa la
  cartella `/opt/squadra-pippo` e i container `zd-sq-pippo-*`;
- `dominio`: il loro nome, `gestionale.pippo.it`;
- `nome`: come si chiamano, `Pippo Softair`;
- `email`: di chi farà l'admin (vuota = `admin@` + dominio).

Il gestionale nasce con chiavi nuove, lavori automatici, notifiche push e
**ponte WhatsApp** suoi; se il DNS punta già qui, il proxy lo aggancia e Caddy chiede il
certificato da solo. Se non punta ancora, gira lo stesso: si rilancia (o si
aspetta il prossimo rilascio) e il proxy lo prende.

**3. Le credenziali dell'admin** stanno solo sul server, in
`/opt/squadra-pippo/ACCESSO.txt`: si girano alla squadra, che cambia la
password dal profilo e completa «La mia squadra» (logo, colori, portale
federale, collegamenti). Il **ponte WhatsApp** lo collega lui dal suo
gestionale, inquadrando il codice col telefono di chi lo gestisce: ogni
squadra ha il suo numero e la sua sessione, e la nostra non la vede.

**Le versioni.** Ogni squadra ospitata è fissata a una versione (`VERSIONE`
in `.env.squadra`): nasce con quella della produzione e la tiene. Il
**rilascio** della produzione prepara la versione nuova — immagini
`gestionale-app:<versione>` e `gestionale-whatsapp:<versione>` sul server,
le stesse pubblicate su `ghcr.io/whiskas85/…` e una release di GitHub con il
suo pezzo di CHANGELOG — ma **non sposta nessuna squadra**: le fa solo
ripartire con la loro versione (proxy, chiavi) e toglie le versioni vecchie
che nessuno usa (restano le ultime cinque). Ad aggiornarle è il portale
ZeroDark, quando lo decide (vedi sotto, `update_app`); a mano:

```bash
bash /opt/gestionale/deploy/squadra-server.sh versioni pippo     # disponibili e attuale
bash /opt/gestionale/deploy/squadra-server.sh aggiorna pippo 3.25.0
```

`aggiorna` fa il backup, cambia versione e controlla che il gestionale
risponda; se non risponde torna alla versione di prima **col database com'era**
(lo schema si svuota e si ripristina il backup) ed esce con errore. Ogni
squadra fa il suo backup a ogni riavvio (`/root/backup/sq-<nome>-*.dump`, gli
ultimi dieci) e prima di ogni aggiornamento. `deploy/lavori.sh` bussa anche a
loro, ciascuna con la sua chiave. Il modo **squadre** mostra come stanno.

Su un server che le immagini non le costruisce (quello di un'altra squadra) si
prendono dal registro: `REGISTRO=ghcr.io/whiskas85` nell'ambiente dello
script, e un `docker login ghcr.io` con una chiave di sola lettura se il
pacchetto è privato.

La macchina ha 4 GB: ogni squadra ne prende fino a 2 (app 1 GB, database e
ponte WhatsApp 512 MB ciascuno), anche se di solito ne usa molto meno. Una o due ci stanno; oltre, serve una macchina più
grande.

A mano, dal server:

```bash
bash /opt/gestionale/deploy/squadra-server.sh stato
bash /opt/gestionale/deploy/squadra-server.sh rilascia pippo
```

### Il Postgres comune

Le squadre ospitate non hanno più un Postgres ciascuna: ce n'è uno solo,
`zd-sq-pg` (`docker-compose.pg.yml`, progetto `gestionale-pg`), con **un
database e un utente per squadra**, `sq_<nome>` (i trattini diventano `_`). Un
Postgres per squadra si teneva la sua memoria anche a riposo (in produzione il
picco è sui 130 MB): con uno solo, sulla stessa macchina ci stanno quasi il
doppio dei gestionali.

- **I dati restano separati.** Ogni utente entra solo nel suo database: il
  permesso di collegarsi agli altri, e a quello di servizio `postgres`, è tolto
  a tutti. La password dell'amministratore sta solo in
  `/opt/squadre-pg/.env.pg` (600); nessuna app la conosce.
- **Rete sua, `zd-pg`, senza uscita su internet**: ci sono solo il Postgres e
  le app delle squadre. La produzione e i test hanno il loro database e qui non
  entrano.
- **Lo accende lo script** alla prima squadra che lo chiede (`pg_condiviso`), e
  `nuova` crea utente e database.
- **Il trasloco** delle squadre nate col Postgres loro è automatico, al primo
  `rilascia` (lo fa anche il rilascio della produzione) o `aggiorna`: app
  ferma, backup in `/root/backup/sq-<nome>-prima-del-trasloco-*.dump`,
  database nuovo col backup dentro, app di nuovo su. Il Postgres vecchio si
  spegne solo quando la nuova risponde; se non risponde la squadra torna sul
  suo (`DB_HOST=db` in `.env.squadra`) e il rilascio lo dice. Il volume
  vecchio `gestionale-sq-<nome>_db-data` resta finché non si fa `elimina`.
- **Backup, ritorno indietro di `aggiorna`, `rimuovi` ed `elimina`** lavorano
  sul database della squadra nel Postgres comune; `elimina` cancella anche
  database e utente.

A mano, per guardarci dentro:

```bash
docker exec -it zd-sq-pg psql -U sq_pippo -d sq_pippo
```

### Dalla console ZeroDark

La console (repository `whiskas85/team-dashboard`, agent `zdt-agent` sul
server) crea e toglie i gestionali ospitati con due hook che stanno qui, in
`deploy/console-hooks/`, e chiamano `squadra-server.sh`:

```
ln -sf /opt/gestionale/deploy/console-hooks/create_app /etc/zdt-agent/hooks/create_app
ln -sf /opt/gestionale/deploy/console-hooks/remove_app /etc/zdt-agent/hooks/remove_app
ln -sf /opt/gestionale/deploy/console-hooks/purge_app /etc/zdt-agent/hooks/purge_app
ln -sf /opt/gestionale/deploy/console-hooks/set_admin_password /etc/zdt-agent/hooks/set_admin_password
ln -sf /opt/gestionale/deploy/console-hooks/update_app /etc/zdt-agent/hooks/update_app
ln -sf /opt/gestionale/deploy/console-hooks/list_versions /etc/zdt-agent/hooks/list_versions
```

- **Nuova app** → `squadra-server.sh nuova`, con `ZDT_APP_NAME` come nome
  breve, `ZDT_APP_DOMAIN` come dominio (vuoto: `<nome>.zerodarkteam.it`) e
  `ZDT_APP_EMAIL` come email dell'admin. Se c'è `ZDT_APP_ADMIN_PASSWORD`,
  l'admin prende quella (poi `squadra-server.sh password`) e l'ultima riga
  aggiunge `"admin_password":"applied"`; se non si riesce ad applicarla esce
  con errore. L'ultima riga dice alla console di guardare i container
  `zd-sq-<nome>-*`.
- **Il proprietario**, primo amministratore: la console lo chiede alla
  creazione e l'hook usa i suoi dati per compilarne il profilo al posto di
  quelli generici. Arrivano come `ZDT_APP_FIRST_NAME`, `ZDT_APP_LAST_NAME`,
  `ZDT_APP_BIRTH_DATE` (AAAA-MM-GG) e `ZDT_APP_PHONE` (agent 0.1.5), oppure
  nel JSON su stdin come `first_name`, `last_name`, `birth_date`, `phone`
  (`campi.sh`; le variabili già valorizzate vincono); l'email resta
  `ZDT_APP_EMAIL`. Passano a `nuova` come `ADMIN_NOME`, `ADMIN_COGNOME`,
  `ADMIN_NASCITA`, `ADMIN_TELEFONO`, finiscono in `.env.squadra`
  (`SEED_ADMIN_NOME`, …) e il seed li usa al primo avvio.
  - Un campo vuoto resta com'era: nome «Admin», cognome il nome della
    squadra, nessuna data, nessun telefono.
  - Una data che non è AAAA-MM-GG, o non esiste (1985-02-30), si lascia vuota
    e lo si dice. Nomi e telefono si ripuliscono dai caratteri che il file
    d'ambiente interpreterebbe (`$`, virgolette, a capo); il telefono tiene
    solo cifre, `+`, spazi e trattini.
  - **Con nome e cognome è un amministratore vero**, non quello di partenza:
    resta anche quando nel gestionale nascono altri amministratori (l'admin
    di partenza generico invece se ne va appena ce n'è uno vero).
  - I dati valgono solo alla creazione: dopo, il profilo lo cambia lui dal
    gestionale.
- **Reimposta password** → hook `set_admin_password` → `squadra-server.sh
  password <nome> [email]`, con la password in `ADMIN_PASSWORD`, mai sulla
  riga di comando. Tocca un utente solo: quello con `ZDT_APP_EMAIL` o, se è
  vuota, l'admin di partenza; e solo se è amministratore. La salva come l'app
  (bcrypt, dentro il suo container), riaccende «cambia la password al primo
  accesso» e aggiorna `ACCESSO.txt`. Le sessioni già aperte restano valide fino
  alla scadenza: sono cookie firmati, senza un registro da cui toglierle.
  Rifiuta nomi riservati e squadre che non esistono; esce con 0 e
  `{"admin_password":"applied"}` solo se la password è applicata.
- **Rimuovi app** → `squadra-server.sh rimuovi <nome>`: backup finale,
  container tolti, proxy e rete staccati, cartella in `/opt/archivio`. I volumi
  restano; il comando per cancellarli lo stampa la rimozione.
- **Archivio → Elimina definitivamente** → `squadra-server.sh elimina <nome>
  [archivio]`: cancella i volumi `gestionale-sq-<nome>_*` e la cartella in
  `/opt/archivio`, lascia i backup. Rifiuta i nomi nostri (`ops`, `www`,
  `test…`), un gestionale ancora attivo e una cartella che non è il suo
  archivio; esce con 0 solo se non resta niente.
- Le password non escono: l'admin di partenza resta in `ACCESSO.txt`.
- **Aggiornamento** → hook `update_app` → `squadra-server.sh aggiorna <nome>
  <versione>`, con `ZDT_APP_NAME` e `ZDT_APP_VERSION` (o `version` nel JSON).
  Backup, cambio, controllo, ritorno indietro se non risponde. Ultima riga:
  `{"version":"3.25.0","previous":"3.24.0"}`, oppure (uscita 1)
  `{"version":"3.24.0","attempted":"3.25.0","rolled_back":true}`.
- **Versioni** → hook `list_versions` → `squadra-server.sh versioni [nome]`:
  `{"available":[…],"latest":"3.25.0","current":"3.24.0"}`. Le novità di ogni
  versione sono nelle release di GitHub (`v3.25.0`).
- **Che versione gira**: `GET https://<dominio>/api/stato` → `{"version":"3.25.0"}`,
  pubblico e senza altro: serve al portale per controllare che un
  aggiornamento sia arrivato davvero.

## Il sito pubblico su www

Il sito della squadra (`www.zerodarkteam.it`) **non fa parte del gestionale**:
vive nel suo repository, `whiskas85/zerodarkteam-site`, e gira sulla stessa
macchina in un suo contenitore (`zd-sito`), agganciato alla rete di Docker del
gestionale. Il gestionale non sa niente del sito: gli offre soltanto la porta
per i contatti, `POST /api/contatti`, che si apre da *Contatti → Collega un
sito* e vale con la chiave generata lì.

Sulla macchina:

- il codice del sito in **`/opt/zerodarkteam-site`**, con accanto un `.env`
  (permessi 600) che contiene `CHIAVE_OPS`: la chiave del sito, mai nel
  repository;
- il proxy lo trova in **`/opt/gestionale/siti/zerodarkteam.caddy`**, fuori dal
  repository del gestionale. Il Caddyfile del gestionale importa tutti i file
  `.caddy` di quella cartella; se è vuota non succede niente.

Il file del proxy è questo:

```
www.zerodarkteam.it {
	encode zstd gzip
	request_body {
		max_size 1MB
	}
	header Strict-Transport-Security "max-age=31536000"
	reverse_proxy zd-sito:3000 {
		header_up X-Real-IP {remote_host}
	}
}

zerodarkteam.it {
	redir https://www.zerodarkteam.it{uri} permanent
}
```

Per aggiornare il sito:

```bash
cd /opt/zerodarkteam-site
git pull --ff-only
docker compose up -d --build
```

Se si cambia il file del proxy, serve `zd restart proxy`: come il Caddyfile, è
montato e il contenitore non se ne accorge da solo.

**DNS.** Su Aruba il record A di `@` punta a questa macchina e `www` ne è un
alias. I record della posta (`mx`, `mail`, `webmail`, `smtp`, `pop3`, `imap`)
e il record MX hanno indirizzi propri: non si toccano, la posta resta su
Aruba.
