import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fmtDate, fmtTime } from '@/lib/format';
import { Intestazione, Vuoto } from '@/components/ui';
import { Icona } from '@/components/Icona';
import { linkPosta } from '@/lib/posta-link';
import {
  PER_PAGINA,
  cartelle as leggiCartelle,
  contaNonLette,
  elencoPosta,
  mieCaselle,
} from '@/lib/posta-casella';

export const dynamic = 'force-dynamic';

const quando = (d: Date | null) =>
  !d ? '' : fmtDate(d) === fmtDate(new Date()) ? fmtTime(d) : fmtDate(d);

/** La posta: le email di una cartella della propria casella, dalla più nuova. */
export default async function PostaPersonalePage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; f?: string; q?: string; p?: string; mandata?: string }>;
}) {
  const me = await requireUser();
  const q = await searchParams;
  // «Vedi come»: la posta di un altro non la legge nessuno
  if (me.vistoDa)
    return (
      <>
        <Intestazione titolo="Posta" />
        <Vuoto testo="La posta è privata: la legge solo chi ha l’account assegnato." />
      </>
    );
  const tutte = await mieCaselle(me.id);
  if (tutte.length === 0) redirect('/dashboard');
  const caselle = tutte.filter((x) => x.accesso.leggere);
  const casella = caselle.find((x) => x.id === q.c) ?? caselle[0];
  // solo account da cui mandare: non c'è posta da leggere
  if (!casella) redirect(q.mandata ? '/posta/account?mandata=1' : '/posta/account');

  const daSistemare = !!casella.errore || !casella.passwordCifrata;
  const cartella = q.f || 'INBOX';
  const cerca = (q.q ?? '').trim().slice(0, 200);
  const pagina = Math.max(1, Math.trunc(Number(q.p)) || 1);
  let dati;
  let errore = '';
  try {
    const [lista, elenco] = await Promise.all([
      leggiCartelle(casella),
      elencoPosta(casella, cartella, { cerca, pagina }),
    ]);
    await contaNonLette(casella).catch(() => 0);
    dati = { lista, ...elenco };
  } catch (e) {
    errore = e instanceof Error ? e.message : 'Il server di posta non risponde.';
  }
  const qui = dati?.lista.find((x) => x.path === cartella);
  const mandate = qui?.uso === '\\Sent' || qui?.uso === '\\Drafts';
  const pagine = dati ? Math.ceil(dati.totale / PER_PAGINA) : 1;

  return (
    <>
      <Intestazione
        titolo="Posta"
        sottotitolo={casella.email}
        azioni={
          <div className="flex gap-2">
            <Link href="/posta/account" prefetch={false} className="btn-ghost btn-sm">
              Le mie email
            </Link>
            <Link
              href={linkPosta('/scrivi', { c: casella.id })}
              prefetch={false}
              className="btn-primary btn-sm"
            >
              <Icona nome="modifica" size={15} /> Scrivi
            </Link>
          </div>
        }
      />

      {q.mandata && (
        <p
          role="status"
          className="mb-4 rounded-md border border-nvg/40 bg-nvg/10 px-3 py-2 text-sm text-nvg"
        >
          Email mandata.
          {q.mandata === '2' && ' Non sono riuscito a metterne una copia fra le inviate.'}
        </p>
      )}

      {caselle.length > 1 && (
        <nav aria-label="Caselle" className="mb-3 flex flex-wrap gap-2">
          {caselle.map((x) => (
            <Link
              key={x.id}
              href={linkPosta('', { c: x.id })}
              prefetch={false}
              aria-current={x.id === casella.id ? 'page' : undefined}
              className={`btn-sm rounded-md border ${
                x.id === casella.id
                  ? 'border-nvg/60 bg-nvg/10 text-nvg'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              {x.email}
              {x.nonLette > 0 && ` · ${x.nonLette}`}
            </Link>
          ))}
        </nav>
      )}

      {errore ? (
        <Vuoto
          testo={errore}
          azione={
            <Link
              href={daSistemare ? '/posta/account' : linkPosta('', { c: casella.id })}
              prefetch={false}
              className="btn-ghost btn-sm"
            >
              {daSistemare ? 'Le mie email' : 'Riprova'}
            </Link>
          }
        />
      ) : (
        dati && (
          <>
            <nav
              aria-label="Cartelle"
              className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 [scrollbar-width:none]"
            >
              {dati.lista.map((x) => (
                <Link
                  key={x.path}
                  href={linkPosta('', { c: casella.id, f: x.path })}
                  prefetch={false}
                  aria-current={x.path === cartella ? 'page' : undefined}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs ${
                    x.path === cartella ? 'bg-nvg/15 text-nvg' : 'text-muted hover:text-ink'
                  }`}
                >
                  {x.nome}
                </Link>
              ))}
            </nav>

            <form action="/posta" className="mb-4 flex gap-2">
              <input type="hidden" name="c" value={casella.id} />
              <input type="hidden" name="f" value={cartella} />
              <input
                type="search"
                name="q"
                defaultValue={cerca}
                placeholder={`Cerca in «${qui?.nome ?? cartella}»…`}
                aria-label="Cerca nella posta"
                className="input"
              />
              <button type="submit" aria-label="Cerca" title="Cerca" className="btn-ghost shrink-0">
                <Icona nome="cerca" size={16} />
              </button>
            </form>

            {dati.righe.length === 0 ? (
              <Vuoto testo={cerca ? `Nessuna email con «${cerca}».` : 'Nessuna email qui.'} />
            ) : (
              <ul className="overflow-hidden rounded-lg border border-line bg-surface divide-y divide-line">
                {dati.righe.map((m) => {
                  const chi = mandate ? m.a : m.da;
                  return (
                    <li key={m.uid}>
                      <Link
                        href={linkPosta('/messaggio', { c: casella.id, f: cartella, u: m.uid })}
                        prefetch={false}
                        className="flex gap-3 px-4 py-3 hover:bg-surface2"
                      >
                        <span
                          aria-hidden
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${m.letta ? '' : 'bg-nvg'}`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span
                              className={`min-w-0 truncate text-sm ${m.letta ? 'text-ink/80' : 'font-semibold'}`}
                            >
                              {!m.letta && <span className="sr-only">Non letta: </span>}
                              {mandate && 'A: '}
                              {chi.map((x) => x.nome || x.email).join(', ') || 'Sconosciuto'}
                            </span>
                            <span className="num shrink-0 text-[11px] text-muted">
                              {quando(m.quando)}
                            </span>
                          </span>
                          <span
                            className={`mt-0.5 flex items-center gap-1.5 text-sm ${m.letta ? 'text-muted' : ''}`}
                          >
                            <span className="min-w-0 truncate">{m.oggetto}</span>
                            {m.allegati && (
                              <span title="Con allegati" className="shrink-0 text-muted">
                                <Icona nome="allegato" size={13} />
                              </span>
                            )}
                            {m.risposta && (
                              <span className="shrink-0 text-[11px] text-muted">· risposto</span>
                            )}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            {pagine > 1 && (
              <nav
                aria-label="Pagine"
                className="mt-4 flex items-center justify-end gap-3 text-xs text-muted"
              >
                <span>
                  {pagina} di {pagine}
                </span>
                {pagina > 1 && (
                  <Link
                    href={linkPosta('', { c: casella.id, f: cartella, q: cerca, p: pagina - 1 })}
                    prefetch={false}
                    className="btn-ghost btn-sm"
                  >
                    Più nuove
                  </Link>
                )}
                {pagina < pagine && (
                  <Link
                    href={linkPosta('', { c: casella.id, f: cartella, q: cerca, p: pagina + 1 })}
                    prefetch={false}
                    className="btn-ghost btn-sm"
                  >
                    Più vecchie
                  </Link>
                )}
              </nav>
            )}
          </>
        )
      )}
    </>
  );
}
