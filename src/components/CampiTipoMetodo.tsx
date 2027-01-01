'use client';

import { useState } from 'react';
import type { TipoMetodo } from '@prisma/client';
import {
  conIban,
  conLink,
  ibanDi,
  ibanLeggibile,
  linkDi,
  NOME_TIPO,
  TIPI_METODO,
  type DatiMetodo,
} from '@/lib/metodi-tipi';
import { Campo } from './ui';

const ESEMPIO_LINK: Partial<Record<TipoMetodo, string>> = {
  PAYPAL: 'paypal.me/lamiasquadra',
  SATISPAY: 'il link dal profilo o dal negozio Satispay',
  ALTRO: 'revolut.me/…',
};

/**
 * Con cosa si paga, e i campi che servono: gli stessi per i metodi di una
 * cassa e per quelli con cui una persona si fa pagare.
 *
 * Un metodo scritto quando era tutto un testo si apre con IBAN e link già al
 * loro posto: basta salvare. Il testo resta com'è, e lo accorcia chi vuole.
 */
export function CampiTipoMetodo({
  metodo,
  tipoIniziale = 'BONIFICO',
  conBusiness = false,
}: {
  metodo?: DatiMetodo & { nome: string; business?: boolean; prova?: boolean };
  tipoIniziale?: TipoMetodo;
  /** Per i metodi di una cassa: PayPal e Satispay possono essere collegati. */
  conBusiness?: boolean;
}) {
  const [tipo, setTipo] = useState<TipoMetodo>(metodo?.tipo ?? tipoIniziale);
  const [nome, setNome] = useState(metodo?.nome ?? NOME_TIPO[tipoIniziale]);

  const [vuoleBusiness, setBusiness] = useState(metodo?.business ?? false);
  const business = conBusiness && vuoleBusiness && (tipo === 'PAYPAL' || tipo === 'SATISPAY');
  // le chiavi salvate valgono per quel tipo: cambiandolo servono le sue
  const collegato = !!metodo?.business && metodo.tipo === tipo;

  const cambia = (t: TipoMetodo) => {
    // il nome segue il tipo finché è quello proposto: uno scritto a mano resta
    if (!nome.trim() || nome === NOME_TIPO[tipo]) setNome(t === 'ALTRO' ? '' : NOME_TIPO[t]);
    setTipo(t);
  };
  const iban = metodo ? ibanDi(metodo) : null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <p className="label">Con cosa si paga *</p>
        <input type="hidden" name="tipo" value={tipo} />
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Con cosa si paga">
          {TIPI_METODO.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              onClick={() => cambia(t)}
              className={`rounded-md border px-3 py-1.5 text-sm ${
                tipo === t ? 'border-nvg/40 bg-nvg/10 text-nvg' : 'border-line text-muted'
              }`}
            >
              {NOME_TIPO[t]}
            </button>
          ))}
        </div>
      </div>

      <Campo label="Nome *" span>
        <input
          name="nome"
          required
          maxLength={60}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          className="input"
          placeholder="Come lo legge chi paga"
        />
      </Campo>

      {conIban(tipo) && (
        <>
          <Campo label="Intestatario del conto" span>
            <input
              name="intestatario"
              maxLength={120}
              defaultValue={metodo?.intestatario ?? ''}
              className="input"
              placeholder="Com’è scritto in banca"
            />
          </Campo>
          <Campo label="IBAN" span>
            <input
              name="iban"
              maxLength={50}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              defaultValue={iban ? ibanLeggibile(iban) : ''}
              className="input num uppercase"
              placeholder="IT00 X000 0000 0000 0000 0000 000"
            />
          </Campo>
        </>
      )}

      {conBusiness && (tipo === 'PAYPAL' || tipo === 'SATISPAY') && (
        <div className="sm:col-span-2">
          <p className="label">Che account è</p>
          <input type="hidden" name="business" value={business ? '1' : ''} />
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Che account è">
            {[
              {
                si: false,
                titolo: 'Solo il link',
                testo: 'Un account qualsiasi. Chi paga apre il link, poi lo segnala e tu confermi.',
              },
              {
                si: true,
                titolo: 'Business collegato',
                testo: 'Chi paga trova l’importo già scritto e la quota si salda da sola.',
              },
            ].map((v) => (
              <button
                key={v.titolo}
                type="button"
                role="radio"
                aria-checked={business === v.si}
                onClick={() => setBusiness(v.si)}
                className={`rounded-md border px-3 py-2 text-left text-sm ${
                  business === v.si ? 'border-nvg/40 bg-nvg/10 text-nvg' : 'border-line text-ink'
                }`}
              >
                {v.titolo}
                <span className="mt-0.5 block text-[11px] text-muted">{v.testo}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {business && <ChiaviBusiness key={tipo} tipo={tipo} metodo={metodo} collegato={collegato} />}

      {conLink(tipo) && !business && (
        <Campo label="Link per pagare" span>
          <input
            name="link"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            key={tipo}
            defaultValue={(metodo && linkDi(metodo)) ?? ''}
            className="input"
            placeholder={ESEMPIO_LINK[tipo]}
          />
          <p className="mt-1 text-[11px] text-muted">
            Chi paga trova il pulsante «Paga con {nome || NOME_TIPO[tipo]}» che lo apre.
          </p>
        </Campo>
      )}

      <Campo label="Altre indicazioni per chi paga" span>
        <textarea
          name="istruzioni"
          rows={2}
          maxLength={1000}
          defaultValue={metodo?.istruzioni ?? ''}
          className="input"
          placeholder={tipo === 'CONTANTI' ? 'A chi darli, e quando' : 'Facoltative'}
        />
      </Campo>
    </div>
  );
}

/** Le chiavi dell'account business. Quelle salvate non si rileggono mai. */
function ChiaviBusiness({
  tipo,
  metodo,
  collegato,
}: {
  tipo: TipoMetodo;
  metodo?: { prova?: boolean };
  collegato: boolean;
}) {
  const tieni = collegato ? 'Già salvato: vuoto per tenerlo' : '';
  return (
    <div
      data-collegato={tipo}
      className="space-y-4 rounded-lg border border-line bg-surface2/40 p-3 sm:col-span-2"
    >
      {tipo === 'PAYPAL' ? (
        <>
          <p className="text-[11px] text-muted">
            Su developer.paypal.com, con il tuo account business: «Apps &amp; Credentials», scegli
            «Live», crea un’app e copia qui le due chiavi.
          </p>
          <Campo label={collegato ? 'Client ID' : 'Client ID *'} span>
            <input
              name="chiaveId"
              autoComplete="off"
              spellCheck={false}
              required={!collegato}
              className="input"
              placeholder={tieni}
            />
          </Campo>
          <Campo label={collegato ? 'Secret' : 'Secret *'} span>
            <input
              name="segreto"
              type="password"
              autoComplete="new-password"
              required={!collegato}
              className="input"
              placeholder={tieni}
            />
          </Campo>
        </>
      ) : (
        <>
          <p className="text-[11px] text-muted">
            Su business.satispay.com: «Negozi online», «Genera un token di attivazione». Vale una
            volta sola: se qualcosa va storto, generane un altro.
          </p>
          <Campo label={collegato ? 'Token di attivazione' : 'Token di attivazione *'} span>
            <input
              name="segreto"
              type="password"
              autoComplete="new-password"
              required={!collegato}
              className="input"
              placeholder={collegato ? 'Già collegato: vuoto per tenerlo' : ''}
            />
          </Campo>
        </>
      )}
      <label className="flex min-w-0 items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="prova"
          defaultChecked={metodo?.prova ?? false}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
        />
        <span className="min-w-0">
          Sono chiavi di prova ({tipo === 'PAYPAL' ? 'Sandbox' : 'staging'})
          <span className="block text-[11px] text-muted">
            Niente soldi veri: chi paga non vede il metodo, e tu puoi fare un pagamento finto.
          </span>
        </span>
      </label>
    </div>
  );
}
