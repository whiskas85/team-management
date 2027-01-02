'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { SondaggioVisto } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { PiedeFinestra } from '../PiedeFinestra';
import { useModale } from '../Modale';
import { chiedi, messaggioErrore } from './vivo';

/** Il sondaggio dentro un messaggio: si vota toccando la risposta. */
export function SondaggioInChat({
  s,
  fermo,
  onVota,
}: {
  s: SondaggioVisto;
  /** La chat è chiusa: si guarda soltanto. */
  fermo: boolean;
  onVota: (scelte: string[]) => void;
}) {
  const [chi, setChi] = useState<string | null>(null);
  const bloccato = fermo || !s.aperto || s.soloOsservo;
  const tocca = (id: string) => {
    if (bloccato) return;
    const scelta = s.miei.includes(id);
    onVota(s.multipla ? (scelta ? s.miei.filter((x) => x !== id) : [...s.miei, id]) : scelta ? [] : [id]);
  };
  return (
    <div className="w-64 max-w-full">
      <p className="font-semibold">{s.domanda}</p>
      <p className="mb-2 text-xs text-muted">
        {!s.aperto ? 'Chiuso' : s.soloOsservo ? 'Non è rivolto a te' : s.multipla ? 'Più risposte' : 'Una risposta'}
        {s.segreto && ' · voto segreto'}
      </p>
      <ul className="space-y-2">
        {s.opzioni.map((o) => {
          const mia = s.miei.includes(o.id);
          const quota = s.votanti ? Math.round((o.voti / s.votanti) * 100) : 0;
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={bloccato}
                onClick={() => tocca(o.id)}
                aria-pressed={mia}
                className="block w-full text-left"
              >
                <span className="flex items-start gap-2 text-sm">
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border ${
                      s.multipla ? 'rounded' : 'rounded-full'
                    } ${mia ? 'border-nvg bg-nvg text-nvgink' : 'border-muted'}`}
                  >
                    {mia && <Icona nome="approva" size={11} />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{o.testo}</span>
                  <span className="num text-xs text-muted">{quota}%</span>
                </span>
                <span className="ml-6 mt-1 block h-1 overflow-hidden rounded bg-ink/10">
                  <span className="block h-full rounded bg-nvg" style={{ width: `${quota}%` }} />
                </span>
              </button>
              {o.chi && o.voti > 0 && (
                <button
                  type="button"
                  onClick={() => setChi(chi === o.id ? null : o.id)}
                  className="ml-6 mt-0.5 text-left text-[11px] text-muted hover:text-ink"
                >
                  {chi === o.id ? o.chi.join(', ') : `${o.voti} ${o.voti === 1 ? 'voto' : 'voti'}`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        {s.votanti === 0 ? 'Nessuno ha ancora votato' : s.votanti === 1 ? '1 votante' : `${s.votanti} votanti`}
        {s.href && (
          <>
            {' · '}
            <Link href={s.href} className="text-nvg hover:underline">
              Apri il sondaggio
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

/** Un sondaggio nuovo per questa chat, o uno della squadra che c'è già. */
export function NuovoSondaggio({
  diSquadra,
  onManda,
}: {
  diSquadra: boolean;
  onManda: (corpo: Record<string, unknown>) => Promise<void>;
}) {
  const modale = useModale();
  const [gia, setGia] = useState(false);
  const [domanda, setDomanda] = useState('');
  const [opzioni, setOpzioni] = useState(['', '']);
  const [multipla, setMultipla] = useState(false);
  const [segreto, setSegreto] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [attende, setAttende] = useState(false);
  const [suoi, setSuoi] = useState<{ id: string; domanda: string }[] | null>(null);
  const [scelto, setScelto] = useState<string | null>(null);

  useEffect(() => {
    if (!gia || suoi) return;
    chiedi<{ sondaggi: { id: string; domanda: string }[] }>('/api/chat/sondaggi')
      .then((d) => setSuoi(d.sondaggi))
      .catch((e) => setErrore(messaggioErrore(e)));
  }, [gia, suoi]);

  const manda = async () => {
    setAttende(true);
    setErrore(null);
    try {
      if (gia && !scelto) throw new Error('Scegli un sondaggio.');
      await onManda(
        gia
          ? { tipo: 'SONDAGGIO', sondaggioId: scelto }
          : { tipo: 'SONDAGGIO', domanda, opzioni, multipla, segreto },
      );
      modale?.chiudi();
    } catch (e) {
      setErrore(messaggioErrore(e));
    } finally {
      setAttende(false);
    }
  };

  const scheda = (attiva: boolean) =>
    `flex-1 rounded-md border px-3 py-2 text-sm ${
      attiva ? 'border-nvgdim bg-nvg/10 text-nvg' : 'border-line text-muted hover:text-ink'
    }`;

  return (
    <div>
      <div className="min-h-[22rem] space-y-4">
        {diSquadra && (
          <div className="flex gap-2">
            <button type="button" className={scheda(!gia)} onClick={() => setGia(false)}>
              Nuovo
            </button>
            <button type="button" className={scheda(gia)} onClick={() => setGia(true)}>
              Della squadra
            </button>
          </div>
        )}
        {gia ? (
          <>
            <p className="text-sm text-muted">
              Resta un sondaggio della squadra: vota chi può votarlo nella sua pagina, e i voti sono gli
              stessi.
            </p>
            {suoi?.length === 0 && <p className="text-sm text-muted">Non ce ne sono di aperti.</p>}
            <ul className="-mx-5">
              {suoi?.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setScelto(s.id)}
                    aria-pressed={scelto === s.id}
                    className={`flex w-full items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-surface2 ${
                      scelto === s.id ? 'text-nvg' : ''
                    }`}
                  >
                    <Icona nome={scelto === s.id ? 'concludi' : 'sondaggio'} size={18} />
                    <span className="min-w-0 flex-1 break-words">{s.domanda}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <label className="block">
              <span className="label">Domanda</span>
              <input
                className="input"
                value={domanda}
                maxLength={300}
                onChange={(e) => setDomanda(e.target.value)}
              />
            </label>
            <div>
              <span className="label">Risposte</span>
              <div className="space-y-2">
                {opzioni.map((o, i) => (
                  <input
                    key={i}
                    className="input"
                    value={o}
                    maxLength={120}
                    aria-label={`Risposta ${i + 1}`}
                    placeholder={i < 2 ? `Risposta ${i + 1}` : 'Un’altra risposta'}
                    onChange={(e) => {
                      const nuove = opzioni.map((x, j) => (j === i ? e.target.value : x));
                      // l'ultima riga si sdoppia da sola finché si scrive
                      if (i === opzioni.length - 1 && e.target.value && nuove.length < 12) nuove.push('');
                      setOpzioni(nuove);
                    }}
                  />
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={multipla} onChange={(e) => setMultipla(e.target.checked)} />
              Si possono dare più risposte
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={segreto} onChange={(e) => setSegreto(e.target.checked)} />
              Voto segreto: si vedono i numeri, non i nomi
            </label>
          </>
        )}
        {errore && (
          <p role="alert" className="text-sm text-danger">
            {errore}
          </p>
        )}
      </div>
      <PiedeFinestra>
        <button type="button" className="btn-primary" disabled={attende} onClick={manda}>
          Manda
        </button>
      </PiedeFinestra>
    </div>
  );
}
