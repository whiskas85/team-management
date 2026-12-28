import { FormAzione } from './Form';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Invia } from './Bottone';
import { BottoneElimina } from './CardRiga';
import { CampiDominio } from './CampiDominio';
import { prisma } from '@/lib/db';
import { salvaDominioPosta, togliDominioPosta } from '@/actions/caselle';
import { FORNITORI_CASELLE } from '@/lib/posta-domini';

/**
 * I domini della squadra: su questi, e solo su questi, chi ha una casella la
 * collega dal profilo. Qui si vede quante sono, non di chi né cosa c'è dentro.
 */
export async function DominiPosta({ proposto }: { proposto: string }) {
  const domini = await prisma.dominioPosta.findMany({
    orderBy: { creatoIl: 'asc' },
    include: { _count: { select: { caselle: true } } },
  });
  return (
    <div id="domini" className="card mt-6 scroll-mt-24">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="titolo-sezione">Caselle della squadra</p>
          <p className="mt-1 text-xs text-muted">
            {domini.length === 0
              ? 'Aggiungi il dominio: ognuno potrà collegare la sua casella dal profilo, e leggere e scrivere da qui'
              : 'Su questi domini ognuno collega la sua casella dal profilo'}
          </p>
        </div>
        <BottoneModale
          etichetta="Aggiungi"
          icona="aggiungi"
          titolo="Nuovo dominio"
          className="btn-ghost btn-sm shrink-0"
        >
          <FormAzione azione={salvaDominioPosta}>
            <CampiDominio proposto={domini.length === 0 ? proposto : ''} />
            <PiedeFinestra>
              <Invia icona="salva">Aggiungi</Invia>
            </PiedeFinestra>
          </FormAzione>
        </BottoneModale>
      </div>
      {domini.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {domini.map((d) => (
            <li key={d.id} className="flex items-start gap-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="break-all text-sm font-medium">@{d.dominio}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {FORNITORI_CASELLE.find((f) => f.id === d.fornitore)?.nome ?? d.imapHost} ·{' '}
                  {d._count.caselle === 1
                    ? '1 casella collegata'
                    : `${d._count.caselle} caselle collegate`}
                </p>
              </div>
              <BottoneElimina
                azione={togliDominioPosta}
                valori={{ id: d.id }}
                conferma={`Togliere ${d.dominio}? ${d._count.caselle ? 'Le caselle collegate si scollegano. ' : ''}Le email restano dal fornitore.`}
                etichetta={`Togli ${d.dominio}`}
              />
              <BottoneModale
                etichetta={`Modifica ${d.dominio}`}
                titolo={d.dominio}
                className="btn-ghost btn-sm"
              >
                <FormAzione azione={salvaDominioPosta}>
                  <input type="hidden" name="id" value={d.id} />
                  <CampiDominio dominio={d} />
                  <PiedeFinestra>
                    <Invia icona="salva">Salva</Invia>
                  </PiedeFinestra>
                </FormAzione>
              </BottoneModale>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
