import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Campo } from './ui';
import { presentatiDemo } from '@/actions/demo';

/**
 * Il modulo con cui chi prova la demo si presenta, prima di scegliere il
 * personaggio: nome, cognome, telefono, email e, se vuole, la squadra.
 */
export function PresentatiDemo({ contatto }: { contatto: string }) {
  return (
    <div className="rounded-lg border border-nvg/40 bg-surface/80 p-5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-nvg">
        Prima di entrare, presentati
      </p>
      <p className="mt-1 text-sm text-muted">
        Il gestionale lo provi gratis e senza impegno. Lasciaci un recapito: se ti piace, ti
        richiamiamo per farlo avere alla tua squadra.
      </p>
      <FormAzione azione={presentatiDemo} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Nome *">
            <input name="nome" required autoComplete="given-name" className="input" />
          </Campo>
          <Campo label="Cognome *">
            <input name="cognome" required autoComplete="family-name" className="input" />
          </Campo>
          <Campo label="Telefono *">
            <input
              name="telefono"
              type="tel"
              required
              inputMode="tel"
              autoComplete="tel"
              className="input"
              placeholder="es. 333 123 4567"
            />
          </Campo>
          <Campo label="Email *">
            <input name="email" type="email" required autoComplete="email" className="input" />
          </Campo>
          <Campo label="La tua squadra di softair" span>
            <input
              name="squadra"
              autoComplete="organization"
              className="input"
              placeholder="facoltativa"
            />
          </Campo>
        </div>
        <label className="flex items-start gap-2 text-xs text-muted">
          <input type="checkbox" name="consenso" value="si" className="mt-0.5" />
          <span>
            Potete ricontattarmi su questi recapiti per parlarmi del gestionale (facoltativo).
          </span>
        </label>
        <p className="text-[11px] text-muted">
          I dati li riceve solo chi ha creato il gestionale ({contatto}), per sapere chi l’ha
          provato: non si usano per altro e non si passano a nessuno. Per farli cancellare basta
          scrivere a quell’indirizzo.
        </p>
        <Invia icona="freccia">Continua</Invia>
      </FormAzione>
    </div>
  );
}
