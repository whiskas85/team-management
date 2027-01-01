import Link from 'next/link';
import { creaCassaPersonale, eliminaCassa, salvaCassa } from '@/actions/casse';
import { Invia } from './Bottone';
import { BottoneElimina } from './CardRiga';
import { FormAzione } from './Form';
import { Icona } from './Icona';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Badge, Campo } from './ui';

/**
 * La cassa personale, dal profilo: si crea qui e si usa nella sua pagina, che
 * è quella di tutte le casse private.
 */
export function CassaPersonale({
  cassa,
  proposta,
}: {
  cassa: { id: string; nome: string; attiva: boolean; gestita: boolean } | null;
  /** Il nome proposto per una cassa nuova. */
  proposta: string;
}) {
  if (!cassa) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">
          Una cassa tutta tua per i soldi che raccogli tu: un corso, una spesa divisa fra tanti. Ha
          i suoi metodi di pagamento, le quote da confermare, entrate e uscite e i crediti, separati
          da quelli del club.
        </p>
        <p className="text-xs text-muted">
          La gestisci solo tu. La segreteria vede che c’è e quanto raccoglie, non chi ha pagato.
        </p>
        <div className="flex justify-end">
          <BottoneModale etichetta="Crea la mia cassa" icona="aggiungi" titolo="La mia cassa">
            <FormAzione azione={creaCassaPersonale} className="space-y-4">
              <Campo label="Nome *" span>
                <input
                  name="nome"
                  required
                  maxLength={80}
                  defaultValue={proposta}
                  className="input"
                />
                <span className="mt-1 block text-[11px] text-muted">
                  Lo legge chi ti paga, accanto alla quota.
                </span>
              </Campo>
              <PiedeFinestra>
                <Invia icona="salva">Crea</Invia>
              </PiedeFinestra>
            </FormAzione>
          </BottoneModale>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-center gap-2 break-words font-medium">
          {cassa.nome}
          {!cassa.attiva && <Badge tono="neutro">spenta</Badge>}
        </p>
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
      </div>
      <p className="text-xs text-muted">
        Per ricevere le quote di un’attività, chi la organizza la sceglie come cassa della quota.
      </p>
      {cassa.gestita && (
        <div className="flex justify-end">
          <Link href={`/cassa?cassa=${cassa.id}`} className="btn-primary">
            <Icona nome="incassa" size={16} />
            Apri la cassa
          </Link>
        </div>
      )}
    </div>
  );
}
