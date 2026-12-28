import Link from 'next/link';
import { Campo } from './ui';
import { FormAzione } from './Form';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Invia } from './Bottone';
import { BottoneElimina } from './CardRiga';
import { eliminaIndirizzo, salvaIndirizzo } from '@/actions/rubrica';
import { rubricaConUsi, type VoceConUsi } from '@/lib/rubrica';

function Modulo({ voce }: { voce?: VoceConUsi }) {
  return (
    <FormAzione azione={salvaIndirizzo}>
      {voce && <input type="hidden" name="id" value={voce.id} />}
      <div className="space-y-4">
        <Campo label="Di chi è">
          <input
            name="nome"
            defaultValue={voce?.nome}
            maxLength={100}
            placeholder="es. Segreteria"
            className="input"
          />
        </Campo>
        <Campo label="Email *">
          <input
            name="email"
            type="email"
            required
            defaultValue={voce?.email}
            maxLength={200}
            className="input"
          />
        </Campo>
        {voce && (
          <>
            <p className="text-xs text-muted">
              {voce.usi.length
                ? `Il nuovo indirizzo vale subito ovunque sia usato: ${voce.usi.map((u) => u.dove).join(', ')}.`
                : 'Per ora non lo usa niente.'}
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="unisci"
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
              />
              <span>
                Unisci le due voci
                <span className="block text-[11px] text-muted">
                  Serve solo se il nuovo indirizzo è già in rubrica: ne resta una, usata da entrambe
                  le parti.
                </span>
              </span>
            </label>
          </>
        )}
      </div>
      <PiedeFinestra>
        <Invia icona="salva">Salva</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}

/** Un elenco di posti, coi link per andarci. */
const Posti = ({ luoghi }: { luoghi: { dove: string; href: string }[] }) => (
  <>
    {luoghi.map((l, i) => (
      <span key={i}>
        {i > 0 && ', '}
        <Link href={l.href} className="hover:underline">
          {l.dove}
        </Link>
      </span>
    ))}
  </>
);

/**
 * La rubrica delle email, in «La mia squadra»: ogni indirizzo una volta sola,
 * dove è usato, e dove è ancora scritto a mano (dentro un testo, in un
 * account) e quindi va cambiato lì.
 */
export async function RubricaEmail() {
  const voci = await rubricaConUsi();
  return (
    <div id="rubrica" className="card mt-6 scroll-mt-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="titolo-sezione">Rubrica delle email</p>
          <p className="mt-1 text-xs text-muted">
            {voci.length === 1 ? '1 indirizzo' : `${voci.length} indirizzi`} · cambiandone uno qui,
            cambia ovunque sia usato
          </p>
        </div>
        <BottoneModale
          etichetta="Aggiungi"
          icona="aggiungi"
          titolo="Nuovo indirizzo"
          className="btn-ghost btn-sm shrink-0"
        >
          <Modulo />
        </BottoneModale>
      </div>
      {voci.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {voci.map((v) => {
            const gruppi = [...new Set(v.aMano.map((l) => l.indirizzo))];
            return (
              <li key={v.id} className="py-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="break-all text-sm font-medium">{v.nome || v.email}</p>
                    {v.nome && <p className="break-all text-xs text-muted">{v.email}</p>}
                  </div>
                  <BottoneElimina
                    azione={eliminaIndirizzo}
                    valori={{ id: v.id }}
                    conferma={`Togliere ${v.nome || v.email} dalla rubrica?`}
                    etichetta={`Togli ${v.nome || v.email}`}
                  />
                  <BottoneModale
                    etichetta={`Modifica ${v.nome || v.email}`}
                    icona="modifica"
                    titolo={v.nome || v.email}
                    className="btn-ghost btn-sm"
                  >
                    <Modulo voce={v} />
                  </BottoneModale>
                </div>
                <p className="mt-1 break-words text-xs text-muted">
                  {v.usi.length ? (
                    <>
                      Usato in: <Posti luoghi={v.usi} />
                    </>
                  ) : (
                    'Non usato'
                  )}
                </p>
                {gruppi.map((g) => (
                  <p key={g} className="mt-1 break-words text-xs text-warn">
                    {g === v.email
                      ? 'Scritto a mano, da cambiare lì: '
                      : `Il vecchio ${g} è ancora scritto a mano in: `}
                    <Posti luoghi={v.aMano.filter((l) => l.indirizzo === g)} />
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
