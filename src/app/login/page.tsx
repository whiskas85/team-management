import localFont from 'next/font/local';
import { marchio } from '@/lib/mia-squadra';
import { Logo } from '@/components/Logo';
import { FormLogin, type RigaTerminale } from '@/components/FormLogin';
import { AccessoRapido, type Figura } from '@/components/AccessoRapido';
import { VERSIONE } from '@/lib/versione';
import { inDemo, inTest } from '@/lib/ambiente';
import { FIGURE_DEMO } from '@/lib/demo';
import { leggiOspite, segnalaVisita } from '@/lib/demo-visite';
import { cambiaOspiteDemo } from '@/actions/demo';
import { PresentatiDemo } from '@/components/PresentatiDemo';
import { CONTATTO_SVILUPPATORE } from '@/components/BannerPortale';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { percorsoDopo } from '@/lib/format';
import { appDa } from '@/lib/oidc';

// Tre caratteri, e solo qui. Il resto del gestionale il monospazio non ce l'ha,
// ed è voluto: si legge per ore e deve stancare poco. La porta d'ingresso
// invece si guarda per tre secondi, e può fare scena.
//
// I file stanno qui accanto, in font/, e non si scaricano da Google durante la
// build: dal server Google Fonts rispondeva male una volta sì e una no, e ogni
// volta la build si fermava sulla pagina di accesso. Sono gli stessi caratteri
// (licenza OFL, nei file LICENSE-*), solo latino, solo i pesi che servono.
// Chi apre la pagina li riceve dal nostro server e non manda niente a Google.
const pixel = localFont({
  src: './font/silkscreen-latin-700-normal.woff2',
  weight: '700',
  variable: '--font-pixel',
  display: 'swap',
});
const titoli = localFont({
  src: [
    { path: './font/orbitron-latin-500-normal.woff2', weight: '500' },
    { path: './font/orbitron-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--font-display',
  display: 'swap',
});
const terminale = localFont({
  src: './font/share-tech-mono-latin-400-normal.woff2',
  weight: '400',
  variable: '--font-terminale',
  display: 'swap',
});

const FIGURE: Figura[] = [
  { etichetta: 'Admin', email: 'admin@zerodark.team', descrizione: 'Accesso completo a tutto' },
  {
    etichetta: 'Amministrazione',
    email: 'amministrazione@zerodark.team',
    descrizione: 'Iscrizioni, certificati medici, tessere FIGT',
  },
  {
    etichetta: 'Segreteria',
    email: 'segreteria@zerodark.team',
    descrizione: 'Pagamenti e quote',
  },
  {
    etichetta: 'Team Leader',
    email: 'tl@zerodark.team',
    descrizione: 'Atleta che schiera titolari e riserve',
  },
  { etichetta: 'Atleta', email: 'atleta@zerodark.team', descrizione: 'Membro della squadra' },
  {
    etichetta: 'Nuovo',
    email: 'nuovo@zerodark.team',
    descrizione: 'Contatto che frequenta le open',
  },
];

/**
 * Niente prerendering: DEBUG_LOGIN si legge a ogni richiesta.
 *
 * Da pagina statica il valore verrebbe congelato durante `next build`, cioè
 * dentro l'immagine e con il .env di chi la costruisce: l'ambiente di test si
 * ritroverebbe i pulsanti di prova decisi dalla macchina di build invece che
 * dal proprio DEBUG_LOGIN.
 */
export const dynamic = 'force-dynamic';

/**
 * La porta d'ingresso, con la faccia da terminale.
 *
 * Le righe in fondo alla card **dicono cose vere**: che il gestionale risponde,
 * che versione gira, se si è in produzione o nel test. Una scritta tipo
 * «crittografia AES-512 attiva» farebbe atmosfera, ma AES-512 non esiste, e una
 * bugia sulla sicurezza proprio sulla porta d'ingresso è l'ultima cosa da
 * mettere davanti a chi deve fidarsi a lasciarci i suoi dati.
 *
 * **Sul telefono sta tutta in uno schermo**, senza scorrere: sotto il bordo
 * finivano proprio il pulsante per registrarsi e le righe del terminale. Gli
 * spazi verticali si misurano sull'altezza dello schermo (dvh), così su un
 * telefono più basso si stringono di più; da tablet in su resta ariosa.
 * Dove stringere non basta cede prima quello che si può perdere — il marchio,
 * poi i sottotitoli e le righe del terminale — e resta sempre quella che dice
 * in che ambiente si è.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ accesso?: string; dopo?: string }>;
}) {
  const m = await marchio();
  // il titolo grande è il nome senza «Team» o «Softair»: ZERO DARK, non ZERO DARK TEAM
  const titolo = m.nome.replace(/(\s+(team|softair|airsoft|asd|a\.s\.d\.))+$/i, '').toUpperCase();
  // è disegnato per le nove lettere di ZERO DARK: un nome più lungo si rimpicciolisce
  const stileTitolo =
    titolo.length > 9
      ? {
          fontSize: `clamp(1.2rem, ${((8.5 * 9) / titolo.length).toFixed(2)}vw, ${((6 * 9) / titolo.length).toFixed(2)}rem)`,
        }
      : undefined;
  const debug = process.env.DEBUG_LOGIN === '1';
  // nella demo: qualcuno ha aperto il link (il gestionale vero lo conta una
  // volta per persona, anche se ricarica)
  if (inDemo) await segnalaVisita('APERTO');
  const ospite = inDemo ? await leggiOspite() : null;

  // chi arriva da un link di accesso che non vale più: si dice cosa è
  // successo, invece di lasciarlo davanti a un modulo che non aspettava
  const { accesso, dopo: chiesto } = await searchParams;

  // arrivato da un link (un'email, un avviso) verso una pagina precisa: chi è
  // già dentro ci va dritto, gli altri ci arrivano appena entrati
  const dopo = percorsoDopo(chiesto);
  if (dopo && (await getCurrentUser().catch(() => null))) redirect(dopo);
  // arrivato da «Accedi con …» di un'app collegata: il nome dell'app, e niente registrazione
  const perApp = dopo?.startsWith('/oauth/authorize')
    ? ((await appDa(new URL(dopo, 'http://x').searchParams.get('client_id')))?.nome ??
      'un’app collegata')
    : null;
  const avvisoLink = {
    usato:
      'Quel link era già stato usato: vale una volta sola. Entra con la tua password, o fattene mandare un altro.',
    scaduto: 'Quel link è scaduto. Entra con la tua password, o fattene mandare un altro.',
    sconosciuto: 'Quel link non è valido: forse è stato copiato a metà.',
  }[accesso ?? ''];

  const righe: RigaTerminale[] = [
    { testo: 'CONNESSIONE AL GESTIONALE', esito: 'OK' },
    { testo: 'VERSIONE', esito: `v${VERSIONE}` },
    // il test si deve riconoscere a colpo d'occhio anche qui: confondere i due
    // ambienti vuol dire scrivere sui dati veri credendo di giocare. Per
    // questo è l'unica riga che resta anche sui telefoni più bassi
    {
      testo: 'AMBIENTE',
      esito: inDemo ? 'DEMO' : inTest ? 'TEST' : 'PRODUZIONE',
      tono: inTest || inDemo ? 'warn' : 'ok',
      essenziale: true,
    },
    ...(debug
      ? [{ testo: 'ACCESSO RAPIDO DI PROVA', esito: 'ATTIVO', tono: 'warn' as const }]
      : []),
  ];

  return (
    <main
      className={`${pixel.variable} ${titoli.variable} ${terminale.variable} login-schermo notte flex min-h-[100dvh] items-center justify-center px-4 py-[clamp(0.75rem,3dvh,2.5rem)]`}
    >
      <div className="w-full max-w-5xl">
        {avvisoLink && (
          <p className="mx-auto mb-4 max-w-xl rounded-md border border-warn/40 bg-warn/10 px-4 py-3 text-center text-sm text-warn">
            {avvisoLink}
          </p>
        )}

        <header className="mb-[clamp(0.75rem,2.5dvh,2.5rem)] flex flex-col items-center text-center">
          <h1 className="login-titolo" data-testo={titolo} style={stileTitolo}>
            {titolo}
          </h1>
          <p className="login-sottotitolo login-display mt-[clamp(0.25rem,1dvh,1.25rem)] text-[clamp(0.7rem,2.2vw,1rem)] font-medium tracking-[0.32em] text-nvg/75">
            OPS // GESTIONALE OPERATIVO
          </p>

          <div className="login-marchio mt-[clamp(0.5rem,1.5dvh,1.5rem)] flex items-center gap-3">
            {/* più piccolo sul telefono: la porta deve stare in uno schermo */}
            <span className="rounded-full shadow-[0_0_18px_rgb(var(--c-notte)/.45)] ring-1 ring-nvg/40 sm:hidden">
              <Logo size={36} src={m.logoUrl} />
            </span>
            <span className="hidden rounded-full shadow-[0_0_18px_rgb(var(--c-notte)/.45)] ring-1 ring-nvg/40 sm:inline-flex">
              <Logo size={52} src={m.logoUrl} />
            </span>
            <span className="text-left leading-tight">
              <span className="login-terminale block text-[11px] tracking-[0.12em] text-nvg/45">
                team softair
              </span>
              <span className="login-display block text-sm font-medium tracking-[0.2em] text-nvg">
                {m.nome.toUpperCase()}
              </span>
              <span className="login-terminale block text-[10px] tracking-[0.3em] text-nvg/45">
                {m.motto.toUpperCase()}
              </span>
            </span>
          </div>
        </header>

        {/* Il portale demo: niente password né registrazione, si sceglie con
            chi entrare. E sotto, a chi rivolgersi se piace. */}
        {inDemo ? (
          <div className="mx-auto max-w-xl">
            {/* prima ci si presenta, poi si sceglie il personaggio */}
            {ospite ? (
              <>
                <form
                  action={cambiaOspiteDemo}
                  className="mb-3 flex flex-wrap items-center justify-center gap-x-2 text-sm text-muted"
                >
                  <span>
                    Ciao <span className="text-ink">{ospite.nome}</span>
                    {ospite.squadra ? ` · ${ospite.squadra}` : ''}
                  </span>
                  <button type="submit" className="text-xs text-nvg hover:underline">
                    non sei tu?
                  </button>
                </form>
                <AccessoRapido figure={FIGURE_DEMO} demo />
              </>
            ) : (
              <PresentatiDemo contatto={CONTATTO_SVILUPPATORE} />
            )}
            <p className="mt-4 text-center text-xs text-muted">
              Ti piace? Può averlo anche la tua squadra:{' '}
              <a href={`mailto:${CONTATTO_SVILUPPATORE}`} className="text-nvg hover:underline">
                {CONTATTO_SVILUPPATORE}
              </a>
            </p>
          </div>
        ) : (
          <div
            className={
              debug
                ? 'mx-auto grid max-w-4xl gap-6 md:grid-cols-[minmax(0,1fr)_18rem] md:items-start'
                : 'mx-auto max-w-xl'
            }
          >
            <FormLogin righe={righe} dopo={dopo} perApp={perApp} />
            {debug && <AccessoRapido figure={FIGURE} />}
          </div>
        )}
      </div>
    </main>
  );
}
