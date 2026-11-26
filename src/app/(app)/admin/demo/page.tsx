import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { fmtDateTime, fmtTime } from '@/lib/format';
import { Badge, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { CONTATTO_SVILUPPATORE, INDIRIZZO_DEMO } from '@/components/BannerPortale';
import { AzioniContatto } from '@/components/AzioniContatto';

export const dynamic = 'force-dynamic';

/**
 * Chi ha provato il portale demo.
 *
 * Le visite le racconta la demo (lib/demo-visite, api/demo/visita). In cima
 * i contatti: chi si è presentato (nome, telefono, email, squadra), uno per
 * email, con i pulsanti per chiamarlo o scrivergli. Sotto le visite, una riga
 * per visitatore e giorno: «lo stesso browser nella stessa giornata».
 */
type Visita = {
  visitatore: string;
  prima: Date;
  ultima: Date;
  figure: string[];
  entrato: boolean;
  dispositivo: string | null;
  provenienza: string | null;
  nome: string | null;
  squadra: string | null;
  telefono: string | null;
  email: string | null;
  contattabile: boolean | null;
};

export default async function DemoPage() {
  const me = await requirePermesso('sistema.demo');

  const configurata = Boolean(process.env.DEMO_CHIAVE);
  // la notifica va solo a chi vende il gestionale: se il suo account non c'è
  // (email diversa), qui si dice, invece di restare senza notifiche in silenzio
  const destinatario = await prisma.user.findFirst({
    where: {
      email: { equals: CONTATTO_SVILUPPATORE, mode: 'insensitive' },
      stato: { not: 'DISABILITATO' },
    },
    select: { id: true },
  });
  const da = new Date(Date.now() - 90 * 86400_000);
  const visite = await prisma.visitaDemo.findMany({
    where: { quando: { gte: da } },
    orderBy: { quando: 'asc' },
  });

  const perVisitatore = new Map<string, Visita>();
  for (const v of visite) {
    const p = perVisitatore.get(v.visitatore) ?? {
      visitatore: v.visitatore,
      prima: v.quando,
      ultima: v.quando,
      figure: [],
      entrato: false,
      dispositivo: v.dispositivo,
      provenienza: v.provenienza,
      nome: null,
      squadra: null,
      telefono: null,
      email: null,
      contattabile: null,
    };
    p.ultima = v.quando;
    if (v.nome) {
      p.nome = `${v.nome} ${v.cognome ?? ''}`.trim();
      p.squadra = v.squadra;
      p.telefono = v.telefono;
      p.email = v.email;
      p.contattabile = v.contattabile;
    }
    if (v.cosa === 'ENTRATO') {
      p.entrato = true;
      if (v.figura && !p.figure.includes(v.figura)) p.figure.push(v.figura);
    }
    p.provenienza ??= v.provenienza;
    perVisitatore.set(v.visitatore, p);
  }
  const persone = [...perVisitatore.values()].sort(
    (a, b) => b.ultima.getTime() - a.ultima.getTime(),
  );

  // i contatti: uno per email, con l'ultima versione di quello che ha scritto
  type Contatto = {
    email: string;
    nome: string;
    telefono: string | null;
    squadra: string | null;
    contattabile: boolean;
    prima: Date;
    ultima: Date;
    giorni: Set<string>;
    figure: Set<string>;
  };
  const contatti = new Map<string, Contatto>();
  for (const v of visite) {
    if (!v.email) continue;
    const c = contatti.get(v.email) ?? {
      email: v.email,
      nome: '',
      telefono: null,
      squadra: null,
      contattabile: true,
      prima: v.quando,
      ultima: v.quando,
      giorni: new Set<string>(),
      figure: new Set<string>(),
    };
    c.nome = `${v.nome ?? ''} ${v.cognome ?? ''}`.trim() || c.nome;
    c.telefono = v.telefono ?? c.telefono;
    c.squadra = v.squadra ?? c.squadra;
    // vale l'ultima scelta che ha fatto
    if (v.contattabile !== null) c.contattabile = v.contattabile;
    c.ultima = v.quando;
    c.giorni.add(v.quando.toISOString().slice(0, 10));
    if (v.figura) c.figure.add(v.figura);
    contatti.set(v.email, c);
  }
  const elencoContatti = [...contatti.values()].sort(
    (a, b) => b.ultima.getTime() - a.ultima.getTime(),
  );

  // chi si è presentato da una parte, chi ha solo aperto il link dall'altra
  const qualificati = persone.filter((p) => p.nome);
  const nonQualificati = persone.filter((p) => !p.nome);

  const settimana = Date.now() - 7 * 86400_000;
  const ultimi7 = persone.filter((p) => p.ultima.getTime() > settimana);
  const entrati = persone.filter((p) => p.entrato).length;
  const figure = new Map<string, number>();
  for (const p of persone) for (const f of p.figure) figure.set(f, (figure.get(f) ?? 0) + 1);
  const preferita = [...figure.entries()].sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      <Intestazione
        titolo="Visite alla demo"
        sottotitolo="Chi ha aperto il portale demo e con quale personaggio è entrato"
        azioni={
          <a href={INDIRIZZO_DEMO} target="_blank" rel="noreferrer" className="btn-ghost">
            Apri la demo
          </a>
        }
      />

      {configurata && !destinatario && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          Le notifiche delle visite vanno solo all’account con l’email {CONTATTO_SVILUPPATORE}, e
          qui non ce n’è nessuno: le visite si registrano, ma la notifica non arriva a nessuno.
        </p>
      )}
      {configurata && destinatario && (
        <p className="mb-4 text-xs text-muted">
          La notifica arriva solo per chi si presenta, e solo a{' '}
          {destinatario.id === me.id ? 'te' : 'chi vende il gestionale'} ({CONTATTO_SVILUPPATORE}),
          non agli altri admin. Chi apre il link e basta finisce fra i non qualificati.
        </p>
      )}
      {!configurata && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
          La demo non è ancora collegata: la chiave la crea il prossimo rilascio, poi il rilascio
          della demo la copia di là.
        </p>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica etichetta="Ultimi 7 giorni" valore={ultimi7.length} dettaglio="visitatori" />
        <Statistica
          etichetta="Si sono presentati"
          valore={elencoContatti.length}
          dettaglio={`${elencoContatti.filter((c) => c.contattabile).length} si fanno ricontattare`}
          tono={elencoContatti.length > 0 ? 'ok' : 'neutro'}
        />
        <Statistica
          etichetta="Sono entrati"
          valore={entrati}
          dettaglio={
            persone.length
              ? `${Math.round((entrati / persone.length) * 100)}% di chi l’ha aperta`
              : undefined
          }
        />
        <Statistica
          etichetta="Il personaggio più scelto"
          valore={preferita ? preferita[0] : '—'}
          dettaglio={
            preferita ? (preferita[1] === 1 ? '1 volta' : `${preferita[1]} volte`) : undefined
          }
        />
      </div>

      {elencoContatti.length > 0 && (
        <div className="card mb-6">
          <p className="titolo-sezione">Contatti</p>
          <p className="mt-0.5 text-[11px] text-muted">
            {elencoContatti.length === 1
              ? '1 persona si è presentata'
              : `${elencoContatti.length} persone si sono presentate`}{' '}
            per provare la demo
          </p>
          <ul className="mt-3 divide-y divide-line">
            {elencoContatti.map((c) => (
              <li
                key={c.email}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-4"
              >
                <div className="min-w-0 sm:flex-1">
                  <p className="text-sm font-medium">
                    {c.nome || c.email}
                    {c.squadra && <span className="font-normal text-muted"> · {c.squadra}</span>}
                  </p>
                  <p className="text-[11px] text-muted">
                    {[c.telefono, c.email].filter(Boolean).join(' · ')}
                  </p>
                  <p className="mt-1">
                    <Consenso si={c.contattabile} />
                  </p>
                  <p className="mt-1 text-[11px] text-muted">
                    {c.giorni.size === 1
                      ? `il ${fmtDateTime(c.prima)}`
                      : `${c.giorni.size} giorni, l’ultimo il ${fmtDateTime(c.ultima)}`}
                    {c.figure.size > 0
                      ? ` · entrato come ${[...c.figure].join(', ')}`
                      : ' · non è ancora entrato'}
                  </p>
                </div>
                {/* chi non vuole essere ricontattato non si chiama */}
                {c.contattabile && (
                  <AzioniContatto
                    telefono={c.telefono}
                    email={c.email}
                    nome={c.nome.split(' ')[0] || undefined}
                    compatto
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {persone.length === 0 ? (
        <Vuoto testo="Nessuna visita negli ultimi 90 giorni. Chi apre la demo arriva qui da solo; chi si presenta, anche con una notifica." />
      ) : (
        <>
          {qualificati.length > 0 && (
            <div className="card mb-6">
              <p className="titolo-sezione">Visite</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {qualificati.length === 1 ? '1 visita' : `${qualificati.length} visite`} di chi si è
                presentato, negli ultimi 90 giorni
              </p>
              <ul className="mt-3 divide-y divide-line">
                {qualificati.map((p) => (
                  <RigaVisita key={p.visitatore} p={p} />
                ))}
              </ul>
            </div>
          )}
          {nonQualificati.length > 0 && (
            <div className="card">
              <p className="titolo-sezione">Non qualificati</p>
              <p className="mt-0.5 text-[11px] text-muted">
                {nonQualificati.length === 1
                  ? '1 ha aperto il link'
                  : `${nonQualificati.length} hanno aperto il link`}{' '}
                senza presentarsi · nessuna notifica · lo stesso browser nella stessa giornata conta
                una volta
              </p>
              <ul className="mt-3 divide-y divide-line">
                {nonQualificati.map((p) => (
                  <RigaVisita key={p.visitatore} p={p} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Se ha accettato di essere ricontattato: il primo dato da guardare. */
function Consenso({ si }: { si: boolean }) {
  return si ? (
    <Badge tono="ok">accetta di essere ricontattato</Badge>
  ) : (
    <Badge tono="danger">non vuole essere ricontattato</Badge>
  );
}

/** Una visita: chi (se si è presentato), quando, da dove, cosa ha fatto. */
function RigaVisita({ p }: { p: Visita }) {
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          {p.nome && (
            <span className="font-medium">
              {p.nome}
              {p.squadra && <span className="font-normal text-muted"> · {p.squadra}</span>}
              {' · '}
            </span>
          )}
          {fmtDateTime(p.prima)}
          {p.ultima.getTime() - p.prima.getTime() > 60_000 && (
            <span className="text-muted"> → {fmtTime(p.ultima)}</span>
          )}
        </p>
        {p.nome && (
          <p className="text-[11px] text-muted">
            {[p.telefono, p.email].filter(Boolean).join(' · ')}
          </p>
        )}
        <p className="text-[11px] text-muted">
          {[p.dispositivo, p.provenienza && `arrivato da ${p.provenienza}`]
            .filter(Boolean)
            .join(' · ') || 'dispositivo sconosciuto'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {p.contattabile !== null && <Consenso si={p.contattabile} />}
        {p.entrato ? (
          p.figure.map((f) => (
            <Badge key={f} tono="ok">
              {f}
            </Badge>
          ))
        ) : (
          <Badge tono="neutro">
            {p.nome ? 'si è presentato, non è entrato' : 'ha solo aperto il link'}
          </Badge>
        )}
      </div>
    </li>
  );
}
