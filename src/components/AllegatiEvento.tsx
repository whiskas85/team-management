import { linkVedi } from '@/lib/vedi';
import Link from 'next/link';
import { BottoneElimina } from './CardRiga';
import { BottoneModale } from './Modale';
import { ElencoOrdinabile } from './ElencoOrdinabile';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Icona } from './Icona';
import { Badge, Campo } from './ui';
import { CampoFile } from './CampoFile';
import {
  ESTENSIONI_ALLEGATO,
  MAX_ALLEGATO_BYTES,
  etichettaGenere,
  genereAllegato,
  mega,
} from '@/lib/allegati';
import {
  aggiornaAllegato,
  caricaAllegato,
  ordinaAllegati,
  leggiAllegatoScritto,
  salvaAllegatoScritto,
  togliAllegato,
} from '@/actions/allegati';
import { EditoreMarkdown } from './EditoreMarkdown';
import { RigaConPannello, ScelteInLinea } from './PannelliInLinea';

export type Allegato = {
  id: string;
  titolo: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  pubblico: boolean;
  /** Già formattata: qui dentro non si fanno date. */
  aggiornatoIl: string;
  caricatoDa: string | null;
  /**
   * Il link firmato per aprirlo fuori, in una pagina nuova (PDF e HTML).
   * Vuoto per i Markdown, che si leggono nella pagina del gestionale.
   */
  aperturaEsterna?: string | null;
};

const ACCETTA = ESTENSIONI_ALLEGATO.join(',');
const MEGA = Math.round(MAX_ALLEGATO_BYTES / 1024 / 1024);

/**
 * Gli allegati dell'attività: il book di missione, e quello che gli sta intorno.
 *
 * **Si apre da qui, non si scarica e basta.** Un book scaricato è un file in
 * mezzo ad altri file, che la domenica mattina nessuno ritrova, e che resta
 * fermo alla versione di quando l'hanno preso. Aperto da qui è sempre quello
 * giusto — se lo sostituiscono, cambia sotto lo stesso link. Scaricarlo si
 * può, e serve: in campo la rete non c'è.
 *
 * PDF e HTML si aprono **fuori dall'applicazione, in una pagina nuova**: il
 * lettore del telefono ingrandisce e scorre meglio di una pagina di OPS, e
 * chiudendolo si torna dove si era invece di dover risalire indietro. Il
 * Markdown resta dentro: è un documento scritto qui, e la pagina del
 * gestionale è il suo lettore.
 *
 * La spunta *anche fuori* è il motivo per cui questo riquadro esiste. Un book
 * si manda alle squadre che vengono a giocare, e finora lo si mandava per
 * WhatsApp: adesso compare nella **loro** pagina d'invito, senza dare loro
 * niente di più di quello che già vedevano.
 */
export async function AllegatiEvento({
  eventId,
  allegati,
  puoGestire,
  conOspiti,
  dentro = false,
}: {
  eventId: string;
  allegati: Allegato[];
  puoGestire: boolean;
  /** Ci sono squadre invitate: allora «anche fuori» ha un destinatario vero. */
  conOspiti: boolean;
  /**
   * Dentro un'altra card (quella dell'attività, o la sua modifica): niente
   * card propria, solo una riga che la separa da quello che sta sopra. Gli
   * allegati sono dell'attività, e in una card a parte sembravano staccati.
   */
  dentro?: boolean | 'scheda';
}) {
  if (!puoGestire && allegati.length === 0) return null;

  /*
   * Nella pagina dell'attività gli allegati si leggono e basta: il titolo, che
   * li apre, e se li vedono anche gli esterni. Niente pesi né pulsanti su ogni
   * riga: si gestiscono tutti insieme dalla matita accanto al titolo, che apre
   * la stessa gestione della scheda Allegati nella modifica.
   */
  if (dentro !== 'scheda') {
    return (
      <div className={dentro ? 'mt-5 border-t border-line pt-3' : 'card'}>
        <div className="mb-1 flex items-center gap-1.5">
          <p className="titolo-sezione">Allegati</p>
          {puoGestire && (
            <BottoneModale
              etichetta="Gestisci gli allegati"
              icona="modifica"
              titolo="Allegati"
              className="rounded p-1 text-muted transition-colors hover:bg-surface2 hover:text-nvg"
              soloIcona
              larga
            >
              <AllegatiEvento
                eventId={eventId}
                allegati={allegati}
                puoGestire
                conOspiti={conOspiti}
                dentro="scheda"
              />
            </BottoneModale>
          )}
        </div>
        {allegati.length === 0 ? (
          <p className="text-sm text-muted">Nessun allegato.</p>
        ) : (
          <ul>
            {allegati.map((a) => (
              <li key={a.id} className="flex min-w-0 items-center gap-2 py-1 text-sm">
                <LinkAllegato
                  eventId={eventId}
                  allegato={a}
                  className="flex min-w-0 items-center gap-2 hover:text-nvg"
                >
                  <span className="shrink-0 text-muted">
                    <Icona nome="allegato" size={15} />
                  </span>
                  <span className="truncate">{a.titolo}</span>
                </LinkAllegato>
                {a.pubblico && (
                  <span className="shrink-0">
                    <Badge tono="info">anche esterni</Badge>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  /*
   * Il testo dei documenti scritti qui, per poterli riaprire nell'editore.
   *
   * Si legge solo per chi li gestisce e solo per i Markdown: a chi legge e
   * basta non serve, e un PDF da venti mega non si carica in memoria per
   * mostrare un pulsante che quella persona non vedrebbe comunque.
   */
  const testi = puoGestire
    ? Object.fromEntries(
        await Promise.all(
          allegati
            .filter((a) => genereAllegato(a.mimeType) === 'md')
            .map(async (a) => [a.id, await leggiAllegatoScritto(a.id)] as const),
        ),
      )
    : {};

  // la gestione: tutto si fa lì, niente finestre sopra
  const inLinea = true;

  const righe = allegati.map((a) => ({
    id: a.id,
    contenuto: (
      <Riga
        key={a.id}
        eventId={eventId}
        allegato={a}
        puoGestire={puoGestire}
        testo={testi[a.id] ?? undefined}
        inLinea={inLinea}
      />
    ),
  }));

  const fuori = allegati.filter((a) => a.pubblico).length;
  const totale = allegati.reduce((n, a) => n + a.fileSize, 0);

  const elenco =
    allegati.length === 0 ? (
      <p className="text-sm text-muted">
        Nessun allegato. Qui va il book di missione, in PDF, Markdown o HTML.
      </p>
    ) : puoGestire && allegati.length > 1 ? (
      /* l'ordine è una scelta di chi l'ha scritto: il book in cima, gli
         allegati dopo. Si dà trascinando dalla maniglia. */
      <ElencoOrdinabile azione={ordinaAllegati} valori={{ eventId }} elementi={righe} compatto />
    ) : (
      <div>{righe.map((r) => r.contenuto)}</div>
    );

  return (
    <div>
      {/* Titolo, conto e pulsanti sulla stessa riga: un riquadro che occupa
          poco, perché gli allegati sono una parte dell'attività, non la sua
          pagina. Il modulo di «Allega» o «Scrivi» si apre sotto il titolo. */}
      <ScelteInLinea
        intestazione={
          <>
            <p className="titolo-sezione">Allegati</p>
            {allegati.length > 0 && (
              <p className="num min-w-0 truncate text-xs text-muted">
                {allegati.length} · {mega(totale)}
                {fuori > 0 && (
                  <span className="hidden text-nvg sm:inline"> · {fuori} anche esterni</span>
                )}
              </p>
            )}
          </>
        }
        scelte={
          puoGestire
            ? [
                {
                  chiave: 'allega',
                  etichetta: 'Allega un file',
                  icona: 'carica',
                  contenuto: <FormAllegato eventId={eventId} conOspiti={conOspiti} />,
                },
                {
                  chiave: 'scrivi',
                  etichetta: 'Scrivi un documento',
                  icona: 'bozza',
                  contenuto: <FormScritto eventId={eventId} conOspiti={conOspiti} />,
                },
              ]
            : []
        }
      >
        {elenco}
      </ScelteInLinea>
    </div>
  );
}

/**
 * Il documento scritto qui dentro, in Markdown.
 *
 * **Non e' un allegato di serie B**: finisce nello stesso elenco, con lo stesso
 * link e lo stesso ordine, e chi lo legge non sa se e' nato qui o e' arrivato
 * da fuori. Quello che cambia e' che si puo' riaprire e correggere, e questo
 * cambia cosa ci si scrive: un book che si corregge lo si scrive il mercoledi'
 * invece che la domenica mattina.
 *
 * L'editore e' lo stesso dei regolamenti, con la sua anteprima: quello che si
 * vede scrivendo e' quello che leggera' chi apre il documento.
 */
function FormScritto({
  eventId,
  allegato,
  testo,
  conOspiti = false,
}: {
  eventId?: string;
  allegato?: Allegato;
  /** Il testo di prima, quando si sta correggendo. */
  testo?: string;
  conOspiti?: boolean;
}) {
  return (
    <FormAzione azione={salvaAllegatoScritto}>
      {allegato ? (
        <input type="hidden" name="id" value={allegato.id} />
      ) : (
        <input type="hidden" name="eventId" value={eventId} />
      )}

      <Campo label="Come si chiama" span>
        <input
          name="titolo"
          className="input"
          required
          maxLength={120}
          defaultValue={allegato?.titolo ?? ''}
          placeholder="es. Book di missione"
        />
      </Campo>

      <Campo label="Il documento" span>
        <EditoreMarkdown nome="testo" valore={testo ?? ''} righe={18} />
      </Campo>

      <Campo label="Chi lo vede" span>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="pubblico"
            defaultChecked={allegato?.pubblico ?? false}
            className="mt-0.5 h-4 w-4 shrink-0"
          />
          <span>
            Anche le squadre ospiti
            <span className="block text-xs text-muted">
              {conOspiti
                ? 'Lo vedranno aprendo il loro link d\u2019invito.'
                : 'Serve quando inviterai qualcuno da fuori: senza spunta resta nostro.'}
            </span>
          </span>
        </label>
      </Campo>

      <Invia icona="salva">{allegato ? 'Salva le modifiche' : 'Allega il documento'}</Invia>
    </FormAzione>
  );
}

/** Il collegamento che apre l'allegato: fuori in una pagina nuova, o qui dentro. */
function LinkAllegato({
  eventId,
  allegato: a,
  className,
  children,
}: {
  eventId: string;
  allegato: Allegato;
  className: string;
  children: React.ReactNode;
}) {
  return a.aperturaEsterna ? (
    // dentro l'app, nel visore: aperto in una pagina nuova, sul telefono
    // tornare indietro chiudeva l'app
    <Link href={linkVedi(a.aperturaEsterna, a.titolo)} className={className}>
      {children}
    </Link>
  ) : (
    <Link href={`/calendario/${eventId}/allegati/${a.id}`} className={className}>
      {children}
    </Link>
  );
}

function Riga({
  eventId,
  allegato: a,
  puoGestire,
  testo,
  inLinea = false,
}: {
  eventId: string;
  allegato: Allegato;
  puoGestire: boolean;
  /** Il testo, se e' un documento scritto qui: allora si corregge invece di sostituirlo. */
  testo?: string;
  /** I moduli si aprono sotto la riga invece che in una finestra. */
  inLinea?: boolean;
}) {
  const genere = genereAllegato(a.mimeType);

  const Apri = ({ className, children }: { className: string; children: React.ReactNode }) => (
    <LinkAllegato eventId={eventId} allegato={a} className={className}>
      {children}
    </LinkAllegato>
  );

  const dettagli = [
    etichettaGenere[genere],
    mega(a.fileSize),
    `agg. ${a.aggiornatoIl}`,
    a.caricatoDa ?? '',
  ]
    .filter(Boolean)
    .join(' · ');

  const testa = (
    <>
      <Apri className="flex min-w-0 flex-1 items-center gap-2 hover:text-nvg">
        <span className="shrink-0 text-muted">
          <Icona nome="allegato" size={15} />
        </span>
        <span className="truncate" title={dettagli}>
          {a.titolo}
        </span>
      </Apri>
      {a.pubblico && (
        <span className="shrink-0">
          <Badge tono="info">anche esterni</Badge>
        </span>
      )}
      <span className="num shrink-0 text-xs text-muted">
        <span className="hidden sm:inline">{etichettaGenere[genere]} · </span>
        {mega(a.fileSize)}
      </span>
      {/* in campo la rete non c'è: il book portato via serve */}
      <a
        href={`/api/allegati/${a.id}?scarica=1`}
        download
        aria-label={`Scarica ${a.titolo}`}
        title="Scarica"
        className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-surface2 hover:text-nvg"
      >
        <Icona nome="scarica" size={15} />
      </a>
    </>
  );

  /* Un documento scritto qui si corregge, non si sostituisce: il file da
     caricare non ce l'ha nessuno, sta in queste righe. */
  const modulo =
    testo !== undefined ? (
      <FormScritto allegato={a} testo={testo} />
    ) : (
      <FormAllegato allegato={a} />
    );

  const elimina = puoGestire && (
    <BottoneElimina
      azione={togliAllegato}
      valori={{ id: a.id }}
      conferma={`Togliere «${a.titolo}»? Il file non si recupera.`}
      etichetta={`Togli ${a.titolo}`}
      piccolo
    />
  );

  // nella scheda della modifica il modulo si apre sotto la riga
  if (inLinea && puoGestire) {
    return (
      <RigaConPannello
        principale={testa}
        dopo={elimina}
        pannello={modulo}
        etichetta={`Modifica ${a.titolo}`}
      />
    );
  }

  /*
   * Una riga sola: il titolo, il peso, e tre icone. Prima ogni allegato era una
   * card con la sua fascia di pulsanti, e due documenti occupavano mezza
   * pagina. La data e chi l'ha caricato restano a chi passa sopra al titolo.
   */
  return (
    <div className="flex min-w-0 items-center gap-2 border-b border-line py-1.5 text-sm last:border-b-0">
      {testa}
      {puoGestire && (
        <BottoneModale
          etichetta={`Modifica ${a.titolo}`}
          icona="modifica"
          titolo={`Modifica «${a.titolo}»`}
          className="shrink-0 rounded p-1 text-muted transition-colors hover:bg-surface2 hover:text-nvg"
          soloIcona
          larga
        >
          {modulo}
        </BottoneModale>
      )}
      {elimina}
    </div>
  );
}

/**
 * Lo stesso modulo per caricare e per sostituire.
 *
 * Sostituire non è caricarne un altro accanto: il file nuovo prende il posto
 * del vecchio sulla stessa riga, con lo stesso titolo e lo stesso link. Chi ha
 * mandato quell'indirizzo a una squadra ospite non deve rimandarlo a ogni
 * correzione, e nessuno deve trovarsi davanti a un «book v2» chiedendosi quale
 * dei due sia quello di oggi.
 */
function FormAllegato({
  eventId,
  allegato,
  conOspiti = false,
}: {
  eventId?: string;
  allegato?: Allegato;
  conOspiti?: boolean;
}) {
  const modifica = !!allegato;

  return (
    <FormAzione azione={modifica ? aggiornaAllegato : caricaAllegato}>
      {allegato ? (
        <input type="hidden" name="id" value={allegato.id} />
      ) : (
        <input type="hidden" name="eventId" value={eventId} />
      )}

      <Campo label="Come si chiama" span>
        <input
          name="titolo"
          className="input"
          required
          maxLength={120}
          defaultValue={allegato?.titolo ?? ''}
          placeholder="es. Book di missione"
        />
        <p className="mt-1 text-xs text-muted">
          Il nome che si legge nell’elenco. «Book di missione», non il nome che gli ha dato il
          computer di chi l’ha fatto.
        </p>
      </Campo>

      <CampoFile
        label={modifica ? 'Sostituisci il file' : 'Il file'}
        span
        accept={ACCETTA}
        estensioni={ESTENSIONI_ALLEGATO}
        maxBytes={MAX_ALLEGATO_BYTES}
        required={!modifica}
        className="input file:mr-3 file:rounded file:border-0 file:bg-surface2 file:px-3 file:py-1 file:text-ink"
        aiuto={
          <>
            PDF, Markdown (.md) o HTML, fino a {MEGA} MB.
            {allegato && (
              <>
                {' '}
                Lasciandolo vuoto resta <span className="text-ink">{allegato.fileName}</span>: si
                cambiano solo il nome e la spunta.
              </>
            )}
          </>
        }
      />

      <Campo label="Chi lo vede" span>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="pubblico"
            defaultChecked={allegato?.pubblico ?? false}
            className="mt-0.5 accent-nvg"
          />
          <span>
            Anche le squadre ospiti, dalla loro pagina d’invito.
            <span className="mt-0.5 block text-xs text-muted">
              Senza la spunta lo vede solo chi ha un accesso qui dentro.
              {conOspiti
                ? ' Le squadre già invitate lo trovano subito, sullo stesso link di sempre.'
                : ' Finché non si invita nessuno la spunta non cambia niente: resta pronta per quando servirà.'}
            </span>
          </span>
        </label>
      </Campo>

      <Invia icona={modifica ? 'salva' : 'carica'}>{modifica ? 'Salva' : 'Allega'}</Invia>
    </FormAzione>
  );
}
