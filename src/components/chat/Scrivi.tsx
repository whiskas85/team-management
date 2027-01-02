'use client';

import { useEffect, useRef, useState } from 'react';
import { MAX_TESTO_CHAT, type GifTrovata, type Intesta, type MessaggioVisto } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { BottoneModale } from '../Modale';
import { CercaGif } from './CercaGif';
import { Finestra } from './Finestra';
import { NuovoSondaggio } from './Sondaggio';
import { minuti } from './pezzi';
import { messaggioErrore } from './vivo';

/** Quello che si stava scrivendo resta, cambiando chat e tornando. */
const bozze = new Map<string, string>();
/** Quante righe si vedono intere scrivendo, prima di scorrere. */
const RIGHE = 5;
const FORMATI_VOCE = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
const DOCUMENTI = '.pdf,.md,.txt,.docx,.xlsx,.pptx';
const FOTO = 'image/jpeg,image/png,image/webp,image/gif';

/** In fondo alla chat: scrivere, allegare, registrare. */
export function Scrivi({
  chat,
  rispondo,
  cambio,
  onLascia,
  onManda,
  onCambia,
  onScrive,
  inCard = false,
}: {
  chat: Intesta;
  rispondo: MessaggioVisto | null;
  cambio: MessaggioVisto | null;
  /** Via la risposta, o la modifica. */
  onLascia: () => void;
  onManda: (corpo: Record<string, unknown> | FormData) => Promise<void>;
  onCambia: (testo: string) => Promise<void>;
  onScrive: (cosa: 'scrive' | 'registra') => void;
  /** In fondo a una card, non allo schermo. */
  inCard?: boolean;
}) {
  const [testo, setTesto] = useState(() => bozze.get(chat.id) ?? '');
  const [file, setFile] = useState<{ tipo: 'FOTO' | 'DOCUMENTO'; files: File[]; urls: string[] } | null>(null);
  const [allega, setAllega] = useState(false);
  const [sondaggio, setSondaggio] = useState(false);
  const [attende, setAttende] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [registra, setRegistra] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const registratore = useRef<{ r: MediaRecorder; manda: boolean; da: number } | null>(null);
  const primaDelCambio = useRef('');

  // l'altezza segue quello che si scrive, fino a cinque righe; la barra di
  // scorrimento c'è solo dalla sesta
  useEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = 'auto';
    const st = getComputedStyle(a);
    const margini = parseFloat(st.paddingTop) + parseFloat(st.paddingBottom);
    const massimo = Math.ceil(parseFloat(st.lineHeight) * RIGHE + margini);
    // scrollHeight non conta i bordi, l'altezza sì: senza, avanzerebbero due pixel da scorrere
    const bordi = a.offsetHeight - a.clientHeight;
    a.style.height = `${Math.min(a.scrollHeight, massimo) + bordi}px`;
    a.style.overflowY = a.scrollHeight > massimo ? 'auto' : 'hidden';
  }, [testo]);

  useEffect(() => {
    if (!cambio) bozze.set(chat.id, testo);
  }, [testo, chat.id, cambio]);

  const cambiando = cambio?.id;
  useEffect(() => {
    if (!cambio) return;
    setTesto((prima) => {
      primaDelCambio.current = prima;
      return cambio.testo ?? '';
    });
    area.current?.focus();
    return () => setTesto(primaDelCambio.current);
    // solo quando comincia o finisce una modifica
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cambiando]);
  useEffect(() => {
    if (rispondo) area.current?.focus();
  }, [rispondo]);

  // uscendo, il microfono si spegne e le anteprime si buttano
  useEffect(
    () => () => {
      const x = registratore.current;
      if (!x) return;
      x.manda = false;
      if (x.r.state !== 'inactive') x.r.stop();
    },
    [],
  );
  useEffect(() => () => file?.urls.forEach((u) => URL.revokeObjectURL(u)), [file]);

  const prova = async (f: () => Promise<void>) => {
    if (attende) return;
    setAttende(true);
    setErrore(null);
    try {
      await f();
    } catch (e) {
      setErrore(messaggioErrore(e));
    } finally {
      setAttende(false);
    }
  };

  const conRisposta = (corpo: Record<string, unknown>) => ({ ...corpo, rispostaA: rispondo?.id });

  const manda = () =>
    prova(async () => {
      const t = testo.trim();
      if (cambio) {
        await onCambia(t);
        onLascia();
        return;
      }
      if (file) {
        // una alla volta, nell'ordine scelto; le parole vanno con la prima
        for (const [i, f] of file.files.entries()) {
          const fd = new FormData();
          fd.set('tipo', file.tipo);
          fd.set('file', f);
          if (!i && t) fd.set('testo', t);
          if (!i && rispondo) fd.set('rispostaA', rispondo.id);
          await onManda(fd);
          // se una non parte, le altre già mandate non si rimandano
          setFile((x) => x && { ...x, files: x.files.filter((y) => y !== f) });
          if (!i) setTesto('');
        }
        setFile(null);
      } else {
        if (!t) return;
        await onManda(conRisposta({ tipo: 'TESTO', testo: t }));
        setTesto('');
      }
      onLascia();
      area.current?.focus();
    });

  const scegli = (tipo: 'FOTO' | 'DOCUMENTO', scelti: File[]) => {
    setAllega(false);
    setErrore(null);
    if (scelti.length === 0) return;
    const files = scelti.slice(0, 10);
    setFile({ tipo, files, urls: tipo === 'FOTO' ? files.map((f) => URL.createObjectURL(f)) : [] });
    area.current?.focus();
  };

  const comincia = async () => {
    setErrore(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
      return setErrore('Questo telefono non sa registrare da qui.');
    let flusso: MediaStream;
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setErrore('Il microfono non è permesso: si accende dalle impostazioni del telefono, per questa app.');
    }
    const mimeType = FORMATI_VOCE.find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(flusso, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 32_000 });
    const pezzi: Blob[] = [];
    const io = { r, manda: false, da: Date.now() };
    registratore.current = io;
    r.ondataavailable = (e) => e.data.size && pezzi.push(e.data);
    r.onstop = () => {
      flusso.getTracks().forEach((t) => t.stop());
      registratore.current = null;
      setRegistra(null);
      const secondi = (Date.now() - io.da) / 1000;
      if (!io.manda) return;
      if (secondi < 1) return setErrore('Troppo corto: tieni aperto il microfono mentre parli.');
      const tipo = (r.mimeType || mimeType || 'audio/webm').split(';')[0];
      const est = tipo === 'audio/mp4' ? 'm4a' : tipo === 'audio/ogg' ? 'ogg' : 'webm';
      const fd = new FormData();
      fd.set('tipo', 'VOCALE');
      fd.set('file', new File(pezzi, `vocale.${est}`, { type: tipo }));
      fd.set('durata', String(Math.max(1, Math.round(secondi))));
      if (rispondo) fd.set('rispostaA', rispondo.id);
      void prova(async () => {
        await onManda(fd);
        onLascia();
      });
    };
    r.start(1000);
    setRegistra(0);
    onScrive('registra');
  };
  const ferma = (manda: boolean) => {
    const x = registratore.current;
    if (!x) return;
    x.manda = manda;
    x.r.stop();
  };
  const registrando = registra !== null;
  useEffect(() => {
    if (!registrando) return;
    const t = setInterval(() => {
      const x = registratore.current;
      if (!x) return;
      const s = Math.floor((Date.now() - x.da) / 1000);
      setRegistra(s);
      if (s % 3 === 0) onScrive('registra');
      // un quarto d'ora è già un'altra cosa: si chiude e si manda
      if (s >= 900) {
        x.manda = true;
        x.r.stop();
      }
    }, 1000);
    return () => clearInterval(t);
    // onScrive cambia a ogni disegno e non conta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registrando]);

  const pieno = !!testo.trim() || !!file || !!cambio;
  const tondo = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full';
  const voce = 'flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface2';

  return (
    <div
      className={`relative border-t border-line bg-surface px-2 pt-2 ${
        inCard ? 'rounded-b-lg pb-2' : 'pb-[max(0.5rem,env(safe-area-inset-bottom))]'
      }`}
    >
      {errore && (
        <p role="alert" className="flex items-start gap-2 px-2 pb-2 text-sm text-danger">
          <span className="min-w-0 flex-1">{errore}</span>
          <button type="button" onClick={() => setErrore(null)} aria-label="Chiudi l’avviso">
            <Icona nome="chiudi" size={14} />
          </button>
        </p>
      )}

      {(rispondo || cambio) && (
        <div className="mx-1 mb-2 flex items-center gap-2 border-l-[3px] border-nvg pl-2 text-[13px]">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-nvg">
              {cambio ? 'Stai cambiando il messaggio' : rispondo?.mio ? 'Tu' : rispondo?.autore?.nome}
            </p>
            <p className="truncate text-muted">{breve((cambio ?? rispondo)!)}</p>
          </div>
          <button type="button" onClick={onLascia} className="p-2 text-muted hover:text-ink" aria-label="Lascia stare">
            <Icona nome="chiudi" size={16} />
          </button>
        </div>
      )}

      {file && (
        <div className="mx-1 mb-2 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            {file.tipo === 'FOTO' ? (
              file.urls.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover" />
              ))
            ) : (
              <p className="flex min-w-0 items-center gap-2 text-sm">
                <Icona nome="allegato" size={16} />
                <span className="truncate">{file.files.map((f) => f.name).join(', ')}</span>
              </p>
            )}
          </div>
          <button type="button" onClick={() => setFile(null)} className="p-2 text-muted hover:text-ink" aria-label="Togli">
            <Icona nome="chiudi" size={16} />
          </button>
        </div>
      )}
      {file?.tipo === 'DOCUMENTO' && chat.eventoId && (
        <p className="mx-1 mb-2 text-xs text-muted">
          Va anche fra gli allegati dell’attività. Le squadre ospiti non lo vedono.
        </p>
      )}

      {registrando ? (
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => ferma(false)} className={`${tondo} text-danger`} aria-label="Butta il vocale">
            <Icona nome="elimina" size={20} />
          </button>
          <p className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-danger" />
            <span className="num">{minuti(registra)}</span>
            <span className="truncate text-muted">Sto registrando</span>
          </p>
          <button type="button" onClick={() => ferma(true)} className={`${tondo} bg-nvg text-nvgink`} aria-label="Manda il vocale">
            <Icona nome="rilascia" size={18} />
          </button>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          {!cambio && (
            <button
              type="button"
              onClick={() => setAllega((x) => !x)}
              className={`${tondo} text-muted hover:text-ink`}
              aria-label="Allega"
              aria-expanded={allega}
            >
              <Icona nome="allegato" size={21} />
            </button>
          )}
          <textarea
            ref={area}
            rows={1}
            value={testo}
            maxLength={MAX_TESTO_CHAT}
            placeholder={file ? 'Aggiungi due parole' : 'Messaggio'}
            aria-label="Messaggio"
            onChange={(e) => {
              setTesto(e.target.value);
              if (e.target.value && !cambio) onScrive('scrive');
            }}
            onPaste={(e) => {
              const foto = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
              if (foto.length === 0 || cambio) return;
              e.preventDefault();
              scegli('FOTO', foto);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onLascia();
              // sul computer Invio manda; sul telefono va a capo, c'è il pulsante
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              if (!window.matchMedia('(hover: hover)').matches) return;
              e.preventDefault();
              void manda();
            }}
            className="input min-h-10 min-w-0 flex-1 resize-none rounded-2xl text-base leading-6 sm:text-[15px]"
          />
          {!cambio && !file && !testo && chat.gif && (
            <BottoneModale
              etichetta="GIF"
              faccia={<Icona nome="gif" size={25} />}
              titolo="GIF"
              className={`${tondo} text-muted hover:text-ink`}
            >
              {(chiudi) => (
                <CercaGif
                  onScegli={(g: GifTrovata) => {
                    chiudi();
                    void prova(async () => {
                      await onManda(
                        conRisposta({ tipo: 'GIF', url: g.url, larghezza: g.larghezza, altezza: g.altezza }),
                      );
                      onLascia();
                    });
                  }}
                />
              )}
            </BottoneModale>
          )}
          {pieno ? (
            <button
              type="button"
              // il dito sul pulsante non deve chiudere la tastiera
              onPointerDown={(e) => e.preventDefault()}
              onClick={manda}
              disabled={attende}
              className={`${tondo} bg-nvg text-nvgink disabled:opacity-50`}
              aria-label={cambio ? 'Salva' : 'Manda'}
            >
              <Icona nome={cambio ? 'approva' : 'rilascia'} size={18} />
            </button>
          ) : (
            <button
              type="button"
              onClick={comincia}
              disabled={attende}
              className={`${tondo} text-muted hover:text-ink disabled:opacity-50`}
              aria-label="Registra un vocale"
            >
              <Icona nome="microfono" size={21} />
            </button>
          )}
        </div>
      )}

      {allega && (
        <button
          type="button"
          aria-label="Chiudi"
          className="fixed inset-0 z-10 cursor-default"
          onClick={() => setAllega(false)}
        />
      )}
      <div
        className={`absolute bottom-full left-2 z-20 mb-1 w-56 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-2xl ${
          allega ? '' : 'hidden'
        }`}
      >
        <label className={`${voce} cursor-pointer`}>
          <Icona nome="fotocamera" size={18} /> Foto
          <input
            type="file"
            accept={FOTO}
            multiple
            className="sr-only"
            onChange={(e) => {
              scegli('FOTO', [...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </label>
        <label className={`${voce} cursor-pointer`}>
          <Icona nome="certificato" size={18} /> Documento
          <input
            type="file"
            accept={DOCUMENTI}
            multiple
            className="sr-only"
            onChange={(e) => {
              scegli('DOCUMENTO', [...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </label>
        <button
          type="button"
          className={voce}
          onClick={() => {
            setAllega(false);
            setSondaggio(true);
          }}
        >
          <Icona nome="sondaggio" size={18} /> Sondaggio
        </button>
      </div>
      {sondaggio && (
        <Finestra titolo="Sondaggio" onChiuso={() => setSondaggio(false)}>
          {() => (
            <NuovoSondaggio
              diSquadra={chat.sondaggiSquadra}
              onManda={async (c) => {
                await onManda(conRisposta(c));
                onLascia();
              }}
            />
          )}
        </Finestra>
      )}
    </div>
  );
}

export function breve(m: MessaggioVisto) {
  if (m.eliminato) return 'Messaggio eliminato';
  switch (m.tipo) {
    case 'FOTO':
      return m.testo ? `📷 ${m.testo}` : '📷 Foto';
    case 'GIF':
      return 'GIF';
    case 'VOCALE':
      return '🎤 Messaggio vocale';
    case 'DOCUMENTO':
      return `📎 ${m.file?.nome ?? 'Documento'}`;
    case 'SONDAGGIO':
      return `📊 ${m.sondaggio?.domanda ?? 'Sondaggio'}`;
    default:
      return m.testo ?? '';
  }
}
