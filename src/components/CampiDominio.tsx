'use client';

import { useState } from 'react';
import { Campo } from './ui';
import { FORNITORI_CASELLE } from '@/lib/posta-domini';

type Dominio = {
  dominio: string;
  fornitore: string;
  imapHost: string;
  imapPorta: number;
  smtpHost: string;
  smtpPorta: number;
};

/** Il dominio e chi ne tiene la posta: dei fornitori noti i server si sanno già. */
export function CampiDominio({ dominio, proposto }: { dominio?: Dominio; proposto?: string }) {
  const [fornitore, setFornitore] = useState(dominio?.fornitore ?? 'aruba');
  const noto = FORNITORI_CASELLE.find((f) => f.id === fornitore);
  return (
    <div className="space-y-4">
      <Campo label="Dominio *">
        <input
          name="dominio"
          required
          autoCapitalize="none"
          defaultValue={dominio?.dominio ?? proposto}
          placeholder="lamiasquadra.it"
          className="input"
        />
      </Campo>
      <Campo label="Fornitore della posta">
        <select
          name="fornitore"
          value={fornitore}
          onChange={(e) => setFornitore(e.target.value)}
          className="input"
        >
          {FORNITORI_CASELLE.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
          <option value="altro">Altro (scrivo io i server)</option>
        </select>
        <p className="mt-1 text-[11px] text-muted">
          {noto
            ? noto.nota
            : 'Cerca «IMAP» e «SMTP» nelle istruzioni del fornitore. Microsoft 365 per ora non si può: non accetta più utente e password.'}
        </p>
      </Campo>
      {!noto && (
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <Campo label="Server per leggere (IMAP) *">
            <input
              name="imapHost"
              required
              autoCapitalize="none"
              defaultValue={dominio?.fornitore === 'altro' ? dominio.imapHost : ''}
              className="input"
            />
          </Campo>
          <Campo label="Porta">
            <input
              name="imapPorta"
              type="number"
              defaultValue={dominio?.imapPorta ?? 993}
              className="input"
            />
          </Campo>
          <Campo label="Server per mandare (SMTP) *">
            <input
              name="smtpHost"
              required
              autoCapitalize="none"
              defaultValue={dominio?.fornitore === 'altro' ? dominio.smtpHost : ''}
              className="input"
            />
          </Campo>
          <Campo label="Porta">
            <input
              name="smtpPorta"
              type="number"
              defaultValue={dominio?.smtpPorta ?? 465}
              className="input"
            />
          </Campo>
        </div>
      )}
    </div>
  );
}
