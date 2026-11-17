import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { marchio } from '@/lib/mia-squadra';
import { AMBITI, creaCodice, puoUsareAppCollegate } from '@/lib/oidc';
import { controllaRichiesta, ritorno } from '@/lib/oidc-richiesta';
import { Logo } from '@/components/Logo';
import { consentiApp, rifiutaApp } from '@/actions/oidc';

export const dynamic = 'force-dynamic';

/**
 * La porta d'ingresso per le app collegate («Accedi con …»).
 *
 * Chi non è dentro passa dall'accesso e torna qui. La prima volta con
 * un'app si chiede il permesso, dicendo **cosa** l'app saprà; dopo, se l'app
 * non chiede niente di nuovo, si torna subito indietro. Dal profilo il
 * permesso si toglie.
 */
export default async function AutorizzaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await searchParams;
  const r = await controllaRichiesta(p);
  const m = await marchio();

  if ('fermo' in r) {
    return (
      <Cornice titolo="Accesso non possibile" nome={m.nomeGestionale}>
        <p className="text-sm text-danger">{r.fermo}</p>
        <p className="mt-2 text-xs text-muted">
          Se l’app è della tua squadra, chi la gestisce deve registrarla in Sistema → App collegate.
        </p>
      </Cornice>
    );
  }
  if ('torna' in r) redirect(r.torna as string);
  const { app, ambiti, richiesta } = r;

  const me = await getCurrentUser();
  if (!me) {
    if (richiesta.prompt === 'none') {
      redirect(ritorno(richiesta.redirectUri, { error: 'login_required', state: richiesta.state }));
    }
    const qui = `/oauth/authorize?${new URLSearchParams(
      Object.entries(p).filter((e): e is [string, string] => typeof e[1] === 'string'),
    )}`;
    redirect(`/login?dopo=${encodeURIComponent(qui)}`);
  }
  if (me.stato === 'DISABILITATO') {
    redirect(ritorno(richiesta.redirectUri, { error: 'access_denied', state: richiesta.state }));
  }
  // «Accedi con …» è per chi è della squadra. Un account appena registrato,
  // in attesa o rifiutato non entra nelle app collegate: lo si dice, e si
  // torna all'app con un rifiuto.
  if (!puoUsareAppCollegate(me.stato)) {
    if (richiesta.prompt === 'none') {
      redirect(ritorno(richiesta.redirectUri, { error: 'access_denied', state: richiesta.state }));
    }
    return (
      <Cornice titolo={`Accedi a «${app.nome}»`} nome={m.nomeGestionale}>
        <p className="text-sm">
          Il tuo account di <strong>{m.nomeGestionale}</strong> non è ancora della squadra: con
          questo account non si entra in <strong>{app.nome}</strong>.
        </p>
        <p className="mt-2 text-xs text-muted">
          Quando la squadra ti avrà accolto potrai entrare. Per domande, chiedi a chi segue i nuovi.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <a
            href={ritorno(richiesta.redirectUri, {
              error: 'access_denied',
              error_description: 'Account non ancora della squadra',
              state: richiesta.state,
            })}
            className="btn-ghost"
          >
            Torna a {app.nome}
          </a>
        </div>
      </Cornice>
    );
  }

  // già detto di sì a tutto quello che chiede: si torna subito
  const consenso = await prisma.consensoApp.findUnique({
    where: { userId_appId: { userId: me.id, appId: app.id } },
  });
  const concessi = new Set(consenso?.scope.split(' ') ?? []);
  if (consenso && ambiti.every((a) => concessi.has(a))) {
    const codice = await creaCodice({
      appId: app.id,
      userId: me.id,
      redirectUri: richiesta.redirectUri,
      scope: richiesta.scope,
      nonce: richiesta.nonce,
      codeChallenge: richiesta.codeChallenge,
    });
    redirect(ritorno(richiesta.redirectUri, { code: codice, state: richiesta.state }));
  }
  if (richiesta.prompt === 'none') {
    redirect(ritorno(richiesta.redirectUri, { error: 'consent_required', state: richiesta.state }));
  }

  const nascosti = (
    <>
      {(
        [
          'client_id',
          'redirect_uri',
          'scope',
          'state',
          'nonce',
          'code_challenge',
          'code_challenge_method',
          'response_type',
        ] as const
      ).map((k) => (p[k] ? <input key={k} type="hidden" name={k} value={p[k]} /> : null))}
    </>
  );
  const dominio = new URL(richiesta.redirectUri).host;

  // Un assistente non «fa entrare»: lavora al tuo posto. Lo si dice con le
  // parole giuste, perché il sì qui vale molto di più di un nome e una foto.
  if (app.assistente) {
    return (
      <Cornice titolo={`Collega «${app.nome}»`} nome={m.nomeGestionale}>
        <p className="text-sm">
          <strong>{app.nome}</strong> vuole lavorare nel gestionale <strong>a nome tuo</strong>,
          come <strong>{me.callsign || `${me.nome} ${me.cognome}`}</strong>.
        </p>
        <ul className="mt-3 space-y-1 text-sm">
          <li className="flex gap-2">
            <span className="text-nvg">✓</span>
            Vedrà quello che vedi tu, e potrà fare solo quello che puoi fare tu.
          </li>
          <li className="flex gap-2">
            <span className="text-nvg">✓</span>
            Quello che modifica risulta fatto da te: prima di cambiare qualcosa ti chiede conferma.
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted">
          Non vedrà la tua password. Dopo tornerai su <span className="num">{dominio}</span>. Lo
          scolleghi quando vuoi da Assistente o dal tuo profilo, in «App collegate».
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <form action={consentiApp}>
            {nascosti}
            <button type="submit" className="btn-primary">
              Va bene, collega
            </button>
          </form>
          <form action={rifiutaApp}>
            {nascosti}
            <button type="submit" className="btn-ghost">
              No, grazie
            </button>
          </form>
        </div>
      </Cornice>
    );
  }

  return (
    <Cornice titolo={`Accedi a «${app.nome}»`} nome={m.nomeGestionale}>
      <p className="text-sm">
        <strong>{app.nome}</strong> vuole farti entrare con il tuo account di{' '}
        <strong>{m.nomeGestionale}</strong>, come{' '}
        <strong>{me.callsign || `${me.nome} ${me.cognome}`}</strong>.
      </p>
      <p className="mt-3 text-xs text-muted">Potrà sapere:</p>
      <ul className="mt-1 space-y-1 text-sm">
        {ambiti.map((a) => (
          <li key={a} className="flex gap-2">
            <span className="text-nvg">✓</span>
            {AMBITI[a]}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        Non vedrà mai la tua password. Dopo l’accesso tornerai su{' '}
        <span className="num">{dominio}</span>. Il permesso si toglie quando vuoi dal tuo profilo,
        in «App collegate».
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <form action={consentiApp}>
          {nascosti}
          <button type="submit" className="btn-primary">
            Va bene, entra
          </button>
        </form>
        <form action={rifiutaApp}>
          {nascosti}
          <button type="submit" className="btn-ghost">
            No, grazie
          </button>
        </form>
      </div>
    </Cornice>
  );
}

function Cornice({
  titolo,
  nome,
  children,
}: {
  titolo: string;
  nome: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={64} />
          <p className="mt-3 text-xs uppercase tracking-[0.2em] text-muted">{nome}</p>
          <h1 className="mt-1 text-xl font-semibold">{titolo}</h1>
        </div>
        <div className="card">{children}</div>
      </div>
    </main>
  );
}
