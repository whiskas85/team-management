import { soloAtleti } from '@/lib/ruoli';
import Link from 'next/link';
import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { elencoOperatori } from '@/lib/query';
import { fmtDate, inputDate } from '@/lib/format';
import { Badge, Campo, Elenco, Intestazione, Statistica, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { AzioneBottone } from '@/components/AzioneBottone';
import { RosaStorica } from '@/components/RosaStorica';
import { Invia } from '@/components/Bottone';
import { apriStagione, chiudiStagione, eliminaStagione, salvaStagione } from '@/actions/stagioni';
import { BottoneElimina, CardRiga } from '@/components/CardRiga';

type Stagione = {
  id: string;
  nome: string;
  inizio: Date;
  fine: Date;
  corrente: boolean;
  chiusa: boolean;
  note: string | null;
};

type Operatore = { id: string; nome: string; cognome: string; callsign: string | null };

/**
 * Come si chiama lo stato di una stagione. "Programmata" ha senso solo per una
 * che deve ancora cominciare: una gia' finita e mai chiusa e' passata, non
 * futura, e va segnalata perche' aspetta una chiusura.
 */
function statoStagione(s: Stagione, ora: Date) {
  if (s.corrente) return { testo: 'In corso', tono: 'ok' as const };
  if (s.chiusa) return { testo: 'Chiusa', tono: 'neutro' as const };
  if (s.fine < ora) return { testo: 'Da chiudere', tono: 'warn' as const };
  return { testo: 'Programmata', tono: 'info' as const };
}

export default async function StagioniPage() {
  await requirePermesso('squadra.stagioni');
  const ora = new Date();

  const [stagioni, operatori, atleti, daRiconfermare] = await Promise.all([
    prisma.stagione.findMany({
      orderBy: { inizio: 'desc' },
      include: {
        _count: {
          select: {
            // in rosa: chi l'iscrizione dell'anno l'ha avuta, non inviti e moduli in attesa
            memberships: { where: { status: { in: ['ATTIVA', 'SCADUTA'] } } },
            figtCards: true,
            eventi: true,
          },
        },
      },
    }),
    elencoOperatori(false),
    // gli atleti della squadra: lo staff che non gioca non si conta
    prisma.user.count({ where: { stato: 'SQUADRA', ...soloAtleti, disabledAt: null } }),
    prisma.user.count({ where: { stato: 'DA_RICONFERMARE' } }),
  ]);

  const corrente = stagioni.find((s) => s.corrente);
  const daChiudere = stagioni.filter((s) => !s.corrente && !s.chiusa && s.fine < ora).length;

  return (
    <>
      <Intestazione
        titolo="Stagioni"
        sottotitolo="L&rsquo;anno sportivo: dentro ci stanno iscrizioni, tessere e attivit&agrave;"
        azioni={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/tariffe" className="btn-ghost btn-sm">
              Tariffario &rarr;
            </Link>
            <BottoneModale etichetta="Nuova stagione" icona="aggiungi" titolo="Nuova stagione">
              <FormAzione azione={salvaStagione}>
                <CampiStagione />
                <Invia icona="salva">Crea</Invia>
              </FormAzione>
            </BottoneModale>
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Statistica
          etichetta="Stagione in corso"
          valore={corrente?.nome ?? 'Nessuna'}
          dettaglio={
            corrente ? `${fmtDate(corrente.inizio)} - ${fmtDate(corrente.fine)}` : undefined
          }
          tono={corrente ? 'ok' : 'warn'}
        />
        <Statistica etichetta="Atleti" valore={atleti} dettaglio="in squadra adesso" tono="ok" />
        <Statistica
          etichetta="Da riconfermare"
          valore={daRiconfermare}
          dettaglio="aspettano il reinvito"
          tono={daRiconfermare > 0 ? 'warn' : 'neutro'}
        />
        <Statistica
          etichetta="Anni da chiudere"
          valore={daChiudere}
          dettaglio="finiti ma ancora aperti"
          tono={daChiudere > 0 ? 'warn' : 'ok'}
        />
      </div>

      {stagioni.length === 0 ? (
        <Vuoto testo="Nessuna stagione registrata. Creane una per cominciare." />
      ) : (
        <Elenco
          cards={stagioni.map((s) => {
            const stato = statoStagione(s, ora);
            return (
              <CardRiga
                key={s.id}
                card
                titolo={
                  <Link href={`/admin/stagioni/${s.id}`} className="hover:text-nvg">
                    {s.nome}
                  </Link>
                }
                sottotitolo={
                  <>
                    <span className="num block">
                      {fmtDate(s.inizio)} - {fmtDate(s.fine)}
                    </span>
                    <span className="block">
                      {s._count.memberships} in rosa &middot; {s._count.figtCards} tessere
                      &middot; {s._count.eventi} attivit&agrave;
                    </span>
                  </>
                }
                elimina={<EliminaStagione stagione={s} />}
                azioni={<Azioni stagione={s} operatori={operatori} />}
              >
                <Badge tono={stato.tono}>{stato.testo}</Badge>
              </CardRiga>
            );
          })}
          tabella={
            <table className="tabella">
              <thead>
                <tr>
                  <th>Stagione</th>
                  <th>Periodo</th>
                  <th>Rosa</th>
                  <th>Tessere</th>
                  <th>Attivit&agrave;</th>
                  <th>Stato</th>
                  <th>Azioni</th>
                </tr>
              </thead>
              <tbody>
                {stagioni.map((s) => {
                  const stato = statoStagione(s, ora);
                  return (
                    <tr key={s.id} className={s.chiusa ? 'opacity-60' : ''}>
                      <td>
                        <Link
                          href={`/admin/stagioni/${s.id}`}
                          className="font-medium hover:text-nvg"
                        >
                          {s.nome}
                        </Link>
                      </td>
                      <td className="num whitespace-nowrap text-muted">
                        {fmtDate(s.inizio)} - {fmtDate(s.fine)}
                      </td>
                      <td className="num text-muted">{s._count.memberships}</td>
                      <td className="num text-muted">{s._count.figtCards}</td>
                      <td className="num text-muted">{s._count.eventi}</td>
                      <td>
                        <Badge tono={stato.tono}>{stato.testo}</Badge>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-2">
                          <Azioni stagione={s} operatori={operatori} />
                          <EliminaStagione stagione={s} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          }
        />
      )}
    </>
  );
}

function Azioni({ stagione, operatori }: { stagione: Stagione; operatori: Operatore[] }) {
  return (
    <>
      {stagione.corrente && (
        <span className="w-full text-right text-[11px] text-muted">
          In corso: per chiuderla apri prima la prossima.
        </span>
      )}
      {!stagione.corrente && (
        <BottoneModale
          etichetta="Apri"
          icona="rilascia"
          titolo={`Apri la stagione ${stagione.nome}`}
          // il gesto che conta va per ultimo, a destra, anche quando i pulsanti vanno a capo
          className="btn-primary btn-sm order-last"
        >
          <FormAzione azione={apriStagione}>
            <input type="hidden" name="id" value={stagione.id} />
            <p className="mb-4 text-sm text-muted">
              {stagione.nome} diventa la stagione in corso: iscrizioni, tessere e nuove
              attivit&agrave; nasceranno dentro di lei.
            </p>
            <label className="mb-4 flex min-w-0 items-start gap-2 rounded-md border border-warn/40 bg-warn/10 p-3 text-sm">
              <input
                type="checkbox"
                name="azzera"
                value="1"
                defaultChecked
                className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
              />
              <span className="min-w-0 text-warn">
                Azzera la rosa
                <span className="block text-[11px]">
                  Chi &egrave; in squadra passa in &ldquo;da riconfermare&rdquo; e rientra solo con
                  una nuova richiesta di reiscrizione; chi si &egrave; gi&agrave; reiscritto per{' '}
                  {stagione.nome} resta in squadra. &Egrave; il modo normale di ricominciare
                  l&rsquo;anno: togli la spunta solo se stai correggendo un errore.
                </span>
              </span>
            </label>
            <Invia icona="rilascia">Apri la stagione</Invia>
          </FormAzione>
        </BottoneModale>
      )}

      {/* la rosa dell'anno in corso si compone da sola con le iscrizioni: si
          ricostruisce a mano solo quella degli anni passati */}
      {!stagione.corrente && (
        <BottoneModale
          etichetta="Ricostruisci la rosa"
          icona="operatori"
          titolo={`Chi c'era nella stagione ${stagione.nome}`}
          className="btn-ghost btn-sm"
          larga
        >
          <RosaStorica stagioneId={stagione.id} nome={stagione.nome} operatori={operatori} />
        </BottoneModale>
      )}

      {!stagione.corrente && (
        <AzioneBottone
          azione={chiudiStagione}
          valori={{ id: stagione.id }}
          conferma={
            stagione.chiusa
              ? `Riaprire ${stagione.nome}? Torna in vista in tutte le pagine.`
              : `Chiudere e archiviare ${stagione.nome}? Attività, quote saldate, movimenti di cassa e tariffe del periodo spariscono dalle pagine e si ritrovano nell’archivio: non si cancella niente, e i saldi delle casse restano. Le quote ancora aperte restano in vista. Chi è iscritto solo a questa stagione non potrà più segnarsi alle attività: le disponibilità già date si nascondono finché non completa la nuova iscrizione.`
          }
          icona={stagione.chiusa ? 'rilascia' : 'concludi'}
          className="btn-ghost btn-sm"
        >
          {stagione.chiusa ? 'Riapri' : 'Chiudi'}
        </AzioneBottone>
      )}

      <BottoneModale
        etichetta="Modifica"
        icona="modifica"
        titolo={`Modifica ${stagione.nome}`}
        className="btn-ghost btn-sm"
      >
        <FormAzione azione={salvaStagione}>
          <input type="hidden" name="id" value={stagione.id} />
          <CampiStagione stagione={stagione} />
          <Invia icona="salva">Salva</Invia>
        </FormAzione>
      </BottoneModale>

    </>
  );
}

/**
 * Il cestino di una stagione. Quella in corso non ce l'ha: si chiude aprendone
 * un'altra, non buttandola via.
 */
function EliminaStagione({ stagione }: { stagione: Stagione }) {
  if (stagione.corrente) return null;
  return (
    <BottoneElimina
      azione={eliminaStagione}
      valori={{ id: stagione.id }}
      conferma={`Eliminare la stagione ${stagione.nome}? Se ha iscrizioni o attivita verra solo chiusa.`}
      etichetta={`Elimina la stagione ${stagione.nome}`}
    />
  );
}

function CampiStagione({ stagione }: { stagione?: Stagione }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Campo label="Nome *">
        <input
          name="nome"
          required
          defaultValue={stagione?.nome}
          className="input"
          placeholder="es. 2026/2027"
        />
      </Campo>
      <Campo label="Inizio *">
        <input
          type="date"
          name="inizio"
          required
          defaultValue={inputDate(stagione?.inizio)}
          className="input"
        />
      </Campo>
      <Campo label="Fine *">
        <input
          type="date"
          name="fine"
          required
          defaultValue={inputDate(stagione?.fine)}
          className="input"
        />
      </Campo>
      <Campo label="Note" span>
        <textarea name="note" rows={2} defaultValue={stagione?.note ?? ''} className="input" />
      </Campo>
    </div>
  );
}
