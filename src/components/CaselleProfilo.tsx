import Link from 'next/link';
import { Badge, Campo } from './ui';
import { FormAzione } from './Form';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Invia } from './Bottone';
import { BottoneElimina } from './CardRiga';
import { EditoreMarkdown, STRUMENTI_EMAIL } from './EditoreMarkdown';
import { collegaCasella, scollegaCasella } from '@/actions/caselle';
import { FORNITORI_CASELLE } from '@/lib/posta-domini';
import { linkPosta } from '@/lib/posta-link';

type Dominio = { dominio: string; fornitore: string };
type Casella = {
  id: string;
  email: string;
  nomeMittente: string;
  firma: string;
  avvisi: boolean;
  errore: string | null;
};

function Modulo({ casella, domini }: { casella?: Casella; domini: Dominio[] }) {
  const note = [
    ...new Set(
      domini
        .filter((d) => !casella || casella.email.endsWith(`@${d.dominio}`))
        .flatMap((d) => FORNITORI_CASELLE.find((f) => f.id === d.fornitore && f.id !== 'aruba')?.nota ?? []),
    ),
  ];
  return (
    <FormAzione azione={collegaCasella}>
      {casella && <input type="hidden" name="id" value={casella.id} />}
      <div className="space-y-4">
        {!casella && (
          <Campo label="Indirizzo della casella *">
            <input
              name="email"
              type="email"
              required
              autoComplete="off"
              maxLength={200}
              placeholder={`nome@${domini[0].dominio}`}
              className="input"
            />
          </Campo>
        )}
        <Campo label={casella ? 'Password (vuota: resta quella salvata)' : 'Password della casella *'}>
          <input
            name="password"
            type="password"
            required={!casella}
            autoComplete="new-password"
            className="input"
          />
          <p className="mt-1 text-[11px] text-muted">
            È quella della casella, non del gestionale. Si prova subito e si salva cifrata.
            {note.map((n) => ` ${n}`)}
          </p>
        </Campo>
        <Campo label="Nome che vede chi riceve">
          <input
            name="nomeMittente"
            defaultValue={casella?.nomeMittente}
            maxLength={100}
            placeholder="es. Segreteria"
            className="input"
          />
        </Campo>
        <div>
          <span className="label">Firma, in fondo alle email</span>
          <EditoreMarkdown
            nome="firma"
            valore={casella?.firma}
            righe={3}
            strumenti={STRUMENTI_EMAIL}
            aiuto={false}
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            name="avvisi"
            defaultChecked={casella?.avvisi ?? true}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
          />
          <span>
            Avvisami quando arriva posta
            <span className="block text-[11px] text-muted">
              Con una notifica, sui dispositivi dove le hai accese.
            </span>
          </span>
        </label>
      </div>
      <PiedeFinestra>
        <Invia icona="salva">{casella ? 'Salva' : 'Collega'}</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}

/** La posta della squadra, nel profilo: ognuno collega la casella di cui ha la password. */
export function CaselleProfilo({
  caselle,
  domini,
  guardando,
}: {
  caselle: Casella[];
  domini: Dominio[];
  /** Si guarda il profilo di un altro: si vede che c'è, non si tocca. */
  guardando: boolean;
}) {
  return (
    <div id="posta" className="card mb-6 scroll-mt-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="titolo-sezione">Posta della squadra</p>
          <p className="mt-1 text-xs text-muted">
            {caselle.length === 0
              ? `Collega la tua casella ${domini.map((d) => `@${d.dominio}`).join(' o ')} per leggere e scrivere da qui`
              : caselle.length === 1
                ? '1 casella collegata'
                : `${caselle.length} caselle collegate`}
          </p>
        </div>
        {!guardando && (
          <BottoneModale
            etichetta="Collega"
            icona="aggiungi"
            titolo="Collega una casella"
            className="btn-ghost btn-sm shrink-0"
          >
            <Modulo domini={domini} />
          </BottoneModale>
        )}
      </div>
      {caselle.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {caselle.map((c) => (
            <li key={c.id} className="flex items-start gap-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-medium">
                  {guardando ? (
                    c.email
                  ) : (
                    <Link href={linkPosta('', { c: c.id })} className="hover:underline">
                      {c.email}
                    </Link>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {c.errore ? (
                    <Badge tono="danger">password da riscrivere</Badge>
                  ) : c.avvisi ? (
                    'Notifiche accese'
                  ) : (
                    'Notifiche spente'
                  )}
                </p>
              </div>
              {!guardando && (
                <>
                  <BottoneElimina
                    azione={scollegaCasella}
                    valori={{ id: c.id }}
                    conferma={`Scollegare ${c.email}? Le email restano dal fornitore, qui si cancella la password.`}
                    etichetta={`Scollega ${c.email}`}
                  />
                  <BottoneModale
                    etichetta={`Modifica ${c.email}`}
                    titolo={c.email}
                    className="btn-ghost btn-sm"
                  >
                    <Modulo casella={c} domini={domini} />
                  </BottoneModale>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
