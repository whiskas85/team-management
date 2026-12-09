'use client';

import { useTransition } from 'react';
import { ritrovoPer } from '@/actions/tragitto';
import { spostaPasseggero } from '@/actions/macchine';
import { MappaViaggio, type PuntoCartina } from './MappaViaggio';
import { useModale } from './Modale';
import { mostraToast } from './Toast';
import { Icona } from './Icona';
import { PiedeFinestra } from './PiedeFinestra';

/**
 * «Dove sale?»: per chi è a bordo senza ritrovo, le tre scelte rapide di chi
 * guida. A casa sua (un ritrovo nuovo lì, nel posto della fila dove allunga
 * meno), in un ritrovo già deciso, o in un posto nuovo scelto sulla mappa.
 */
export function DoveSale({
  macchinaId,
  persona,
  casa,
  tappe,
  linea,
  punti,
  casaCartina,
}: {
  macchinaId: string;
  persona: { id: string; nome: string };
  /** L'indirizzo e quanto allunga; `null` se non l'ha condiviso o non si trova. */
  casa: { indirizzo: string; allunga: string | null } | null;
  tappe: { id: string; numero: number; luogo: string; chi: string[] }[];
  linea: [number, number][];
  punti: PuntoCartina[];
  casaCartina: PuntoCartina | null;
}) {
  const modale = useModale();
  const [inCorso, avvia] = useTransition();

  const esito = (r: { ok?: string; errore?: string }) => {
    if (r.errore) mostraToast(r.errore, 'errore');
    else {
      mostraToast(r.ok ?? 'Fatto.', 'ok');
      modale?.chiudi();
    }
  };

  const aCasa = () => avvia(async () => esito(await ritrovoPer(macchinaId, persona.id, 'casa')));
  const inTappa = (tappaId: string) =>
    avvia(async () => {
      const fd = new FormData();
      fd.set('id', macchinaId);
      fd.set('userId', persona.id);
      fd.set('tappaId', tappaId);
      const r = await spostaPasseggero({}, fd);
      esito(r.errore ? r : { ok: `${persona.nome} sale al ritrovo.` });
    });

  return (
    <div className={`space-y-5 ${inCorso ? 'pointer-events-none opacity-60' : ''}`}>
      <section>
        <p className="label">A casa sua</p>
        {casa ? (
          <button
            type="button"
            onClick={aCasa}
            className="mt-1 flex w-full items-center gap-3 rounded-lg border border-line p-3 text-left hover:border-nvg"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#a78bfa] text-sm font-bold text-[#0b0d0b]">
              ⌂
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm">{casa.indirizzo}</span>
              <span className="block text-xs text-muted">
                {!casa.allunga
                  ? 'Lo metto nel punto della fila dove pesa meno'
                  : casa.allunga.startsWith('+')
                    ? `Il viaggio si allunga di ${casa.allunga} · lo metto dove pesa meno`
                    : 'Non allunga il viaggio · lo metto dove pesa meno'}
              </span>
            </span>
            <Icona nome="aggiungi" size={16} />
          </button>
        ) : (
          <p className="mt-1 text-xs text-muted">
            {persona.nome} non ha condiviso l’indirizzo di casa, o non si trova sulla mappa.
          </p>
        )}
      </section>

      {tappe.length > 0 && (
        <section>
          <p className="label">In un ritrovo già deciso</p>
          <ul className="mt-1 space-y-1.5">
            {tappe.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => inTappa(t.id)}
                  className="flex w-full items-center gap-3 rounded-lg border border-line p-3 text-left hover:border-nvg"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-nvg text-sm font-bold text-nvg">
                    {t.numero}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">{t.luogo}</span>
                    {t.chi.length > 0 && (
                      <span className="block text-xs text-muted">Con {t.chi.join(', ')}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <p className="label">In un posto nuovo</p>
        <div className="mt-1">
          <MappaViaggio
            linea={linea}
            punti={punti}
            case_={casaCartina ? [casaCartina] : []}
            strumento={{
              macchinaId,
              puoAggiungere: true,
              per: { userId: persona.id, nome: persona.nome },
              onFatto: () => modale?.chiudi(),
            }}
          />
        </div>
      </section>

      <PiedeFinestra />
    </div>
  );
}
