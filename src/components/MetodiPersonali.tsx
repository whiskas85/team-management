import { PiedeFinestra } from './PiedeFinestra';
import { eliminaMetodoPersonale, salvaMetodoPersonale } from '@/actions/metodi-personali';
import { cosaManca, ibanDi, ibanLeggibile, linkDi, type DatiMetodo } from '@/lib/metodi-tipi';
import { CampiTipoMetodo } from './CampiTipoMetodo';
import { BottoneModale } from './Modale';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { BottoneElimina } from './CardRiga';
import { Badge } from './ui';

type Metodo = DatiMetodo & { id: string; nome: string };

/**
 * I modi per pagare una persona, dal suo profilo: chi le deve dei soldi dalla
 * cassa — un rimborso, una spesa anticipata — li trova già pronti, con i link.
 */
export function MetodiPersonali({ metodi, userId }: { metodi: Metodo[]; userId?: string }) {
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="titolo-sezione">I tuoi metodi</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {metodi.length === 0
              ? 'nessuno indicato'
              : metodi.length === 1
                ? '1 metodo'
                : `${metodi.length} metodi`}
          </p>
        </div>
        <BottoneModale
          etichetta="Aggiungi metodo"
          icona="aggiungi"
          titolo="Nuovo metodo per essere pagato"
          className="btn-ghost btn-sm shrink-0"
        >
          <FormAzione azione={salvaMetodoPersonale} className="space-y-4">
            {userId && <input type="hidden" name="userId" value={userId} />}
            <CampiTipoMetodo />
            <PiedeFinestra>
              <Invia icona="salva">Aggiungi</Invia>
            </PiedeFinestra>
          </FormAzione>
        </BottoneModale>
      </div>
      <p className="text-sm text-muted">
        Come vuoi essere pagato quando la squadra ti deve dei soldi: un rimborso, una spesa che hai
        anticipato. Chi registra l’uscita in cassa li vede, con i link per pagarti.
      </p>
      <p className="text-xs text-muted">
        Dal telefono Android, con l’app installata: nell’app di PayPal, Satispay o della banca premi
        «Condividi» sul tuo link o IBAN e scegli questa app — arrivi qui con il modulo già
        compilato.
      </p>
      {metodi.length === 0 ? (
        <p className="text-sm text-muted">Non hai ancora indicato nessun metodo.</p>
      ) : (
        <div className="space-y-2">
          {metodi.map((m) => (
            <div key={m.id} className="rounded-lg border border-line bg-surface2 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{m.nome}</p>
                  {m.intestatario && (
                    <p className="text-xs text-muted">Intestato a {m.intestatario}</p>
                  )}
                  {m.iban && <p className="num text-xs text-muted">{ibanLeggibile(m.iban)}</p>}
                  {m.link && (
                    <p className="text-xs text-muted [overflow-wrap:anywhere]">{m.link}</p>
                  )}
                  <p className="whitespace-pre-line break-words text-xs text-muted">
                    {m.istruzioni}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {linkDi(m) && <Badge tono="ok">link: diventa «Paga»</Badge>}
                    {ibanDi(m) && <Badge tono="info">IBAN: si copia</Badge>}
                    {cosaManca(m) && <Badge tono="warn">{cosaManca(m)}</Badge>}
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1.5">
                  <BottoneModale
                    etichetta="Modifica"
                    icona="modifica"
                    titolo={`Modifica ${m.nome}`}
                    className="btn-ghost btn-sm"
                  >
                    <FormAzione azione={salvaMetodoPersonale} className="space-y-4">
                      <input type="hidden" name="id" value={m.id} />
                      <CampiTipoMetodo metodo={m} />
                      <PiedeFinestra>
                        <Invia icona="salva">Salva</Invia>
                      </PiedeFinestra>
                    </FormAzione>
                  </BottoneModale>
                  <BottoneElimina
                    azione={eliminaMetodoPersonale}
                    valori={{ id: m.id }}
                    conferma={`Togliere «${m.nome}»?`}
                    etichetta={`Togli ${m.nome}`}
                    piccolo
                  />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
