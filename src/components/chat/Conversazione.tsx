'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { esciDalGruppo } from '@/actions/chat';
import { ASPETTO_PARTENZA, coloriChat, type TemaApp } from '@/lib/aspetto-chat';
import { EMOJI_CHAT, MAX_SCELTI, type Intesta, type MessaggioVisto, type PaginaMessaggi, type PersonaChat } from '@/lib/chat-tipi';
import { Icona } from '../Icona';
import { mostraToast } from '../Toast';
import { ScegliAspetto, Sfondo, Vetro } from './Aspetto';
import { Bolla, siInoltra } from './Bolla';
import { Finestra } from './Finestra';
import { condividi, siCondivide } from './fuori';
import { Inoltra } from './Inoltra';
import { SchedaPersona } from './SchedaPersona';
import { InfoChat } from './InfoChat';
import { MenuChat } from './MenuChat';
import { Scrivi, breve } from './Scrivi';
import { Faccia, FacciaChat, giorno, ora, quando } from './pezzi';
import { chiedi, messaggioErrore, useVivo } from './vivo';

/** Come risponde il server a chi non è (più) in una chat: lib/chat-rotte. */
const FUORI = 'Questa chat non c’è, o non ne fai più parte.';

/** Quanti messaggi si vedono nella chat veloce. */
const VELOCI = 5;

const male = (e: unknown) => mostraToast(messaggioErrore(e), 'errore');

/**
 * Una chat aperta: in cima chi c'è, in mezzo i messaggi, in fondo si scrive. I
 * messaggi occupano tutto il riquadro e passano sotto alle due barre, di vetro.
 *
 * `veloce` è la card nella scheda di un'attività: solo gli ultimi messaggi,
 * tutti in vista, e la pagina intera scorre come sempre.
 */
export function Conversazione({
  id,
  veloce = false,
  app,
  onIndietro,
  onCambiata,
}: {
  id: string;
  veloce?: boolean;
  /** Il tema del gestionale, su cui si appoggia quello della chat. Alla card non serve. */
  app?: TemaApp;
  onIndietro: () => void;
  /** È cambiato qualcosa che l'elenco fa vedere. */
  onCambiata: () => void;
}) {
  const [chat, setChat] = useState<Intesta | null>(null);
  const [messaggi, setMessaggi] = useState<MessaggioVisto[]>([]);
  const [altri, setAltri] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [rispondo, setRispondo] = useState<MessaggioVisto | null>(null);
  const [cambio, setCambio] = useState<MessaggioVisto | null>(null);
  const [aperto, setAperto] = useState<MessaggioVisto | null>(null);
  const [foto, setFoto] = useState<MessaggioVisto | null>(null);
  const [acceso, setAcceso] = useState<string | null>(null);
  const [persona, setPersona] = useState<PersonaChat | null>(null);
  const [inoltro, setInoltro] = useState<MessaggioVisto[] | null>(null);
  /** Quelli scelti tenendo premuto; nullo, non si sta scegliendo. */
  const [scelti, setScelti] = useState<string[] | null>(null);
  const [aspetto, setAspetto] = useState(false);
  const [info, setInfo] = useState(false);
  const [inFondo, setInFondo] = useState(true);
  const [nuovi, setNuovi] = useState(0);
  const [scrivono, setScrivono] = useState<Record<string, { nome: string; cosa: string; fino: number }>>({});
  /** Fin dove avevo letto aprendola: lì sta la riga «Nuovi messaggi». */
  const [soglia, setSoglia] = useState<string | null>(null);
  const scorre = useRef<HTMLDivElement>(null);
  const caricando = useRef(false);
  const fondo = useRef(true);
  const primo = useRef(true);
  const router = useRouter();
  /** La card può stare più in basso di dove si sta leggendo: allora non conta come letta. */
  const [inVista, setInVista] = useState(!veloce);
  const fine = useRef<HTMLDivElement>(null);

  const apri = useCallback(
    async (fino?: string) => {
      try {
        const d = await chiedi<PaginaMessaggi>(`/api/chat/${id}${fino ? `?fino=${fino}` : ''}`);
        setChat(d.chat);
        setMessaggi(d.messaggi);
        setAltri(d.altri);
        setErrore(null);
        if (primo.current) {
          primo.current = false;
          setSoglia(d.chat.letto);
        }
      } catch (e) {
        setErrore(messaggioErrore(e));
      }
    },
    [id],
  );
  useEffect(() => {
    void apri();
  }, [apri]);

  /** Un messaggio nato o cambiato: si chiede solo lui. */
  const prendi = useCallback(
    async (mid: string) => {
      const d = await chiedi<{ messaggi: MessaggioVisto[] }>(`/api/chat/${id}?solo=${mid}`).catch(() => null);
      const m = d?.messaggi[0];
      if (m) metti(m);
    },
    [id],
  );
  const metti = (m: MessaggioVisto) =>
    setMessaggi((prima) => {
      const i = prima.findIndex((x) => x.id === m.id);
      if (i >= 0) return prima.map((x, j) => (j === i ? m : x));
      const ultimo = prima[prima.length - 1];
      // uno vecchio che non è caricato non si mette in fondo
      if (ultimo && m.creatoIl < ultimo.creatoIl && m.creatoIl < prima[0].creatoIl) return prima;
      return [...prima, m].sort((a, b) => a.creatoIl.localeCompare(b.creatoIl));
    });

  useVivo((e) => {
    if (e.tipo === 'riparti') return void apri();
    if (e.tipo === 'presenza') return void intesta();
    if (e.chatId !== id) return;
    if (e.tipo === 'messaggio') {
      void prendi(e.id);
      if (e.nuovo && !fondo.current) setNuovi((n) => n + 1);
    } else if (e.tipo === 'chat') void intesta();
    else if (e.tipo === 'letto')
      setChat(
        (c) =>
          c && {
            ...c,
            letto: c.membri.some((m) => m.io && m.id === e.userId) ? e.fino : c.letto,
            membri: c.membri.map((m) => (m.id === e.userId ? { ...m, lettoIl: e.fino } : m)),
          },
      );
    else
      setScrivono((s) => ({ ...s, [e.userId]: { nome: e.nome, cosa: e.cosa, fino: Date.now() + 5000 } }));
  });

  // chi entra e chi esce cambia solo la testata: i messaggi restano dove sono
  const attesa = useRef<ReturnType<typeof setTimeout>>(undefined);
  const intesta = () => {
    clearTimeout(attesa.current);
    attesa.current = setTimeout(() => {
      chiedi<PaginaMessaggi>(`/api/chat/${id}`)
        .then((d) => setChat(d.chat))
        .catch((e) => {
          setErrore(messaggioErrore(e));
          // non ci sono più dentro: quello che c'era a schermo se ne va
          if (e instanceof Error && e.message === FUORI) {
            setChat(null);
            onCambiata();
          }
        });
    }, 400);
  };
  useEffect(() => () => clearTimeout(attesa.current), []);

  // «sta scrivendo» scade da solo; un messaggio arrivato lo toglie subito
  const ultimo = messaggi[messaggi.length - 1];
  useEffect(() => {
    if (ultimo?.autore)
      setScrivono((s) => {
        const { [ultimo.autore!.id]: _, ...resto } = s;
        return resto;
      });
  }, [ultimo?.id, ultimo?.autore]);
  useEffect(() => {
    if (Object.keys(scrivono).length === 0) return;
    const t = setTimeout(
      () => setScrivono((s) => Object.fromEntries(Object.entries(s).filter(([, x]) => x.fino > Date.now()))),
      1500,
    );
    return () => clearTimeout(t);
  }, [scrivono]);

  // ---------------------------------------------------------- ce l'ho davanti
  const pronta = !!chat;
  useEffect(() => {
    if (!veloce || !fine.current) return;
    const o = new IntersectionObserver(([x]) => setInVista(x.isIntersecting));
    o.observe(fine.current);
    return () => o.disconnect();
  }, [veloce, pronta]);
  const dico = useCallback(
    (corpo: Record<string, unknown>) =>
      void fetch(`/api/chat/${id}/stato`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        keepalive: true,
      }).catch(() => null),
    [id],
  );
  useEffect(() => {
    if (!inVista) return;
    const segna = () => dico({ davanti: document.visibilityState === 'visible' });
    segna();
    // passando dalla card alla chat intera, il «non più» della prima può arrivare dopo
    const subito = setTimeout(segna, 1500);
    const t = setInterval(() => document.visibilityState === 'visible' && segna(), 25_000);
    document.addEventListener('visibilitychange', segna);
    return () => {
      clearTimeout(subito);
      clearInterval(t);
      document.removeEventListener('visibilitychange', segna);
      dico({ davanti: false });
    };
  }, [dico, inVista]);

  // letto: quello che si vede in fondo, a schermo acceso
  const mioLetto = chat?.letto ?? null;
  const visti = veloce ? messaggi.slice(-VELOCI) : messaggi;
  // nella card, quelli da leggere che stanno più su di quanto si vede
  const nascosti = messaggi
    .slice(0, messaggi.length - visti.length)
    .filter((m) => !m.mio && m.tipo !== 'SISTEMA' && (!mioLetto || m.creatoIl > mioLetto)).length;
  useEffect(() => {
    const segna = () => {
      if (!ultimo || !inFondo || !inVista || nascosti > 0) return;
      if (document.visibilityState !== 'visible') return;
      if (mioLetto && mioLetto >= ultimo.creatoIl) return;
      dico({ letto: ultimo.creatoIl });
      setChat(
        (c) =>
          c && {
            ...c,
            letto: ultimo.creatoIl,
            membri: c.membri.map((m) => (m.io ? { ...m, lettoIl: ultimo.creatoIl } : m)),
          },
      );
    };
    segna();
    document.addEventListener('visibilitychange', segna);
    return () => document.removeEventListener('visibilitychange', segna);
  }, [ultimo, inFondo, inVista, nascosti, mioLetto, dico]);

  // ------------------------------------------------------------- scorrimento
  // L'area è rovesciata (column-reverse): il fondo è lo zero, e aggiungendo i
  // messaggi vecchi in cima non si muove niente. Aggiungendone uno in fondo
  // mentre si rilegge più su, invece, si compensa qui.
  const altezza = useRef(0);
  useLayoutEffect(() => {
    const s = scorre.current;
    if (!s) return;
    const cresciuta = s.scrollHeight - altezza.current;
    if (altezza.current && !fondo.current && cresciuta > 0) s.scrollTop -= cresciuta;
    altezza.current = s.scrollHeight;
  }, [ultimo?.id]);
  useLayoutEffect(() => {
    if (scorre.current) altezza.current = scorre.current.scrollHeight;
  });

  const vecchi = useCallback(async () => {
    const p = messaggi[0];
    if (!p || !altri || caricando.current) return;
    caricando.current = true;
    try {
      const d = await chiedi<PaginaMessaggi>(`/api/chat/${id}?prima=${p.id}`);
      setMessaggi((m) => [...d.messaggi, ...m]);
      setAltri(d.altri);
    } catch (e) {
      male(e);
    } finally {
      caricando.current = false;
    }
  }, [altri, id, messaggi]);

  const silenzia = async () => {
    if (!chat) return;
    const nuova = !chat.silenziata;
    const metti = (silenziata: boolean) => setChat((c) => c && { ...c, silenziata });
    metti(nuova);
    try {
      await chiedi(`/api/chat/${chat.id}/stato`, { silenziata: nuova });
      onCambiata();
    } catch (e) {
      metti(!nuova);
      male(e);
    }
  };

  const giu = () => {
    scorre.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setNuovi(0);
  };

  const salta = useCallback(
    async (mid: string) => {
      if (!document.getElementById(`m-${mid}`)) {
        if (veloce) return router.push(`/chat/${id}`);
        await apri(mid);
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          document.getElementById(`m-${mid}`)?.scrollIntoView({ block: 'center' });
          setAcceso(mid);
          setTimeout(() => setAcceso(null), 1200);
        }),
      );
    },
    [apri, id, router, veloce],
  );

  // --------------------------------------------------------------------- fare
  const fai = useCallback(
    async (m: MessaggioVisto, corpo: Record<string, unknown>) => {
      const d = await chiedi<{ ok: unknown }>(`/api/chat/messaggi/${m.id}`, corpo);
      await prendi(m.id);
      return d;
    },
    [prendi],
  );
  const reagisci = useCallback(
    (m: MessaggioVisto, emoji: string) => void fai(m, { azione: 'reagisci', emoji }).catch(male),
    [fai],
  );
  const vota = useCallback(
    (m: MessaggioVisto, scelte: string[]) => fai(m, { azione: 'vota', scelte }),
    [fai],
  );
  const disponibilita = useCallback(
    (m: MessaggioVisto, stato: string) =>
      void fai(m, { azione: 'disponibilita', stato })
        .then((d) => typeof d.ok === 'string' && mostraToast(d.ok, 'ok'))
        .catch(male),
    [fai],
  );
  const rispondi = useCallback((m: MessaggioVisto) => {
    setCambio(null);
    setRispondo(m);
  }, []);
  const lascia = useCallback(() => {
    setRispondo(null);
    setCambio(null);
  }, []);

  const ultimoScrive = useRef(0);
  const scrive = (cosa: 'scrive' | 'registra') => {
    if (Date.now() - ultimoScrive.current < 2500) return;
    ultimoScrive.current = Date.now();
    dico({ scrive: cosa });
  };

  const inoltraUno = useCallback((m: MessaggioVisto) => setInoltro([m]), []);
  const scegli = useCallback((m: MessaggioVisto) => {
    setScelti((s) => {
      if (s?.includes(m.id)) return s.length === 1 ? null : s.filter((x) => x !== m.id);
      if (s && s.length >= MAX_SCELTI) {
        mostraToast(`Al massimo ${MAX_SCELTI} messaggi per volta.`, 'errore');
        return s;
      }
      return [...(s ?? []), m.id];
    });
  }, []);
  useEffect(() => {
    if (!scelti || inoltro) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setScelti(null);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [scelti, inoltro]);
  // uno eliminato mentre si sceglie non si inoltra più
  const daInoltrare = scelti ? messaggi.filter((m) => scelti.includes(m.id) && siInoltra(m)) : [];

  // quanto sono alte le due barre: i messaggi ci passano sotto, ma il primo e
  // l'ultimo devono poter stare in vista per intero
  const radice = useRef<HTMLDivElement>(null);
  const cima = useRef<HTMLDivElement>(null);
  const piede = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (veloce) return;
    const misura = () => {
      radice.current?.style.setProperty('--cima', `${cima.current?.offsetHeight ?? 0}px`);
      radice.current?.style.setProperty('--piede', `${piede.current?.offsetHeight ?? 0}px`);
    };
    misura();
    const o = new ResizeObserver(misura);
    for (const x of [cima.current, piede.current]) if (x) o.observe(x);
    return () => o.disconnect();
  }, [veloce, pronta]);

  const gente = chat && chat.tipo !== 'PRIVATA';
  /** L'ora fin dove qualcun altro ha letto: due spunte fin lì. */
  const lettoDaAltri = useMemo(
    () =>
      (chat?.membri ?? []).reduce((max, m) => (!m.io && m.lettoIl && m.lettoIl > max ? m.lettoIl : max), ''),
    [chat],
  );

  const sotto = () => {
    const chi = Object.values(scrivono);
    if (chi.length > 0) {
      const cosa = chi[0].cosa === 'registra' ? 'registra un vocale' : 'scrive';
      if (!gente) return <span className="text-nvg">sta {cosa === 'scrive' ? 'scrivendo' : 'registrando'}…</span>;
      return (
        <span className="text-nvg">
          {chi.length > 1 ? `${chi.length} persone scrivono…` : `${chi[0].nome} ${cosa}…`}
        </span>
      );
    }
    if (!chat) return ' ';
    if (!gente) return chat.membri.some((m) => !m.io && m.collegato) ? <span className="text-nvg">online</span> : ' ';
    const online = chat.membri.filter((m) => m.collegato).length;
    return (
      <>
        {online > 0 && <span className="text-nvg">{online} online · </span>}
        {chat.membri.length === 1 ? '1 persona' : `${chat.membri.length} persone`}
        {chat.sotto && !veloce && ` · ${chat.sotto}`}
      </>
    );
  };

  if (veloce) {
    // uscendo dalla chat la card se ne va; archiviata e mai usata non serve
    if (errore === FUORI || (chat?.chiusa && messaggi.length === 0)) return null;
    if (!chat)
      return (
        <div className="card">
          <p className="titolo-sezione">Chat</p>
          <p className="py-10 text-center text-sm text-muted">{errore ?? 'Un momento…'}</p>
        </div>
      );
  }
  if (errore && !chat)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-muted">{errore}</p>
        <button type="button" className="btn-ghost" onClick={onIndietro}>
          Torna alle chat
        </button>
      </div>
    );

  const mio = chat?.aspetto.questa ?? chat?.aspetto.tutte ?? ASPETTO_PARTENZA;
  const colori = app && !veloce ? coloriChat(app, mio) : null;

  const testata = scelti ? (
    <div className="relative flex items-center gap-1 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] md:h-16 md:px-3 md:py-0">
      <button
        type="button"
        onClick={() => setScelti(null)}
        className="rounded-md p-3 text-muted hover:text-ink"
        aria-label="Annulla la scelta"
      >
        <Icona nome="chiudi" size={18} />
      </button>
      <p role="status" className="min-w-0 flex-1 truncate py-2.5 font-semibold">
        {daInoltrare.length === 1 ? '1 messaggio' : `${daInoltrare.length} messaggi`}
      </p>
      {/* col dito, a una foto il menu si arriva solo da qui: toccandola si apre */}
      {daInoltrare.length === 1 && (
        <button
          type="button"
          onClick={() => {
            setAperto(daInoltrare[0]);
            setScelti(null);
          }}
          className="rounded-md p-3 text-muted hover:text-ink"
          aria-label="Cosa farne"
          title="Cosa farne"
        >
          <Icona nome="puntini" size={20} />
        </button>
      )}
    </div>
  ) : (
    <div className="relative flex items-center gap-1 px-2 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] md:h-16 md:shrink-0 md:px-3 md:py-0">
      <button
        type="button"
        onClick={onIndietro}
        className="rounded-md p-2 text-muted hover:text-ink md:hidden"
        aria-label="Torna alle chat"
      >
        <span className="block rotate-180">
          <Icona nome="freccia" size={20} />
        </span>
      </button>
      {chat ? (
        <>
          <button
            type="button"
            onClick={() => setInfo(true)}
            aria-label={`Informazioni su ${chat.nome}`}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 py-0.5 text-left"
          >
            <FacciaChat tipo={chat.tipo} persona={chat.persona} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-semibold">{chat.nome}</span>
                {chat.silenziata && (
                  <span className="text-muted">
                    <Icona nome="silenzio" size={14} />
                  </span>
                )}
              </span>
              <span className="block truncate text-xs text-muted">{sotto()}</span>
            </span>
          </button>
          <MenuChat
            chat={chat}
            onInfo={() => setInfo(true)}
            onSilenzia={silenzia}
            onAspetto={() => setAspetto(true)}
            onEsci={async () => {
              const e = await esciDalGruppo(chat.id).catch(() => ({ errore: 'Niente rete: riprova fra poco.' }));
              if (e.errore) return mostraToast(e.errore, 'errore');
              onCambiata();
              onIndietro();
            }}
          />
        </>
      ) : (
        <div className="h-12" />
      )}
    </div>
  );

  const fissato = chat?.fissato && (
    <div
      className={`relative flex items-center gap-2 py-1.5 text-[13px] ${
        veloce ? 'border-y border-line bg-surface px-4' : 'px-3'
      }`}
    >
      <span className="text-nvg">
        <Icona nome="puntina" size={16} />
      </span>
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={() => void salta(chat.fissato!.id)}
      >
        <span className="block truncate font-semibold text-nvg">In cima</span>
        <span className="block truncate text-muted">{chat.fissato.testo}</span>
      </button>
    </div>
  );

  const fondoChat =
    chat &&
    (chat.chiusa ? (
      <p
        className={`relative px-4 pt-3 text-center text-sm text-muted ${
          veloce ? 'rounded-b-lg border-t border-line bg-surface pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'
        }`}
      >
        {chat.chiusa}
      </p>
    ) : (
      <Scrivi
        inCard={veloce}
        chat={chat}
        rispondo={rispondo}
        cambio={cambio}
        onLascia={lascia}
        onScrive={scrive}
        onManda={async (corpo) => {
          const d = await chiedi<{ messaggio: MessaggioVisto }>(`/api/chat/${id}`, corpo);
          setSoglia(null);
          metti(d.messaggio);
          onCambiata();
          scorre.current?.scrollTo({ top: 0 });
        }}
        onCambia={async (testo) => {
          if (cambio) await fai(cambio, { azione: 'modifica', testo });
        }}
      />
    ));

  return (
    <div
      ref={radice}
      className={veloce ? 'card !p-0' : 'relative h-full min-h-0 overflow-hidden bg-bg text-ink'}
      style={colori?.variabili}
    >
      {app && !veloce && chat && <Sfondo app={app} aspetto={mio} />}
      {/* ---------------------------------------------------------- testata */}
      {veloce && (
        <div className="flex items-start justify-between gap-3 px-4 pb-2 pt-4">
          <div className="min-w-0">
            <p className="titolo-sezione">Chat</p>
            <p className="truncate text-sm text-muted">{sotto()}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* di passaggio le notifiche non arrivano: si accendono da qui */}
            {chat && !chat.partecipo && !chat.chiusa && (
              <button
                type="button"
                onClick={() => void silenzia()}
                aria-pressed={!chat.silenziata}
                aria-label="Notifiche di questa chat"
                title={chat.silenziata ? 'Attiva le notifiche' : 'Spegni le notifiche'}
                className={`btn-ghost btn-sm h-9 w-9 !p-0 ${chat.silenziata ? 'text-muted' : 'text-nvg'}`}
              >
                <Icona nome={chat.silenziata ? 'silenzio' : 'avvisi'} size={18} />
              </button>
            )}
            <Link href={`/chat/${id}`} className="btn-ghost btn-sm">
              Apri la chat
            </Link>
          </div>
        </div>
      )}
      {veloce && fissato}

      {/* --------------------------------------------------------- messaggi */}
      <div className={veloce ? '' : 'absolute inset-0'}>
        <div
          ref={scorre}
          className={
            veloce
              ? 'overflow-x-clip px-3 pb-3 pt-1 md:px-4'
              : 'flex h-full flex-col-reverse overflow-y-auto overflow-x-hidden overscroll-contain px-2 pb-[calc(var(--piede,0px)+0.75rem)] pt-[calc(var(--cima,0px)+0.75rem)] scroll-pb-[calc(var(--piede,0px)+0.75rem)] scroll-pt-[calc(var(--cima,0px)+0.75rem)] [overflow-anchor:none] md:px-4'
          }
          onScroll={(e) => {
            const s = e.currentTarget;
            fondo.current = s.scrollTop > -60;
            setInFondo(fondo.current);
            if (fondo.current) setNuovi(0);
            if (s.scrollHeight + s.scrollTop - s.clientHeight < 400) void vecchi();
          }}
        >
          <div className="space-y-1">
            {altri && !veloce && (
              <p className="py-2 text-center text-xs" style={{ color: colori?.scritta }}>
                Carico i messaggi prima…
              </p>
            )}
            {messaggi.length > visti.length && (
              <p className="py-1 text-center text-xs">
                <Link href={`/chat/${id}`} className="text-nvg hover:underline">
                  {nascosti === 0
                    ? 'I messaggi prima'
                    : nascosti === 1
                      ? 'Un altro messaggio da leggere'
                      : `Altri ${nascosti} messaggi da leggere`}
                </Link>
              </p>
            )}
            {chat && messaggi.length === 0 && (
              <p className="py-10 text-center text-sm text-muted" style={{ color: colori?.scritta }}>
                {chat.tipo === 'EVENTO'
                  ? 'Qui dentro c’è chi ha risposto «ci sono» o «forse». Scrivete pure.'
                  : 'Ancora nessun messaggio.'}
              </p>
            )}
            {visti.map((m, i) => {
              const p = visti[i - 1];
              const d = visti[i + 1];
              const stesso = (a?: MessaggioVisto) =>
                !!a &&
                a.tipo !== 'SISTEMA' &&
                a.autore?.id === m.autore?.id &&
                giorno(a.creatoIl) === giorno(m.creatoIl);
              const nuovoGiorno = !p || giorno(p.creatoIl) !== giorno(m.creatoIl);
              const qui =
                soglia !== null &&
                !m.mio &&
                m.tipo !== 'SISTEMA' &&
                m.creatoIl > soglia &&
                !visti.slice(0, i).some((x) => x.creatoIl > soglia && !x.mio && x.tipo !== 'SISTEMA');
              return (
                <div key={m.id} className={stesso(p) ? '' : 'pt-1.5'}>
                  {nuovoGiorno && (
                    <p className="my-2 text-center text-xs text-muted">
                      <span className="rounded-full bg-surface2 px-3 py-1 first-letter:uppercase">
                        {giorno(m.creatoIl)}
                      </span>
                    </p>
                  )}
                  {qui && (
                    <p className="my-2 rounded bg-surface/90 py-1 text-center text-xs font-medium text-nvg">
                      Nuovi messaggi
                    </p>
                  )}
                  <Bolla
                    m={m}
                    spazioFaccia={!!gente}
                    conFaccia={!stesso(d)}
                    conNome={!!gente && !stesso(p)}
                    letto={m.mio && lettoDaAltri >= m.creatoIl}
                    acceso={acceso === m.id || aperto?.id === m.id}
                    fermo={!!chat?.chiusa}
                    onApri={setAperto}
                    onRispondi={rispondi}
                    onSalta={salta}
                    onInoltra={inoltraUno}
                    scelta={scelti ? scelti.includes(m.id) : null}
                    onLunga={veloce ? undefined : scegli}
                    onEvento={disponibilita}
                    onFoto={setFoto}
                    onReagisci={reagisci}
                    onVota={vota}
                    onPersona={setPersona}
                  />
                </div>
              );
            })}
            <div ref={fine} />
          </div>
        </div>
        {!inFondo && (
          <button
            type="button"
            onClick={giu}
            aria-label={nuovi ? `Vai in fondo: ${nuovi} nuovi` : 'Vai in fondo'}
            className="absolute bottom-[calc(var(--piede,0px)+0.75rem)] right-3 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-lg hover:text-ink"
          >
            <span className="block rotate-90">
              <Icona nome="freccia" size={18} />
            </span>
            {nuovi > 0 && (
              <span className="num absolute -top-1.5 rounded-full bg-nvg px-1.5 text-[10px] font-semibold text-bg">
                {nuovi}
              </span>
            )}
          </button>
        )}
      </div>

      {/* ----------------------------------------------- le due barre, di vetro */}
      {veloce ? (
        fondoChat
      ) : (
        <>
          <div ref={cima} className="absolute inset-x-0 top-0">
            <Vetro verso="giu" />
            {testata}
            {fissato}
          </div>
          <div ref={piede} className="absolute inset-x-0 bottom-0">
            <Vetro verso="su" />
            {/* nascosta e non tolta: quello che si stava scrivendo resta lì */}
            <div className={scelti ? 'hidden' : undefined}>{fondoChat}</div>
            {scelti && (
              <div className="relative flex justify-end px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={daInoltrare.length === 0}
                  onClick={() => setInoltro(daInoltrare)}
                >
                  <Icona nome="inoltra" size={18} /> Inoltra{daInoltrare.length > 1 && ` (${daInoltrare.length})`}
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {aperto && chat && (
        <MenuMessaggio
          m={aperto}
          chat={chat}
          onChiuso={() => setAperto(null)}
          onRispondi={() => rispondi(aperto)}
          onInoltra={() => setInoltro([aperto])}
          onSeleziona={veloce ? undefined : () => scegli(aperto)}
          onCambia={() => {
            setRispondo(null);
            setCambio(aperto);
          }}
          onFai={(corpo) => fai(aperto, corpo)}
        />
      )}

      {persona && (
        <Finestra titolo={`Profilo di ${persona.nome}`} senzaTitolo onChiuso={() => setPersona(null)}>
          {() => <SchedaPersona id={persona.id} />}
        </Finestra>
      )}

      {inoltro && (
        <Finestra titolo="Inoltra" onChiuso={() => setInoltro(null)}>
          {(chiudi) => (
            <Inoltra
              messaggi={inoltro}
              onFatto={() => {
                chiudi();
                setScelti(null);
                onCambiata();
              }}
            />
          )}
        </Finestra>
      )}

      {aspetto && chat && app && (
        <Finestra titolo="Sfondo e tema" onChiuso={() => setAspetto(false)}>
          {(chiudi) => (
            <ScegliAspetto
              app={app}
              chat={chat}
              onSalvato={(a) => {
                setChat((c) => c && { ...c, aspetto: a });
                chiudi();
              }}
            />
          )}
        </Finestra>
      )}

      {info && chat && (
        <Finestra
          titolo={chat.tipo === 'PRIVATA' ? `Profilo di ${chat.nome}` : 'Informazioni sulla chat'}
          senzaTitolo={chat.tipo === 'PRIVATA'}
          onChiuso={() => setInfo(false)}
        >
          {(chiudi) => (
            <InfoChat
              chat={chat}
              onSilenzia={silenzia}
              onSalta={(mid) => {
                chiudi();
                // prima si chiude la finestra, che ferma lo scorrimento sotto
                setTimeout(() => void salta(mid).catch(male), 350);
              }}
              onCambiata={() => {
                intesta();
                onCambiata();
              }}
              onVia={() => {
                chiudi();
                onCambiata();
                onIndietro();
              }}
            />
          )}
        </Finestra>
      )}

      {foto?.file && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto"
          className="fixed inset-0 z-50 flex flex-col bg-black/95"
          onClick={() => setFoto(null)}
          onKeyDown={(e) => e.key === 'Escape' && setFoto(null)}
        >
          <div className="flex items-center gap-2 px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))] text-white">
            <p className="min-w-0 flex-1 truncate text-sm">
              {foto.mio ? 'Tu' : foto.autore?.nome} · {quando(foto.creatoIl)}
            </p>
            <a
              href={`${foto.file.url}?scarica=1`}
              download
              onClick={(e) => e.stopPropagation()}
              className="p-2"
              aria-label="Scarica"
            >
              <Icona nome="scarica" size={20} />
            </a>
            <button type="button" autoFocus className="p-2" aria-label="Chiudi">
              <Icona nome="chiudi" size={20} />
            </button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.file.url} alt="Foto" className="min-h-0 flex-1 object-contain" />
          {foto.testo && <p className="p-4 text-center text-sm text-white">{foto.testo}</p>}
        </div>
      )}
    </div>
  );
}

/** Cosa si fa con un messaggio. */
function MenuMessaggio({
  m,
  chat,
  onChiuso,
  onRispondi,
  onInoltra,
  onSeleziona,
  onCambia,
  onFai,
}: {
  m: MessaggioVisto;
  chat: Intesta;
  onChiuso: () => void;
  onRispondi: () => void;
  onInoltra: () => void;
  /** Comincia a sceglierne più d'uno, partendo da questo. */
  onSeleziona?: () => void;
  onCambia: () => void;
  onFai: (corpo: Record<string, unknown>) => Promise<{ ok: unknown }>;
}) {
  const [segnalo, setSegnalo] = useState(false);
  const [motivo, setMotivo] = useState('');
  /** Il file già arrivato, se per condividerlo serve un altro tocco. */
  const [pronto, setPronto] = useState<File | null>(null);
  const [prendo, setPrendo] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const aperta = !chat.chiusa;
  const miaReazione = m.reazioni.find((r) => r.mia)?.emoji;
  const letto = chat.membri.filter((x) => !x.io && x.lettoIl && x.lettoIl >= m.creatoIl);
  const voce = '-mx-5 flex w-[calc(100%+2.5rem)] items-center gap-3 px-5 py-2.5 text-left text-sm hover:bg-surface2';

  return (
    <Finestra
      titolo={segnalo ? 'Segnala il messaggio' : 'Messaggio'}
      onChiuso={onChiuso}
      azioni={(chiudi) => {
        const fai = async (corpo: Record<string, unknown>) => {
          try {
            await onFai(corpo);
            chiudi();
          } catch (e) {
            setErrore(messaggioErrore(e));
          }
        };
        return segnalo ? null : (
          <>
            {(m.mio || chat.amministro) && (
              <button
                type="button"
                className="p-1.5 text-danger"
                aria-label="Elimina"
                title="Elimina"
                onClick={() => {
                  const inEvento = m.tipo === 'DOCUMENTO' && chat.eventoId;
                  if (
                    window.confirm(
                      inEvento
                        ? 'Elimino il messaggio? Il documento sparisce anche dagli allegati dell’attività.'
                        : 'Elimino il messaggio per tutti?',
                    )
                  )
                    void fai({ azione: 'elimina' });
                }}
              >
                <Icona nome="elimina" size={18} />
              </button>
            )}
            {m.mio && aperta && ['TESTO', 'FOTO', 'DOCUMENTO'].includes(m.tipo) && (
              <button
                type="button"
                className="p-1.5 text-muted hover:text-ink"
                aria-label="Modifica"
                title="Modifica"
                onClick={() => {
                  chiudi();
                  onCambia();
                }}
              >
                <Icona nome="modifica" size={18} />
              </button>
            )}
          </>
        );
      }}
    >
      {(chiudi) => {
        const fai = async (corpo: Record<string, unknown>, toast = false) => {
          try {
            const d = await onFai(corpo);
            if (toast && typeof d.ok === 'string') mostraToast(d.ok, 'ok');
            chiudi();
          } catch (e) {
            setErrore(messaggioErrore(e));
          }
        };
        if (segnalo)
          return (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Un moderatore riceve una copia di questo messaggio, e solo di questo: il resto della chat
                non lo vede.
              </p>
              <label className="block">
                <span className="label">Cosa non va (se vuoi dirlo)</span>
                <input
                  className="input"
                  value={motivo}
                  maxLength={500}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </label>
              {errore && (
                <p role="alert" className="text-sm text-danger">
                  {errore}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-ghost" onClick={() => setSegnalo(false)}>
                  Annulla
                </button>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => void fai({ azione: 'segnala', motivo }, true)}
                >
                  Segnala
                </button>
              </div>
            </div>
          );
        return (
          <div>
            <p className="mb-3 line-clamp-3 rounded-lg bg-surface2 px-3 py-2 text-sm text-muted">
              {breve(m)}
            </p>
            {errore && (
              <p role="alert" className="mb-2 text-sm text-danger">
                {errore}
              </p>
            )}
            {aperta && (
              <div className="mb-2 flex justify-between">
                {EMOJI_CHAT.map((x) => (
                  <button
                    key={x}
                    type="button"
                    onClick={() => void fai({ azione: 'reagisci', emoji: x })}
                    aria-label={`Reagisci con ${x}`}
                    aria-pressed={miaReazione === x}
                    className={`flex h-10 w-10 items-center justify-center rounded-full text-2xl ${
                      miaReazione === x ? 'bg-nvg/20' : 'hover:bg-surface2'
                    }`}
                  >
                    {x}
                  </button>
                ))}
              </div>
            )}
            {aperta && (
              <button
                type="button"
                className={voce}
                onClick={() => {
                  chiudi();
                  onRispondi();
                }}
              >
                <Icona nome="rispondi" size={18} /> Rispondi
              </button>
            )}
            {siInoltra(m) && (
              <button
                type="button"
                className={voce}
                onClick={() => {
                  chiudi();
                  onInoltra();
                }}
              >
                <Icona nome="inoltra" size={18} /> Inoltra
              </button>
            )}
            {siInoltra(m) && onSeleziona && (
              <button
                type="button"
                className={voce}
                onClick={() => {
                  chiudi();
                  onSeleziona();
                }}
              >
                <Icona nome="approva" size={18} /> Seleziona più messaggi
              </button>
            )}
            {siCondivide(m) && (
              <button
                type="button"
                className={voce}
                disabled={prendo}
                onClick={async () => {
                  setPrendo(true);
                  setErrore(null);
                  try {
                    const e = await condividi(m, pronto ?? undefined);
                    if (typeof e === 'object') return setPronto(e.riprova);
                    if (e === 'copiato') mostraToast('Copiato: incollalo dove vuoi.', 'ok');
                    if (e === 'scaricato')
                      mostraToast('Questo tipo di file il telefono non lo passa da solo: è fra i download, aprilo da lì con l’app che vuoi.', 'ok');
                    if (e !== 'annullato') chiudi();
                  } catch (x) {
                    setErrore(messaggioErrore(x));
                  } finally {
                    setPrendo(false);
                  }
                }}
              >
                <Icona nome="condividi" size={18} />
                {prendo ? 'Un momento…' : pronto ? 'Pronto: tocca per scegliere l’app' : 'Condividi con un’altra app'}
              </button>
            )}
            {m.testo && (
              <button
                type="button"
                className={voce}
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(m.testo!)
                    .then(() => mostraToast('Copiato.', 'ok'))
                    .catch(() => mostraToast('Non si riesce a copiare.', 'errore'));
                  chiudi();
                }}
              >
                <Icona nome="copia" size={18} /> Copia il testo
              </button>
            )}
            {aperta && (chat.tipo === 'PRIVATA' || chat.amministro) && (
              <button type="button" className={voce} onClick={() => void fai({ azione: 'fissa' })}>
                <Icona nome="puntina" size={18} />
                {chat.fissato?.id === m.id ? 'Togli da in cima' : 'Tieni in cima'}
              </button>
            )}
            {m.sondaggio?.diChat && m.sondaggio.aperto && aperta && (m.mio || chat.amministro) && (
              <button
                type="button"
                className={voce}
                onClick={() =>
                  window.confirm('Chiudo il sondaggio? Nessuno potrà più votare.') &&
                  void fai({ azione: 'chiudi' })
                }
              >
                <Icona nome="sondaggio" size={18} /> Chiudi il sondaggio
              </button>
            )}
            {!m.mio && (
              <button type="button" className={voce} onClick={() => setSegnalo(true)}>
                <Icona nome="segnala" size={18} /> Segnala
              </button>
            )}
            {m.mio && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="titolo-sezione mb-2">
                  {letto.length === 0 ? 'Non ancora letto' : chat.tipo === 'PRIVATA' ? 'Letto' : 'Letto da'}
                </p>
                {chat.tipo !== 'PRIVATA' && (
                  <ul className="space-y-2">
                    {letto.map((x) => (
                      <li key={x.id} className="flex items-center gap-2 text-sm">
                        <Faccia p={x} size="sm" />
                        <span className="min-w-0 truncate">{x.nome}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <p className="num mt-3 text-xs text-muted">
              {giorno(m.creatoIl)} alle {ora(m.creatoIl)}
            </p>
          </div>
        );
      }}
    </Finestra>
  );
}
