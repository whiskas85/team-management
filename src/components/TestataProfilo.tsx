import type { ReactNode } from 'react';
import type { StatoOperatore } from '@prisma/client';
import { etichettaStato, tonoStato } from '@/lib/domain';
import { iniziali } from '@/lib/format';
import { AiutoPagina } from './AiutoPagina';
import { BadgeRuolo } from './BadgeRuolo';
import { CambiaFoto } from './FotoProfilo';
import { Stellina } from './Preferiti';
import { Badge } from './ui';

/**
 * La testata di una persona: la copertina, la foto grande a cavallo del bordo,
 * il nome e il motto al centro. È la stessa per il proprio profilo e per la
 * scheda di un compagno; sul proprio ci sono le macchine fotografiche.
 *
 * Sul telefono la copertina va da bordo a bordo.
 */

/** Cambiando file cambia l'indirizzo: il browser non tiene la foto di prima. */
const versione = (percorso: string) => percorso.replace(/^.*\//, '').slice(0, 8);

export function TestataProfilo({
  utente,
  mio = false,
  numeri,
  strumenti,
  badge,
  children,
}: {
  utente: {
    id: string;
    nome: string;
    cognome: string;
    callsign: string | null;
    frase: string | null;
    fotoPath: string | null;
    copertinaPath: string | null;
    stato: StatoOperatore;
    ruoli: { nome: string; tono: string }[];
  };
  /** È il proprio: la foto e la copertina si cambiano da qui. */
  mio?: boolean;
  /** La riga sotto al nome: quante giornate, da quando. */
  numeri?: ReactNode;
  /** In alto a destra sulla copertina, dopo stellina e aiuto. */
  strumenti?: ReactNode;
  /** Altri badge, dopo stato e ruoli. */
  badge?: ReactNode;
  /** Sotto ai badge: i contatti, i dettagli. */
  children?: ReactNode;
}) {
  const foto = utente.fotoPath ? `/api/foto/${utente.id}?v=${versione(utente.fotoPath)}` : null;
  const copertina = utente.copertinaPath
    ? `/api/foto/${utente.id}?copertina=${versione(utente.copertinaPath)}`
    : null;

  return (
    <header className="mb-6">
      <div className={`relative -mx-4 md:mx-0 md:mt-0 ${mio ? '-mt-5' : ''}`}>
        <div className="aspect-[2/1] overflow-hidden bg-surface2 md:aspect-[4/1] md:rounded-xl">
          {copertina ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={copertina} alt="" className="h-full w-full object-cover" />
          ) : (
            // senza copertina: i colori della squadra, non un buco
            <div className="h-full w-full bg-[radial-gradient(ellipse_at_50%_110%,rgb(var(--c-nvg)/0.35),transparent_70%)]" />
          )}
        </div>

        {/* niente backdrop-blur: le finestre che si aprono da qui (l'aiuto)
            resterebbero chiuse dentro la pastiglia */}
        <div
          data-giro="titolo"
          className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-line bg-surface/90 px-2 py-1"
        >
          <Stellina />
          <AiutoPagina />
          {strumenti}
        </div>

        {mio && (
          <div className="absolute bottom-9 right-3 md:bottom-3">
            <CambiaFoto cosa="copertina" attuale={copertina} />
          </div>
        )}
        {/* il foglio che sale sulla copertina, solo sul telefono */}
        <div className="absolute inset-x-0 -bottom-px h-6 rounded-t-3xl bg-bg md:hidden" />
      </div>

      <div className="relative mx-auto -mt-24 h-36 w-36 md:-mt-20 md:h-40 md:w-40">
        <div className="h-full w-full overflow-hidden rounded-full border-[3px] border-nvg bg-surface ring-4 ring-bg">
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-nvg/10 text-4xl font-semibold text-nvg">
              {iniziali(utente.nome, utente.cognome)}
            </span>
          )}
        </div>
        {mio && <CambiaFoto cosa="foto" attuale={foto} className="absolute bottom-0 right-0" />}
      </div>

      <div className="mx-auto mt-3 max-w-2xl text-center">
        <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">
          {utente.nome} {utente.cognome}
        </h1>
        {utente.callsign && <p className="mt-0.5 text-nvg">&quot;{utente.callsign}&quot;</p>}
        {numeri && <p className="num mt-1 text-sm font-medium">{numeri}</p>}
        {utente.frase && <p className="mt-3 break-words text-ink/85">{utente.frase}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <Badge tono={tonoStato[utente.stato]}>{etichettaStato[utente.stato]}</Badge>
          {utente.ruoli.map((r) => (
            <BadgeRuolo key={r.nome} ruolo={r} />
          ))}
          {badge}
        </div>
        {children}
      </div>
    </header>
  );
}
