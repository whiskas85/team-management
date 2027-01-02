import { TARIFFE_VIVE } from '@/lib/archivio';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { classePiena } from '@/lib/domain';
import { fmtEuro, umanizza } from '@/lib/format';
import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import { SelettoreColore } from '@/components/SelettoreColore';
import { OrdinaTipologie } from '@/components/OrdinaTipologie';
import {
  eliminaTipologia,
  impostaPolizzaRipiego,
  riordinaTipologie,
  salvaTipologia,
} from '@/actions/tipologie';
import { ripiegoImpostato } from '@/lib/assicurazione';
import { BottoneElimina } from '@/components/CardRiga';
import { TendinaCerca } from '@/components/TendinaCerca';

const QUOTE = [
  'EVENTO',
  'TORNEO',
  'GARA',
  'ALLENAMENTO',
  'ISCRIZIONE',
  'TESSERA_FIGT',
  'ALTRO',
] as const;

type Tipologia = {
  id: string;
  nome: string;
  descrizione: string | null;
  colore: string;
  tipoQuota: string;
  riserve: boolean;
  riunione: boolean;
  soloInterno: boolean;
  certMedico: boolean;
  certAgonistico: boolean;
  ripiegoPolizza: boolean;
  chatAperta: boolean;
  ordine: number;
  attivo: boolean;
};

export default async function TipologiePage() {
  await requirePermesso('squadra.tipologie');

  const tipologie = await prisma.tipoAttivita.findMany({
    orderBy: [{ attivo: 'desc' }, { ordine: 'asc' }, { nome: 'asc' }],
    include: { _count: { select: { events: true } } },
  });
  const [ripiego, conf, tariffe, casse] = await Promise.all([
    ripiegoImpostato(),
    prisma.impostazioni.findUnique({
      where: { id: 'app' },
      select: { polizzaRipiego: true, polizzaRipiegoTariffaId: true, polizzaRipiegoCassaId: true },
    }),
    // le voci del tariffario da cui sceglierla: quelle che pagano la polizza
    // per prime
    prisma.tariffa.findMany({
      where: { attiva: true, ...TARIFFE_VIVE },
      orderBy: [{ perPolizza: 'desc' }, { nome: 'asc' }],
      select: {
        id: true,
        nome: true,
        importo: true,
        perPolizza: true,
        perGiorno: true,
        cassa: { select: { nome: true } },
        stagione: { select: { nome: true } },
      },
    }),
    prisma.cassa.findMany({
      where: { attiva: true },
      orderBy: { nome: 'asc' },
      select: { id: true, nome: true },
    }),
  ]);
  const nomeCassaRipiego = ripiego?.cassaId
    ? (casse.find((c) => c.id === ripiego.cassaId)?.nome ?? 'altra cassa')
    : 'club';
  const vocePolizza = (t: (typeof tariffe)[number]) =>
    `${t.nome} · ${fmtEuro(Number(t.importo))}${t.perGiorno ? ' al giorno' : ''} · ${
      t.cassa?.nome ?? 'club'
    }${t.stagione ? ` · ${t.stagione.nome}` : ''}`;

  return (
    <>
      <Intestazione
        titolo="Tipologie di attività"
        sottotitolo="Dati di base: le voci che compaiono nella tendina quando crei un'attività"
        azioni={
          <BottoneModale etichetta="Aggiungi tipologia" icona="aggiungi" titolo="Nuova tipologia">
            <FormAzione azione={salvaTipologia}>
              <CampiTipologia />
              <Invia icona="salva">Aggiungi</Invia>
            </FormAzione>
          </BottoneModale>
        }
      />

      {/* La polizza di ripiego: chi è in squadra senza il certificato che
          un'attività chiede partecipa lo stesso, pagando la giornaliera, sulle
          tipologie dove è accesa. Il costo è uno solo, per tutte. */}
      <div className="card mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="titolo-sezione">Polizza di ripiego senza certificato</p>
            <p className="mt-1 text-xs text-muted">
              {ripiego === null
                ? 'Spenta: senza certificato non ci si segna alle attività che lo chiedono.'
                : `${ripiego.nome ? `«${ripiego.nome}» dal tariffario, ` : ''}${fmtEuro(ripiego.importo)}${
                    ripiego.perGiorno ? ' al giorno' : ''
                  } nella cassa ${nomeCassaRipiego}: chi è in squadra senza certificato partecipa pagando la polizza giornaliera, che si aggiunge alla sua quota, e si assicura come chi viene da fuori. Vale sulle tipologie con «Ripiego».`}
            </p>
          </div>
          <BottoneModale
            etichetta={ripiego === null ? 'Imposta' : 'Modifica'}
            icona="modifica"
            titolo="Polizza di ripiego"
            className="btn-ghost btn-sm"
          >
            <FormAzione azione={impostaPolizzaRipiego} className="space-y-4">
              <p className="text-sm text-muted">
                La polizza giornaliera per chi è in squadra ma non ha il certificato medico
                (scaduto, mancante, o che scade prima dell’attività). Si aggiunge alla sua quota,
                nella cassa della polizza; pagata o segnalata, la persona si assicura come gli
                esterni — anche con le polizze automatiche.
              </p>
              <Campo label="Dal tariffario">
                <TendinaCerca
                  name="tariffaId"
                  defaultValue={conf?.polizzaRipiegoTariffaId ?? ''}
                  vuota="— nessuna: importo a mano qui sotto —"
                  cerca="Cerca una voce del tariffario…"
                  opzioni={[
                    ...tariffe.filter((t) => t.perPolizza),
                    ...tariffe.filter((t) => !t.perPolizza),
                  ].map((t) => ({
                    valore: t.id,
                    etichetta: vocePolizza(t),
                    gruppo: t.perPolizza ? 'Pagano la polizza' : 'Altre voci',
                  }))}
                />
                <span className="mt-1 block text-[11px] text-muted">
                  Scelta una voce, valgono il suo importo e la sua cassa: il prezzo si cambia nel
                  tariffario.
                </span>
              </Campo>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Campo label="Oppure a mano: costo (€)">
                  <input
                    name="costo"
                    inputMode="decimal"
                    defaultValue={
                      conf?.polizzaRipiego == null
                        ? ''
                        : String(Number(conf.polizzaRipiego)).replace('.', ',')
                    }
                    className="input"
                    placeholder="vuoto: spenta"
                  />
                </Campo>
                <Campo label="Nella cassa">
                  <TendinaCerca
                    name="cassaId"
                    defaultValue={conf?.polizzaRipiegoCassaId ?? ''}
                    vuota="Club"
                    cerca="Cerca una cassa…"
                    opzioni={casse.map((c) => ({ valore: c.id, etichetta: c.nome }))}
                  />
                </Campo>
              </div>
              <p className="text-[11px] text-muted">
                Nessuna voce e nessun costo: la polizza di ripiego è spenta.
              </p>
              <Invia icona="salva">Salva</Invia>
            </FormAzione>
          </BottoneModale>
        </div>
      </div>

      {tipologie.length === 0 ? (
        <Vuoto testo="Nessuna tipologia definita: aggiungine una per poter creare attività." />
      ) : (
        <OrdinaTipologie
          azione={riordinaTipologie}
          righe={tipologie.map((t) => ({
            id: t.id,
            attivo: t.attivo,
            // la card la disegna OrdinaTipologie, con la maniglia in testa:
            // qui dentro c'è lo schema di sempre, senza una seconda cornice
            card: (
              <>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      <span
                        className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-sm ${classePiena(t.colore)}`}
                        title={`Colore nel calendario: ${t.colore}`}
                      />
                      <span className="break-words font-medium">{t.nome}</span>
                    </span>
                    {t.descrizione && (
                      <p className="mt-0.5 break-words text-[11px] text-muted">{t.descrizione}</p>
                    )}
                  </div>
                  <div className="-mr-1 -mt-1 shrink-0">
                    <EliminaTipologia tipologia={t} />
                  </div>
                </div>
                <p className="num mt-2 text-xs text-muted">
                  Quote come {umanizza(t.tipoQuota)} · {t._count.events} attività
                </p>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {!t.attivo && <Badge tono="neutro">Disattivata</Badge>}
                  {t.riserve && <Badge tono="warn">Titolari e riserve</Badge>}
                  {t.riunione && <Badge tono="info">Riunione</Badge>}
                  {t.soloInterno && <Badge tono="info">Solo squadra</Badge>}
                  {t.certAgonistico && <Badge tono="danger">Cert. agonistico</Badge>}
                  {!t.certMedico && <Badge tono="neutro">Senza certificato</Badge>}
                  {t.certMedico && t.ripiegoPolizza && <Badge tono="info">Ripiego</Badge>}
                  {t.chatAperta && <Badge tono="info">Chat aperta</Badge>}
                </span>
                <div className="piede">
                  <Azioni tipologia={t} />
                </div>
              </>
            ),
            celle: (
              <>
                <td>
                  <span className="flex items-center gap-2">
                    <span
                      className={`h-3.5 w-3.5 shrink-0 rounded-sm ${classePiena(t.colore)}`}
                      title={`Colore nel calendario: ${t.colore}`}
                    />
                    <span className="font-medium">{t.nome}</span>
                  </span>
                </td>
                <td className="text-muted">{t.descrizione ?? '—'}</td>
                <td className="text-muted">{umanizza(t.tipoQuota)}</td>
                <td>
                  <span className="flex flex-wrap gap-1.5">
                    {t.riserve && <Badge tono="warn">Titolari e riserve</Badge>}
                    {t.soloInterno && <Badge tono="info">Solo squadra</Badge>}
                    {t.certAgonistico && <Badge tono="danger">Cert. agonistico</Badge>}
                    {!t.certMedico && <Badge tono="neutro">Senza certificato</Badge>}
                    {t.certMedico && t.ripiegoPolizza && <Badge tono="info">Ripiego</Badge>}
                    {t.chatAperta && <Badge tono="info">Chat aperta</Badge>}
                    {!t.riserve &&
                      !t.soloInterno &&
                      !t.certAgonistico &&
                      t.certMedico &&
                      !t.ripiegoPolizza &&
                      !t.chatAperta && <span className="text-xs text-muted">—</span>}
                  </span>
                </td>
                <td className="text-muted num">{t._count.events}</td>
                <td>
                  <Badge tono={t.attivo ? 'ok' : 'neutro'}>
                    {t.attivo ? 'Attiva' : 'Disattivata'}
                  </Badge>
                </td>
                <td className="whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <Azioni tipologia={t} />
                    <EliminaTipologia tipologia={t} />
                  </div>
                </td>
              </>
            ),
          }))}
        />
      )}
    </>
  );
}

function Azioni({ tipologia }: { tipologia: Tipologia }) {
  return (
    <>
      <BottoneModale
        etichetta="Modifica"
        icona="modifica"
        titolo={`Modifica "${tipologia.nome}"`}
        className="btn-ghost btn-sm"
      >
        <FormAzione azione={salvaTipologia}>
          <input type="hidden" name="id" value={tipologia.id} />
          <CampiTipologia tipologia={tipologia} />
          <Invia icona="salva">Salva</Invia>
        </FormAzione>
      </BottoneModale>
    </>
  );
}

/** Il cestino di una tipologia: in alto a destra della sua card. */
function EliminaTipologia({ tipologia }: { tipologia: Tipologia }) {
  return (
    <BottoneElimina
      azione={eliminaTipologia}
      valori={{ id: tipologia.id }}
      conferma={`Eliminare la tipologia "${tipologia.nome}"? Se è già usata verrà solo disattivata.`}
      etichetta={`Elimina ${tipologia.nome}`}
    />
  );
}

function CampiTipologia({ tipologia }: { tipologia?: Tipologia }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
      <Campo label="Nome *">
        <input name="nome" required defaultValue={tipologia?.nome} className="input" />
      </Campo>

      <Campo label="Colore nel calendario">
        <SelettoreColore valoreIniziale={tipologia?.colore ?? 'verde'} />
      </Campo>

      <Campo label="Descrizione" span>
        <input
          name="descrizione"
          defaultValue={tipologia?.descrizione ?? ''}
          className="input"
          placeholder="A cosa serve questa tipologia"
        />
      </Campo>

      <Campo label="Quote generate come">
        <select name="tipoQuota" defaultValue={tipologia?.tipoQuota ?? 'EVENTO'} className="input">
          {QUOTE.map((q) => (
            <option key={q} value={q}>
              {umanizza(q)}
            </option>
          ))}
        </select>
      </Campo>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="certMedico"
          defaultChecked={tipologia?.certMedico ?? true}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Richiede il certificato medico
          <span className="block text-[11px] text-muted">
            Acceso su tutto ciò che si gioca. Spegnilo dove non si corre — riunioni, cene, corsi in
            aula — e chi non ha il certificato potrà segnarsi lo stesso.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="certAgonistico"
          defaultChecked={tipologia?.certAgonistico ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Richiede il certificato agonistico
          <span className="block text-[11px] text-muted">
            Con questo attivo il certificato non agonistico non basta: chi ha solo quello viene
            trattato come chi non ne ha, e non può segnarsi.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="ripiegoPolizza"
          defaultChecked={tipologia?.ripiegoPolizza ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Senza certificato si partecipa con la polizza di ripiego
          <span className="block text-[11px] text-muted">
            Chi è in squadra e non ha il certificato richiesto si segna lo stesso: paga la polizza
            giornaliera (il costo è in cima a questa pagina) e si assicura come chi viene da fuori.
            Spento, senza certificato non ci si segna.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="soloInterno"
          defaultChecked={tipologia?.soloInterno ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Riservata alla squadra
          <span className="block text-[11px] text-muted">
            Con questo attivo l’attività non può essere rilasciata a tutti: sparisce il pulsante e
            resta solo il rilascio interno.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="chatAperta"
          defaultChecked={tipologia?.chatAperta ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Chat aperta
          <span className="block text-[11px] text-muted">
            La legge e ci scrive chi vede l’attività; le notifiche arrivano solo a chi partecipa. Va
            bene per gli allenamenti. Spento è riservata, come serve alle gare: chi non partecipa non
            la vede. Si può cambiare sulla singola attività, e dove si è già scritto resta com’era.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="riserve"
          defaultChecked={tipologia?.riserve ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Prevede titolari e riserve
          <span className="block text-[11px] text-muted">
            Attivalo per gare e tornei, dove il Team Leader deve comporre la formazione. Sugli
            allenamenti lasciarlo spento: lo schieramento non comparirà proprio.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-start gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="riunione"
          defaultChecked={tipologia?.riunione ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          È una riunione
          <span className="block text-[11px] text-muted">
            Si fa in una sala o in videochiamata, non in campo. Le tipologie con questo segno sono
            quelle che si possono creare al volo da un’attività, e su di esse spariscono ritrovo,
            posti e quote: a una riunione non servono.
          </span>
        </span>
      </label>

      <label className="flex min-w-0 items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="attivo"
          defaultChecked={tipologia ? tipologia.attivo : true}
          className="h-4 w-4 accent-[color:var(--nvg)]"
        />
        Attiva (selezionabile quando si crea un’attività)
      </label>
    </div>
  );
}
