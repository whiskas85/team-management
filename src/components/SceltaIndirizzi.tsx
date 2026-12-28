'use client';

import { useState, useTransition } from 'react';
import { TendinaCerca } from './TendinaCerca';
import { Icona } from './Icona';
import { aggiungiIndirizzo } from '@/actions/rubrica';
import type { VoceRubrica } from '@/lib/rubrica';

/**
 * Un'email in un modulo: non si scrive, **si sceglie dalla rubrica** della
 * squadra. Così un indirizzo che cambia si corregge una volta sola.
 *
 * Se manca si aggiunge da qui, senza lasciare il modulo a metà. Nel modulo
 * vanno gli id delle voci, uno per campo nascosto (`name`).
 */
export function SceltaIndirizzi({
  name,
  rubrica,
  scelti: iniziali,
  uno = false,
  vuota = 'Nessuno',
  etichetta,
}: {
  name: string;
  rubrica: VoceRubrica[];
  /** Gli id già scelti. */
  scelti: string[];
  /** Un indirizzo solo, invece di un elenco. */
  uno?: boolean;
  /** Con `uno`, la voce che vuol dire «niente». */
  vuota?: string;
  etichetta: string;
}) {
  const [aggiunte, setAggiunte] = useState<VoceRubrica[]>([]);
  const [scelti, setScelti] = useState(iniziali);
  const [nuovo, setNuovo] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, avvia] = useTransition();

  const tutte = [...rubrica, ...aggiunte.filter((a) => !rubrica.some((v) => v.id === a.id))];
  const opzioni = tutte
    .filter((v) => uno || !scelti.includes(v.id))
    .map((v) => ({
      valore: v.id,
      etichetta: v.nome ? `${v.nome} · ${v.email}` : v.email,
    }));

  const scegli = (id: string) => {
    if (uno) setScelti(id ? [id] : []);
    else if (id) setScelti((s) => (s.includes(id) ? s : [...s, id]));
  };
  const chiudi = () => {
    setNuovo(false);
    setNome('');
    setEmail('');
    setErrore('');
  };
  const crea = () =>
    avvia(async () => {
      const esito = await aggiungiIndirizzo(nome, email).catch(() => ({
        errore: 'Non sono riuscito ad aggiungerlo: riprova.',
      }));
      if ('errore' in esito) return setErrore(esito.errore);
      setAggiunte((a) => [...a, esito.voce]);
      scegli(esito.voce.id);
      chiudi();
    });
  // Invio aggiunge l'indirizzo, non manda il modulo che lo contiene
  const invio = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!attesa) crea();
  };

  return (
    <div className="space-y-2">
      {scelti.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      {!uno && scelti.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {scelti.map((id) => {
            const v = tutte.find((x) => x.id === id);
            if (!v) return null;
            return (
              <li
                key={id}
                className="flex max-w-full items-center gap-1 rounded-md border border-line bg-surface2 py-1 pl-2.5 pr-1 text-sm"
              >
                <span className="min-w-0 break-all">
                  {v.nome || v.email}
                  {v.nome && <span className="block text-[11px] text-muted">{v.email}</span>}
                </span>
                <button
                  type="button"
                  aria-label={`Togli ${v.nome || v.email}`}
                  title="Togli"
                  onClick={() => setScelti((s) => s.filter((x) => x !== id))}
                  className="shrink-0 rounded p-1.5 text-muted hover:text-danger"
                >
                  <Icona nome="chiudi" size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(uno || opzioni.length > 0) && (
        <TendinaCerca
          opzioni={opzioni}
          value={uno ? (scelti[0] ?? '') : ''}
          onChange={scegli}
          vuota={uno ? vuota : undefined}
          segnaposto="Aggiungi dalla rubrica…"
          cerca="Cerca nome o indirizzo…"
          aria-label={etichetta}
        />
      )}
      {nuovo ? (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <input
            autoFocus
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={invio}
            maxLength={100}
            placeholder="Di chi è (es. Segreteria)"
            aria-label="Nome del nuovo indirizzo"
            className="input"
          />
          <input
            type="text"
            inputMode="email"
            autoCapitalize="none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={invio}
            maxLength={200}
            placeholder="nome@esempio.it"
            aria-label="Nuovo indirizzo email"
            className="input"
          />
          {errore && (
            <p role="alert" className="text-xs text-danger">
              {errore}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={chiudi} className="btn-ghost btn-sm">
              Annulla
            </button>
            <button type="button" onClick={crea} disabled={attesa} className="btn-primary btn-sm">
              Aggiungi alla rubrica
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNuovo(true)}
          className="inline-flex items-center gap-1 text-xs text-nvg hover:underline"
        >
          <Icona nome="aggiungi" size={13} /> Nuovo indirizzo
        </button>
      )}
    </div>
  );
}
