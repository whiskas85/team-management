'use client';

import { useEffect, useRef, useState } from 'react';
import { MAX_TESTO_CHAT, type GifTrovata, type Intesta, type MessaggioVisto } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { BottoneModale } from '../Modale';
import { Allega, MandaPosizione, ScegliEvento } from './Allega';
import { CercaGif } from './CercaGif';
import { Emoticon } from './Emoticon';
import { Finestra } from './Finestra';
import { MandaSondaggio } from './Sondaggio';
import { minuti } from './pezzi';
import { messaggioErrore } from './vivo';

/** Quello che si stava scrivendo resta, cambiando chat e tornando. */
const bozze = new Map<string, string>();
/** Quante righe si vedono intere scrivendo, prima di scorrere. */
const RIGHE = 5;
/** Quanto si tira il microfono, in pixel: in su per bloccarlo, di lato per buttare. */
const BLOCCA = 70;
const BUTTA = 110;
const COME = 'Tieni premuto il microfono mentre parli: lasciandolo, parte.';
const FORMATI_VOCE = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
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
  const [finestra, setFinestra] = useState<'posizione' | 'sondaggio' | 'evento' | null>(null);
  const [attende, setAttende] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [registra, setRegistra] = useState<number | null>(null);
  const [emoticon, setEmoticon] = useState(false);
  const [nota, setNota] = useState<string | null>(null);
  // il vocale: col dito giù, o bloccato e a mani libere
  const [bloccato, setBloccato] = useState(false);
  const [tiro, setTiro] = useState({ su: 0, lato: 0 });
  const presa = useRef<{ x: number; y: number } | null>(null);
  const saltaClic = useRef(false);
  /** Dov'è il cursore: la casella, senza fuoco, non sempre lo dice. */
  const cursore = useRef<[number, number] | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const registratore = useRef<{ r: MediaRecorder; manda: boolean; da: number } | null>(null);
  const primaDelCambio = useRef('');
  // arrivando dal simbolo su un'attività si è qui per scrivere
  useEffect(() => {
    const qui = new URL(window.location.href);
    if (inCard || !qui.searchParams.has('scrivi')) return;
    qui.searchParams.delete('scrivi');
    window.history.replaceState(window.history.state, '', qui);
    area.current?.focus();
  }, [inCard]);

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
      presa.current = null;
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

  /** Con `dito`, registra finché quel dito resta giù; senza, parte già bloccato. */
  const comincia = async (dito: { x: number; y: number } | null) => {
    setErrore(null);
    setNota(null);
    setAllega(false);
    setEmoticon(false);
    setBloccato(!dito);
    setTiro({ su: 0, lato: 0 });
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined')
      return setErrore('Questo telefono non sa registrare da qui.');
    let flusso: MediaStream;
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return setErrore('Il microfono non è permesso: si accende dalle impostazioni del telefono, per questa app.');
    }
    // il dito se n'è già andato: un tocco corto, o la domanda del permesso in mezzo
    if (dito && presa.current !== dito) {
      flusso.getTracks().forEach((t) => t.stop());
      return setNota(COME);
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
      if (secondi < 1) return setNota(COME);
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
    navigator.vibrate?.(15);
    onScrive('registra');
  };
  const blocca = () => {
    presa.current = null;
    setBloccato(true);
    setTiro({ su: 0, lato: 0 });
    navigator.vibrate?.(15);
  };
  const ferma = (manda: boolean) => {
    presa.current = null;
    setTiro({ su: 0, lato: 0 });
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

  /** Scrive dov'è il cursore, o cancella all'indietro (`null`), senza aprire la tastiera. */
  const metti = (pezzo: string | null) => {
    const casella = area.current;
    const [da, a] =
      casella && document.activeElement === casella
        ? [casella.selectionStart, casella.selectionEnd]
        : (cursore.current ?? [testo.length, testo.length]);
    let inizio = Math.min(da, testo.length);
    const fine = Math.min(a, testo.length);
    if (pezzo === null && inizio === fine && inizio > 0) {
      // una faccina può essere di più caratteri: va via intera
      const ultimi = [...new Intl.Segmenter('it').segment(testo.slice(0, inizio))];
      inizio = ultimi[ultimi.length - 1].index;
    }
    const nuovo = testo.slice(0, inizio) + (pezzo ?? '') + testo.slice(fine);
    if (nuovo.length > MAX_TESTO_CHAT) return;
    const dopo = inizio + (pezzo ?? '').length;
    cursore.current = [dopo, dopo];
    setTesto(nuovo);
    if (nuovo && !cambio) onScrive('scrive');
    requestAnimationFrame(() => {
      if (document.activeElement === area.current) area.current?.setSelectionRange(dopo, dopo);
    });
  };

  const pieno = !!testo.trim() || !!file || !!cambio;
  const tondo = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-nvg text-nvgink';
  const dentro = 'flex h-[42px] w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink';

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

      {nota && !registrando && (
        <p role="status" className="px-2 pb-2 text-sm text-muted">
          {nota}
        </p>
      )}

      <div className="flex items-end gap-2">
        {registrando ? (
          <div className="flex h-11 min-w-0 flex-1 items-center gap-2 pl-2">
            {bloccato && (
              <button type="button" onClick={() => ferma(false)} className={`${dentro} -ml-2 !text-danger`} aria-label="Butta il vocale">
                <Icona nome="elimina" size={20} />
              </button>
            )}
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-danger" />
            <span className="num text-sm">{minuti(registra)}</span>
            <span
              className="min-w-0 flex-1 truncate text-center text-sm text-muted"
              style={{ transform: `translateX(${-tiro.lato / 2}px)`, opacity: 1 - tiro.lato / BUTTA }}
            >
              {bloccato ? 'Sto registrando' : '‹ Scorri per annullare'}
            </span>
          </div>
        ) : (
          <div className="flex min-h-11 min-w-0 flex-1 items-end rounded-[1.4rem] border border-line bg-surface2 focus-within:border-nvg/60">
            <button
              type="button"
              // col mouse il cursore resta nella casella
              onPointerDown={(e) => e.pointerType === 'mouse' && e.preventDefault()}
              onClick={() => {
                setAllega(false);
                // col dito è o la tastiera o le emoticon
                if (emoticon) area.current?.focus();
                else if (!conMouse()) area.current?.blur();
                setEmoticon(!emoticon);
              }}
              className={`${dentro} ${emoticon ? '!text-nvg' : ''}`}
              aria-label="Emoticon"
              aria-expanded={emoticon}
            >
              <Icona nome="faccina" size={23} />
            </button>
            <textarea
              ref={area}
              rows={1}
              value={testo}
              maxLength={MAX_TESTO_CHAT}
              placeholder={file ? 'Aggiungi due parole' : 'Messaggio'}
              aria-label="Messaggio"
              onFocus={() => {
                if (conMouse()) return;
                setEmoticon(false);
                setAllega(false);
              }}
              onBlur={(e) => {
                cursore.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd];
              }}
              onChange={(e) => {
                cursore.current = [e.target.selectionStart, e.target.selectionEnd];
                setNota(null);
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
                if (e.key === 'Escape') {
                  if (emoticon) setEmoticon(false);
                  else onLascia();
                }
                // sul computer Invio manda; sul telefono va a capo, c'è il pulsante
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
                if (!conMouse()) return;
                e.preventDefault();
                void manda();
              }}
              className="block min-w-0 flex-1 resize-none border-0 bg-transparent px-0.5 py-[9px] text-base leading-6 text-ink outline-none placeholder:text-muted focus:outline-none focus-visible:outline-none sm:text-[15px]"
            />
            {!cambio && (
              <button
                type="button"
                onClick={() => {
                  setEmoticon(false);
                  if (!conMouse()) area.current?.blur();
                  setAllega((x) => !x);
                }}
                className={dentro}
                aria-label="Allega"
                aria-expanded={allega}
              >
                <Icona nome="allegato" size={21} />
              </button>
            )}
            {/* scatta subito; dove non c'è una fotocamera in mano, le foto si allegano */}
            {!cambio && !file && !testo && (
              <label className={`${dentro} cursor-pointer [@media(hover:hover)]:hidden`} title="Scatta una foto">
                <Icona nome="fotocamera" size={22} />
                <input
                  type="file"
                  accept={FOTO}
                  capture="environment"
                  aria-label="Scatta una foto"
                  className="sr-only"
                  onChange={(e) => {
                    scegli('FOTO', [...(e.target.files ?? [])]);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
        )}

        {pieno && !registrando ? (
          <button
            key="manda"
            type="button"
            // il dito sul pulsante non deve chiudere la tastiera
            onPointerDown={(e) => e.preventDefault()}
            onClick={manda}
            disabled={attende}
            className={`${tondo} disabled:opacity-50`}
            aria-label={cambio ? 'Salva' : 'Manda'}
          >
            <Icona nome={cambio ? 'approva' : 'rilascia'} size={19} />
          </button>
        ) : (
          <div key="voce" className="relative shrink-0">
            {registrando && !bloccato && (
              <div
                aria-hidden
                className="absolute bottom-full left-1/2 z-20 mb-5 flex w-10 -translate-x-1/2 flex-col items-center gap-1 rounded-full border border-line bg-surface py-3 text-muted shadow-2xl"
              >
                <Icona nome="lucchetto" size={18} />
                <span className="text-xs leading-none">⌃</span>
              </div>
            )}
            {/* un pulsante solo per tutto il vocale: cambiandolo, il dito giù si perderebbe */}
            <button
              type="button"
              disabled={attende}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                saltaClic.current = !registrando;
                if (registrando || e.button !== 0 || !e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                presa.current = { x: e.clientX, y: e.clientY };
                void comincia(presa.current);
              }}
              onPointerMove={(e) => {
                const p = presa.current;
                if (!p || !registrando) return;
                const su = Math.max(0, p.y - e.clientY);
                const lato = Math.max(0, p.x - e.clientX);
                if (su >= BLOCCA && su >= lato) return blocca();
                if (lato >= BUTTA) return ferma(false);
                // una direzione alla volta: quella in cui si va di più
                setTiro(su >= lato ? { su, lato: 0 } : { su: 0, lato });
              }}
              onPointerUp={() => {
                if (!presa.current) return;
                presa.current = null;
                ferma(true);
              }}
              // il telefono si è preso il dito (una chiamata, un gesto): quello detto resta
              onPointerCancel={() => {
                if (!presa.current) return;
                if (registratore.current) blocca();
                else presa.current = null;
              }}
              onClick={() => {
                if (saltaClic.current) {
                  saltaClic.current = false;
                  return;
                }
                // da tastiera non si tiene premuto: un colpo comincia, uno manda
                if (registrando) ferma(true);
                else void comincia(null);
              }}
              style={{
                touchAction: 'none',
                transform:
                  registrando && !bloccato ? `translate(${-tiro.lato}px, ${-tiro.su}px) scale(1.35)` : undefined,
              }}
              className={`${tondo} relative z-10 select-none [-webkit-touch-callout:none] disabled:opacity-50`}
              aria-label={registrando ? 'Manda il vocale' : 'Registra un vocale'}
              title={registrando ? undefined : 'Tieni premuto per registrare'}
            >
              <Icona nome={bloccato && registrando ? 'rilascia' : 'microfono'} size={bloccato && registrando ? 19 : 22} />
            </button>
          </div>
        )}
      </div>

      {emoticon && !registrando && (
        <Emoticon
          onScegli={metti}
          onCancella={() => metti(null)}
          gif={
            chat.gif &&
            !cambio &&
            !file && (
              <BottoneModale
                etichetta="GIF"
                faccia={<Icona nome="gif" size={25} />}
                titolo="GIF"
                className="flex h-10 flex-1 items-center justify-center rounded-lg text-muted hover:text-ink"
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
            )
          }
        />
      )}

      {allega && !registrando && (
        <Allega
          onFile={scegli}
          onPosizione={() => {
            setAllega(false);
            setFinestra('posizione');
          }}
          onSondaggio={() => {
            setAllega(false);
            setFinestra('sondaggio');
          }}
          onEvento={() => {
            setAllega(false);
            setFinestra('evento');
          }}
        />
      )}
      {finestra === 'posizione' && (
        <Finestra titolo="Posizione" onChiuso={() => setFinestra(null)}>
          {() => (
            <MandaPosizione
              onManda={async (lat, lng) => {
                await onManda(conRisposta({ tipo: 'POSIZIONE', lat, lng }));
                onLascia();
              }}
            />
          )}
        </Finestra>
      )}
      {finestra === 'evento' && (
        <Finestra titolo="Manda un’attività" onChiuso={() => setFinestra(null)}>
          {() => (
            <ScegliEvento
              onScegli={async (eventoId) => {
                await onManda(conRisposta({ tipo: 'EVENTO', eventoId }));
                onLascia();
              }}
            />
          )}
        </Finestra>
      )}
      {finestra === 'sondaggio' && (
        <Finestra titolo="Sondaggio" onChiuso={() => setFinestra(null)}>
          {() => (
            <MandaSondaggio
              chat={chat}
              rispostaA={rispondo?.id ?? null}
              onScelto={async (sondaggioId) => {
                await onManda(conRisposta({ tipo: 'SONDAGGIO', sondaggioId }));
                onLascia();
              }}
              onFatto={onLascia}
            />
          )}
        </Finestra>
      )}
    </div>
  );
}

const conMouse = () => window.matchMedia('(hover: hover)').matches;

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
    case 'POSIZIONE':
      return '📍 Posizione';
    case 'EVENTO':
      return `📅 ${m.evento?.titolo ?? 'Attività'}`;
    default:
      return m.testo ?? '';
  }
}
