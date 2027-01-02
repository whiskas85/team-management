'use client';

import { useState } from 'react';
import { SILENZI } from '@/lib/chat-tipi';
import { PiedeFinestra } from '../PiedeFinestra';
import { chiedi, messaggioErrore } from './vivo';

/** Per quanto silenziare una chat: si riaccende da sola, o resta spenta finché non la si riaccende. */
export function Silenzia({
  id,
  chiudi,
  onFatto,
}: {
  id: string;
  chiudi: () => void;
  onFatto: () => void;
}) {
  const [quanto, setQuanto] = useState<string>('sempre');
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (attende) return;
        setAttende(true);
        try {
          await chiedi(`/api/chat/${id}/stato`, { silenziata: quanto });
          chiudi();
          onFatto();
        } catch (e) {
          setErrore(messaggioErrore(e));
          setAttende(false);
        }
      }}
    >
      <p className="text-sm text-muted">
        Gli altri non vedono che l’hai silenziata. I messaggi arrivano lo stesso: li trovi aprendo la chat.
      </p>
      <div role="radiogroup" aria-label="Per quanto" className="-mx-5 mt-3">
        {SILENZI.map((s) => (
          <label
            key={s.chiave}
            className="flex cursor-pointer items-center gap-3 px-5 py-3 text-sm hover:bg-surface2"
          >
            <input
              type="radio"
              name="quanto"
              className="h-5 w-5 accent-nvg"
              checked={quanto === s.chiave}
              onChange={() => setQuanto(s.chiave)}
            />
            {s.etichetta}
          </label>
        ))}
      </div>
      {errore && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errore}
        </p>
      )}
      <PiedeFinestra>
        <button className="btn-primary" disabled={attende}>
          Silenzia
        </button>
      </PiedeFinestra>
    </form>
  );
}
