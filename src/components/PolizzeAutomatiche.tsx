import { prisma } from '@/lib/db';
import { nomeCompleto } from '@/lib/format';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Badge } from './ui';
import { PREAVVISO_POLIZZE } from '@/lib/assicurazione';
import { impostaPolizzeAutomatiche, impostaPreavvisoPolizze } from '@/actions/assicurazione';

/**
 * L'interruttore delle polizze che si attivano da sole.
 *
 * Il caso per cui esiste è la domenica mattina: alle otto si è in viaggio,
 * nessuno apre il gestionale, e chi non è stato coperto il giovedì arriva in
 * campo scoperto. Un'ora prima è l'ultimo momento in cui rimediare, ed è
 * esattamente quello in cui non c'è più nessuno a farlo.
 *
 * **Sta spenta di suo, e chi la accende ci mette il nome.** Ogni polizza è un
 * soldo che esce e non torna: una cosa che spende da sola non può essere il
 * comportamento di serie, e non può nemmeno essere anonima — le polizze
 * automatiche partono a firma di chi ha acceso l'interruttore.
 *
 * Non salta nessun controllo: passa dallo stesso pulsante «Assicura», quindi
 * copre solo chi ha detto «ci sono», ha la quota saldata o dichiarata e i dati
 * anagrafici a posto. Quello che fa è **non dimenticarsene**.
 */
export async function PolizzeAutomatiche() {
  const conf = await prisma.impostazioni.findUnique({ where: { id: 'app' } });
  const acceso = conf?.assicuraAuto ?? false;
  const anticipo = conf?.assicuraAnticipoMin ?? 60;

  const firma = conf?.assicuraAutoDaId
    ? await prisma.user.findUnique({
        where: { id: conf.assicuraAutoDaId },
        select: { nome: true, cognome: true, callsign: true },
      })
    : null;

  // In orizzontale, sotto i numeri della pagina: a sinistra cosa fa e com'è
  // messa, a destra l'interruttore. Sul telefono una sotto l'altra.
  return (
    <div className="card mb-6 md:flex md:items-center md:gap-6">
      <div className="min-w-0 md:flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="titolo-sezione">Polizze automatiche</p>
          <Badge tono={acceso ? 'ok' : 'neutro'}>{acceso ? 'accese' : 'spente'}</Badge>
        </div>
        <p className="mt-1.5 text-xs text-muted">
          {acceso ? (
            <>
              Chi è pronto viene coperto da solo{' '}
              <span className="num text-ink">{anticipo}</span> minuti prima dell’attività
              {firma ? <>, a nome di {nomeCompleto(firma)}</> : ''}.
            </>
          ) : (
            'Si assicura solo a mano. Accendendole, chi ha detto «ci sono» e ha la quota a posto viene coperto poco prima dell’attività, senza che nessuno debba ricordarsene.'
          )}{' '}
          Vale solo dove il portale federale è collegato davvero: nell’ambiente di test nessuna
          polizza parte.
        </p>
      </div>

      <FormAzione
        azione={impostaPolizzeAutomatiche}
        className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 md:mt-0 md:shrink-0"
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="acceso"
            defaultChecked={acceso}
            className="h-4 w-4 shrink-0"
          />
          <span>Attiva da sola</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="number"
            name="anticipo"
            min={10}
            max={1440}
            step={5}
            defaultValue={anticipo}
            className="input num w-20"
            aria-label="Quanti minuti prima"
          />
          <span className="text-muted">minuti prima</span>
        </label>
        <Invia className="btn-ghost btn-sm" icona="salva">
          Salva
        </Invia>
      </FormAzione>
    </div>
  );
}

/** Da quando il numero nel menu avvisa: vale per tutti quelli che gestiscono le polizze. */
export async function PreavvisoPolizze() {
  const conf = await prisma.impostazioni.findUnique({
    where: { id: 'app' },
    select: { polizzePreavvisoGiorni: true },
  });
  const giorni = conf?.polizzePreavvisoGiorni ?? PREAVVISO_POLIZZE;

  return (
    <div className="card mb-6 md:flex md:items-center md:gap-6">
      <div className="min-w-0 md:flex-1">
        <p className="titolo-sezione">Quando avvisare</p>
        <p className="mt-1.5 text-xs text-muted">
          Il numero nel menu guarda solo le attività entro questi giorni: conta le polizze pronte
          da fare a mano e, dove sono automatiche, quelle che mancano se in cassa non bastano.
        </p>
      </div>
      <FormAzione
        azione={impostaPreavvisoPolizze}
        className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 md:mt-0 md:shrink-0 md:justify-end"
      >
        <label className="flex items-center gap-2 text-sm">
          <input
            key={giorni}
            type="number"
            name="giorni"
            required
            min={0}
            max={90}
            defaultValue={giorni}
            className="input num w-20"
            aria-label="Quanti giorni prima"
          />
          <span className="text-muted">giorni prima</span>
        </label>
        <Invia className="btn-ghost btn-sm" icona="salva">
          Salva
        </Invia>
      </FormAzione>
    </div>
  );
}
