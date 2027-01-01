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
}: {
  metodo?: DatiMetodo & { nome: string };
  tipoIniziale?: TipoMetodo;
}) {
  const [tipo, setTipo] = useState<TipoMetodo>(metodo?.tipo ?? tipoIniziale);
  const [nome, setNome] = useState(metodo?.nome ?? NOME_TIPO[tipoIniziale]);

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

      {conLink(tipo) && (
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
