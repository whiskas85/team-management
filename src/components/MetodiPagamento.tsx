'use client';

import { useEffect, useState } from 'react';
import { ibanLeggibile } from '@/lib/metodi-tipi';
import { BottoneOnline } from './BottoneOnline';
import { Icona } from './Icona';

export type MetodoDaMostrare = {
  id: string;
  nome: string;
  /** Cos'è, in due parole: «Bonifico al conto del club», «Satispay di Mario». */
  descrizione?: string | null;
  istruzioni: string | null;
  /** Il link per pagare, se c'è: diventa «Paga con …». */
  link: string | null;
  /** L'IBAN, se c'è: diventa «Copia IBAN». */
  iban: string | null;
  /** A chi è intestato il conto. */
  intestatario?: string | null;
  /** L'IBAN sta già scritto nelle istruzioni: non si ripete. */
  ibanNelTesto?: boolean;
  /** Collegato a un account business: si paga da qui e la quota si salda da sola. */
  online?: boolean;
};

/**
 * Come si paga: un metodo per scheda, con quello che serve per farlo.
 *
 * Prima stavano tutti in un riquadro grigio, una riga ciascuno, dentro la
 * finestra «Ho pagato» — cioè dove arriva chi ha già pagato. Chi doveva
 * ancora farlo non ci entrava, e se ci entrava trovava da ricopiare a mano un
 * IBAN o un indirizzo PayPal. Adesso ogni metodo ha il suo pulsante: il link
 * si apre, l'IBAN si copia.
 *
 * **Il pulsante premuto dice anche come si è pagato.** Chi preme «Paga con
 * PayPal», o copia l'IBAN del bonifico, ha appena scelto il metodo: se gli si
 * chiede di sceglierlo di nuovo nel modulo qui sotto, lo si fa lavorare due
 * volte — e chi ha fretta lascia il primo della lista. Allora il menu del
 * modulo si mette da solo su quel metodo. Solo quello: non si paga niente e
 * non si invia niente, e il menu resta da cambiare a mano se serve.
 *
 * Lo stesso vale per **tutto il riquadro** di un metodo, non solo per i suoi
 * pulsanti: un bonifico con l'IBAN scritto per esteso, o «contanti al corso»,
 * un pulsante non ce l'hanno, e toccarne il riquadro è il modo naturale di
 * dire «pago così». Il riquadro scelto si accende, e segue il menu anche
 * quando lo si cambia a mano.
 */
export function MetodiPagamento({
  metodi,
  campoMetodo,
  causale,
  paymentId,
}: {
  metodi: MetodoDaMostrare[];
  /** La causale del bonifico di questa quota, se ne ha una: accanto all'IBAN. */
  causale?: string | null;
  /** La quota che si paga: serve ai metodi collegati. */
  paymentId?: string;
  /** L'id del menu «Con quale metodo» del modulo da compilare, se c'è. */
  campoMetodo?: string;
}) {
  const [copiato, setCopiato] = useState<string | null>(null);
  // il metodo scelto nel menu del modulo: accende il suo riquadro
  const [scelto, setScelto] = useState<string | null>(null);

  // si legge dal menu, e lo si ascolta: così il riquadro acceso è sempre
  // quello del menu, che lo si scelga da qui o dal menu stesso
  useEffect(() => {
    if (!campoMetodo) return;
    const menu = document.getElementById(campoMetodo);
    if (!(menu instanceof HTMLSelectElement)) return;
    const leggi = () => setScelto(menu.value || null);
    leggi();
    menu.addEventListener('change', leggi);
    return () => menu.removeEventListener('change', leggi);
  }, [campoMetodo]);

  // Il menu è del modulo, che non è di questo componente: lo si cerca per id
  // e gli si cambia il valore, come farebbe chi lo sceglie a mano. È un menu
  // non controllato, quindi al momento di inviare vale quello che c'è scritto.
  const scegli = (id: string) => {
    if (!campoMetodo) return;
    const menu = document.getElementById(campoMetodo);
    if (!(menu instanceof HTMLSelectElement)) return;
    if (![...menu.options].some((o) => o.value === id)) return;
    menu.value = id;
    menu.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const copia = async (id: string, testo: string, chiave = id) => {
    scegli(id);
    try {
      await navigator.clipboard.writeText(testo);
      setCopiato(chiave);
      setTimeout(() => setCopiato((c) => (c === chiave ? null : c)), 2000);
    } catch {
      /* il browser non lascia copiare: l'IBAN resta scritto, si seleziona a mano */
    }
  };

  return (
    <div className="space-y-2">
      {/* Sul telefono una colonna: il nome, le istruzioni, il pulsante largo
          sotto. Dal tablet in su una riga: a sinistra cosa è, a destra cosa
          si preme — come si legge una riga di un conto. */}
      {metodi.map((m) => (
        <div
          key={m.id}
          // tutto il riquadro sceglie il metodo; i pulsanti dentro fanno la
          // loro cosa e, salendo fin qui, lo scelgono anche loro
          {...(campoMetodo && !m.online && {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': scelto === m.id,
            title: `Pago con ${m.nome}`,
            onClick: () => scegli(m.id),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                scegli(m.id);
              }
            },
          })}
          className={`rounded-lg border p-3 text-left transition-colors sm:flex sm:items-center sm:justify-between sm:gap-4 ${
            campoMetodo && !m.online ? 'cursor-pointer' : ''
          } ${
            scelto === m.id
              ? 'border-nvg/60 bg-nvg/5'
              : 'border-line bg-surface2 hover:border-nvgdim'
          }`}
        >
          <div className="min-w-0">
            <p className="font-medium text-ink">{m.nome}</p>
            {m.online && (
              <p className="mt-0.5 text-xs text-muted">
                Importo già scritto, e la quota si salda da sola.
              </p>
            )}
            {m.descrizione && <p className="mt-0.5 text-xs text-ink/80">{m.descrizione}</p>}
            {m.intestatario && (
              <p className="mt-1 break-words text-xs text-ink">
                <span className="text-muted">Intestato a:</span> {m.intestatario}
              </p>
            )}
            {m.iban && !m.ibanNelTesto && (
              <p className="num mt-0.5 text-xs text-ink [overflow-wrap:anywhere]">
                <span className="text-muted">IBAN:</span> {ibanLeggibile(m.iban)}
              </p>
            )}
            {m.istruzioni && (
              <p className="mt-0.5 whitespace-pre-line break-words text-xs text-muted [overflow-wrap:anywhere]">
                {m.istruzioni}
              </p>
            )}
            {m.iban && causale && (
              <p className="mt-1 break-words text-xs text-ink [overflow-wrap:anywhere]">
                <span className="text-muted">Causale:</span> {causale}
              </p>
            )}
          </div>
          {m.online && paymentId && (
            <div className="mt-2.5 sm:mt-0 sm:shrink-0">
              <BottoneOnline
                metodoId={m.id}
                paymentId={paymentId}
                className="btn-primary btn-sm w-full justify-center"
              >
                Paga con {m.nome}
              </BottoneOnline>
            </div>
          )}
          {(m.link || m.iban) && (
            <div className="mt-2.5 flex flex-wrap gap-2 sm:mt-0 sm:shrink-0 sm:flex-col sm:items-stretch">
              {m.link && (
                <a
                  href={m.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => scegli(m.id)}
                  className="btn-primary btn-sm flex-1 justify-center sm:flex-none"
                >
                  <Icona nome="apri" size={15} />
                  Paga con {m.nome}
                </a>
              )}
              {m.iban && (
                <button
                  type="button"
                  onClick={() => copia(m.id, m.iban!)}
                  className="btn-ghost btn-sm flex-1 justify-center sm:flex-none"
                >
                  {copiato === m.id ? 'IBAN copiato' : 'Copia IBAN'}
                </button>
              )}
              {m.iban && m.intestatario && (
                <button
                  type="button"
                  onClick={() => copia(m.id, m.intestatario!, `${m.id}:intestatario`)}
                  className="btn-ghost btn-sm flex-1 justify-center sm:flex-none"
                >
                  {copiato === `${m.id}:intestatario` ? 'Nome copiato' : 'Copia intestatario'}
                </button>
              )}
              {m.iban && causale && (
                <button
                  type="button"
                  onClick={() => copia(m.id, causale, `${m.id}:causale`)}
                  className="btn-ghost btn-sm flex-1 justify-center sm:flex-none"
                >
                  {copiato === `${m.id}:causale` ? 'Causale copiata' : 'Copia causale'}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
