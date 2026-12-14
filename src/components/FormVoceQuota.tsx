'use client';

import { useState } from 'react';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { Campo } from './ui';
import { PiedeFinestra } from './PiedeFinestra';
import { TendinaCerca } from './TendinaCerca';
import { aggiungiVoceQuota } from '@/actions/rinnovi';

export type VoceListino = {
  id: string;
  nome: string;
  importo: string;
  cassa: string;
  /** Per quale anno vale; vuoto: sempre. */
  anno: string | null;
  /** È una tariffa d'iscrizione o di rinnovo che va con questo modello. */
  proposta: boolean;
};

/**
 * Una voce della quota di un modello: si sceglie dal listino (le tariffe
 * d'iscrizione e di rinnovo in cima) oppure si scrive a mano, con la cassa in
 * cui entrano i soldi.
 */
export function FormVoceQuota({
  modelloId,
  listino,
  casse,
}: {
  modelloId: string;
  listino: VoceListino[];
  casse: { id: string; nome: string }[];
}) {
  const proposte = listino.filter((v) => v.proposta);
  const altre = listino.filter((v) => !v.proposta);
  const [scelta, setScelta] = useState(
    proposte[0]?.id ?? (listino.length ? listino[0].id : 'mano'),
  );
  const voce = listino.find((v) => v.id === scelta);
  const etichetta = (v: VoceListino) =>
    `${v.nome} · ${v.importo}${v.cassa ? ` · ${v.cassa}` : ''}${v.anno ? ` (${v.anno})` : ''}`;

  return (
    <FormAzione azione={aggiungiVoceQuota}>
      <input type="hidden" name="modelloId" value={modelloId} />
      <Campo label="Voce">
        <TendinaCerca
          name="tariffaId"
          value={scelta === 'mano' ? '' : scelta}
          onChange={(v) => setScelta(v || 'mano')}
          vuota="Una voce scritta a mano…"
          cerca="Cerca nel listino"
          opzioni={[
            ...proposte.map((v) => ({
              valore: v.id,
              etichetta: etichetta(v),
              gruppo: 'Proposte: iscrizione e rinnovo',
            })),
            ...altre.map((v) => ({
              valore: v.id,
              etichetta: etichetta(v),
              gruppo: 'Altre voci del listino',
            })),
          ]}
        />
      </Campo>

      {voce ? (
        <p className="text-xs text-muted">
          Dal listino: se lì cambia l’importo, cambia anche qui per chi accetta dopo.{' '}
          {voce.cassa
            ? `I soldi entrano nella cassa «${voce.cassa}».`
            : 'I soldi entrano nella cassa del club.'}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo label="Come si chiama *">
            <input name="nome" required className="input" placeholder="es. Tesseramento FIGT" />
          </Campo>
          <Campo label="Importo (€) *">
            <input name="importo" type="number" step="0.01" min="0.01" required className="input" />
          </Campo>
          <Campo label="In che cassa">
            <select name="cassaId" className="input" defaultValue="">
              <option value="">Cassa del club</option>
              {casse.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Campo>
        </div>
      )}

      <PiedeFinestra>
        <Invia icona="aggiungi">Aggiungi</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}
