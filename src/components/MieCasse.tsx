import Link from 'next/link';
import { creaCassaPersonale, eliminaCassa, salvaCassa, scegliCassaIncassi } from '@/actions/casse';
import { AzioneBottone } from './AzioneBottone';
import { Invia } from './Bottone';
import { BottoneElimina, CardRiga } from './CardRiga';
import { FormAzione } from './Form';
import { Icona } from './Icona';
import { MetodiCassa } from './MetodiCassa';
import { MetodiPersonali } from './MetodiPersonali';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Badge, Campo } from './ui';

type Cassa = {
  id: string;
  nome: string;
  attiva: boolean;
  /** Se l'è creata dal profilo: la rinomina e la elimina da sé. */
  mia: boolean;
  /** La gestisce: la può aprire, e riceverci. */
  gestita: boolean;
};

/**
 * I soldi di una persona, in un posto solo: le casse che gestisce — quella che
 * si è creata e quelle che le ha affidato la segreteria — e dove riceve quello
 * che la squadra le deve. Scelta una cassa, i metodi sono i suoi: non si
 * scrivono due volte.
 */
export function MieCasse({
  casse,
  proposta,
  incassi,
  metodiCassa,
  metodiPersonali,
}: {
  casse: Cassa[];
  /** Il nome proposto per crearsene una; nullo se non può o ce l'ha già. */
  proposta: string | null;
  /** La cassa in cui riceve. */
  incassi: { id: string; nome: string } | null;
  metodiCassa: React.ComponentProps<typeof MetodiCassa>['metodi'];
  metodiPersonali: React.ComponentProps<typeof MetodiPersonali>['metodi'];
}) {
  const scelte = casse.filter((c) => c.gestita && c.attiva);
  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="titolo-sezione">Le casse che gestisci</p>
            <p className="mt-0.5 text-[11px] text-muted">
              {casse.length === 0
                ? 'nessuna'
                : casse.length === 1
                  ? '1 cassa'
                  : `${casse.length} casse`}
            </p>
          </div>
          {proposta && <CreaCassa proposta={proposta} />}
        </div>
        {casse.length === 0 ? (
          <p className="text-sm text-muted">
            Una cassa tutta tua serve per i soldi che raccogli tu: un corso, una spesa divisa fra
            tanti. La gestisci solo tu; la segreteria vede che c’è e quanto raccoglie, non chi ha
            pagato.
          </p>
        ) : (
          <div className="space-y-2">
            {casse.map((c) => (
              <CardRiga
                key={c.id}
                className={c.attiva ? '' : 'opacity-60'}
                titolo={<span className="text-sm">{c.nome}</span>}
                elimina={c.mia && <CambiaCassa cassa={c} />}
                azioni={
                  c.gestita && (
                    <Link href={`/cassa?cassa=${c.id}`} className="btn-ghost btn-sm">
                      <Icona nome="incassa" size={15} />
                      Apri
                    </Link>
                  )
                }
              >
                <span className="flex flex-wrap gap-2">
                  <Badge tono={c.mia ? 'ok' : 'neutro'}>{c.mia ? 'personale' : 'affidata'}</Badge>
                  {incassi?.id === c.id && <Badge tono="info">ricevi qui</Badge>}
                  {!c.attiva && <Badge tono="neutro">spenta</Badge>}
                </span>
              </CardRiga>
            ))}
          </div>
        )}
      </section>

      <section className="border-t border-line pt-5">
        <p className="titolo-sezione">Quando la squadra ti deve dei soldi</p>
        <p className="mt-1 text-sm text-muted">
          Un rimborso, una spesa che hai anticipato. {scelte.length > 0 && 'Scegli dove riceverli:'}
        </p>
        {scelte.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {[{ id: '', nome: 'Direttamente a me' }, ...scelte].map((c) => {
              const si = (incassi?.id ?? '') === c.id;
              return (
                <AzioneBottone
                  key={c.id}
                  azione={scegliCassaIncassi}
                  valori={{ cassaId: c.id }}
                  className={`btn-sm ${si ? 'btn-ghost !border-nvg/50 !bg-nvg/10 !text-nvg' : 'btn-ghost'}`}
                  icona={si ? 'approva' : undefined}
                >
                  {c.nome}
                </AzioneBottone>
              );
            })}
          </div>
        )}
        {incassi && (
          <p className="mt-3 text-xs text-muted">
            Chi ti paga vede i metodi di «{incassi.nome}», gli stessi di chi ci paga una quota. Se
            ti paga un’altra cassa della squadra, l’entrata si scrive qui da sola.
          </p>
        )}
        <div className="mt-4">
          {incassi ? (
            <MetodiCassa cassa={incassi} metodi={metodiCassa} />
          ) : (
            <MetodiPersonali metodi={metodiPersonali} />
          )}
        </div>
      </section>
    </div>
  );
}

function CreaCassa({ proposta }: { proposta: string }) {
  return (
    <BottoneModale
      etichetta="Crea la mia cassa"
      icona="aggiungi"
      titolo="La mia cassa"
      className="btn-ghost btn-sm shrink-0"
    >
      <FormAzione azione={creaCassaPersonale} className="space-y-4">
        <Campo label="Nome *" span>
          <input name="nome" required maxLength={80} defaultValue={proposta} className="input" />
          <span className="mt-1 block text-[11px] text-muted">
            Lo legge chi ti paga, accanto alla quota. I tuoi metodi di pagamento ci vanno da soli.
          </span>
        </Campo>
        <PiedeFinestra>
          <Invia icona="salva">Crea</Invia>
        </PiedeFinestra>
      </FormAzione>
    </BottoneModale>
  );
}

function CambiaCassa({ cassa }: { cassa: Cassa }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <BottoneModale
        etichetta="Modifica la cassa"
        icona="modifica"
        titolo="La mia cassa"
        className="btn-ghost btn-sm"
      >
        <FormAzione azione={salvaCassa} className="space-y-4">
          <input type="hidden" name="id" value={cassa.id} />
          <Campo label="Nome *" span>
            <input
              name="nome"
              required
              maxLength={80}
              defaultValue={cassa.nome}
              className="input"
            />
          </Campo>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="attiva"
              defaultChecked={cassa.attiva}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
            />
            <span>
              Attiva
              <span className="block text-[11px] text-muted">
                Spenta non riceve quote nuove; quelle che ci sono restano.
              </span>
            </span>
          </label>
          <PiedeFinestra>
            <Invia icona="salva">Salva</Invia>
          </PiedeFinestra>
        </FormAzione>
      </BottoneModale>
      <BottoneElimina
        azione={eliminaCassa}
        valori={{ id: cassa.id }}
        conferma={`Eliminare «${cassa.nome}»? Se ha dei pagamenti verrà solo spenta.`}
        etichetta={`Elimina ${cassa.nome}`}
      />
    </span>
  );
}
