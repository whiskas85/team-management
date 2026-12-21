import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { puo } from '@/lib/permessi';
import { marchio } from '@/lib/mia-squadra';
import { logoDelGiorno, logoFesta } from '@/lib/feste';
import { PROMPT_IA, annoDelBiglietto, prossimaFesta, type CampoBiglietto } from '@/lib/biglietti';
import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { FormAzione, Fisarmonica } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { AzioneBottone } from '@/components/AzioneBottone';
import { BottoneElimina } from '@/components/CardRiga';
import {
  AnteprimaBiglietto,
  CopiaPrompt,
  PersonalizzaBiglietto,
  type DatiBiglietto,
} from '@/components/Biglietto';
import {
  accendiBiglietto,
  creaBiglietto,
  eliminaBiglietto,
  salvaBiglietto,
} from '@/actions/biglietti';

export default async function BigliettiPage() {
  const me = await requirePermesso((u) => puo(u, 'biglietti.usa') || puo(u, 'biglietti.gestisci'));
  const gestisce = puo(me, 'biglietti.gestisci');
  const [righe, { nome: squadra }, effetti] = await Promise.all([
    prisma.bigliettoAuguri.findMany({
      // chi li prepara vede anche gli spenti; gli altri solo quelli accesi
      where: gestisce ? {} : { attivo: true },
      orderBy: { creatoIl: 'desc' },
    }),
    marchio(),
    prisma.effettoFesta.findMany({ where: { logoPath: { not: null } } }),
  ]);
  // il logo della festa, se in «Effetti delle feste» ce n'è uno per quel giorno
  const logoDi = (r: (typeof righe)[number]) => {
    if (!r.giornoFesta || !r.meseFesta) return undefined;
    const d = prossimaFesta(r.giornoFesta, r.meseFesta);
    const due = (n: number) => String(n).padStart(2, '0');
    const giorno = `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
    const e = logoDelGiorno(effetti, giorno);
    return e ? logoFesta(e) : undefined;
  };
  // in fila dalla festa che arriva prima; quelli senza giorno in fondo
  const quando = (r: (typeof righe)[number]) =>
    r.giornoFesta && r.meseFesta ? prossimaFesta(r.giornoFesta, r.meseFesta).getTime() : Infinity;
  righe.sort((a, b) => quando(a) - quando(b));
  const biglietti = righe.map((r) => ({
    riga: r,
    dati: {
      id: r.id,
      nome: r.nome,
      larghezza: r.larghezza,
      altezza: r.altezza,
      campi: (r.campi as CampoBiglietto[]) ?? [],
      versione: r.aggiornatoIl.getTime(),
      anno: annoDelBiglietto(r),
      logo: logoDi(r),
    } satisfies DatiBiglietto,
  }));
  const accesi = righe.filter((r) => r.attivo).length;

  return (
    <>
      <Intestazione
        titolo="Biglietti di auguri"
        sottotitolo="Personalizzali e mandali su WhatsApp o Instagram"
        descrizione="Scegli un biglietto, scrivi la dedica se ne ha una («Buone feste Vittorio»), e scaricalo in JPEG o condividilo dal telefono."
      />

      <div className="card">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="titolo-sezione">I biglietti</p>
            <p className="mt-1 text-xs text-muted">
              {righe.length === 0
                ? 'Nessun biglietto ancora.'
                : gestisce
                  ? `${righe.length} ${righe.length === 1 ? 'biglietto' : 'biglietti'}, ${accesi} ${
                      accesi === 1 ? 'acceso' : 'accesi'
                    }: gli spenti li vedi solo tu`
                  : `${righe.length} ${righe.length === 1 ? 'biglietto' : 'biglietti'}`}
            </p>
          </div>
          {gestisce && (
            <BottoneModale
              etichetta="Aggiungi"
              icona="aggiungi"
              titolo="Nuovo biglietto"
              className="btn-primary btn-sm"
              larga
            >
              <FormAzione azione={creaBiglietto}>
                <Campo label="Nome">
                  <input name="nome" className="input" placeholder="Natale 2026" required />
                </Campo>
                <Campo label="Modello (file SVG)">
                  <input
                    type="file"
                    name="modello"
                    accept=".svg,image/svg+xml"
                    className="input"
                    required
                  />
                </Campo>
                <GuidaModello />
                <PiedeFinestra>
                  <Invia icona="carica">Carica</Invia>
                </PiedeFinestra>
              </FormAzione>
            </BottoneModale>
          )}
        </div>

        {biglietti.length === 0 ? (
          <Vuoto
            testo={
              gestisce
                ? 'Carica il primo modello con «Aggiungi»: dentro trovi come prepararlo, anche con un’IA.'
                : 'Ancora nessun biglietto: arriveranno per le feste.'
            }
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {biglietti.map(({ riga, dati }) => (
              <li
                key={riga.id}
                className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-3"
              >
                <AnteprimaBiglietto b={dati} squadra={squadra} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="min-w-0 truncate">{riga.nome}</span>
                    {dati.campi.length === 0 ? (
                      <Badge>generico</Badge>
                    ) : (
                      <Badge tono="info">personalizzabile</Badge>
                    )}
                    {gestisce && !riga.attivo && <Badge tono="warn">spento</Badge>}
                  </p>
                  {riga.giornoFesta && riga.meseFesta && (
                    <p className="mt-0.5 text-xs text-muted">
                      {prossimaFesta(riga.giornoFesta, riga.meseFesta).toLocaleDateString('it-IT', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                  {dati.campi.length > 0 && (
                    <p className="mt-0.5 truncate text-xs text-muted">
                      Da compilare:{' '}
                      {dati.campi
                        .map((c) => (c.facoltativo ? `${c.etichetta} (se vuoi)` : c.etichetta))
                        .join(', ')}
                    </p>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-end gap-2">
                  {gestisce && (
                    <>
                      <BottoneElimina
                        azione={eliminaBiglietto}
                        valori={{ id: riga.id }}
                        conferma={`Eliminare il biglietto «${riga.nome}»?`}
                        etichetta={`Elimina «${riga.nome}»`}
                        piccolo
                      />
                      <BottoneModale
                        etichetta="Modifica"
                        icona="modifica"
                        titolo={`Modifica «${riga.nome}»`}
                        className="btn-ghost btn-sm"
                        larga
                      >
                        <FormAzione azione={salvaBiglietto}>
                          <input type="hidden" name="id" value={riga.id} />
                          <Campo label="Nome">
                            <input
                              name="nome"
                              defaultValue={riga.nome}
                              className="input"
                              required
                            />
                          </Campo>
                          <Campo label="Giorno della festa (vale ogni anno)">
                            <input
                              name="festa"
                              type="date"
                              defaultValue={
                                riga.giornoFesta && riga.meseFesta
                                  ? `${new Date().getFullYear()}-${String(riga.meseFesta).padStart(2, '0')}-${String(riga.giornoFesta).padStart(2, '0')}`
                                  : ''
                              }
                              className="input"
                            />
                          </Campo>
                          <Campo label="Sostituisci il modello (facoltativo)">
                            <input
                              type="file"
                              name="modello"
                              accept=".svg,image/svg+xml"
                              className="input"
                            />
                          </Campo>
                          <GuidaModello />
                          <PiedeFinestra>
                            <Invia icona="salva">Salva</Invia>
                          </PiedeFinestra>
                        </FormAzione>
                      </BottoneModale>
                      <AzioneBottone
                        azione={accendiBiglietto}
                        valori={{ id: riga.id, attivo: riga.attivo ? '0' : '1' }}
                        className="btn-ghost btn-sm"
                      >
                        {riga.attivo ? 'Spegni' : 'Accendi'}
                      </AzioneBottone>
                    </>
                  )}
                  <BottoneModale
                    etichetta={dati.campi.length === 0 ? 'Scarica' : 'Personalizza'}
                    icona={dati.campi.length === 0 ? 'scarica' : 'modifica'}
                    titolo={riga.nome}
                    className="btn-primary btn-sm"
                    larga
                  >
                    <PersonalizzaBiglietto b={dati} squadra={squadra} />
                  </BottoneModale>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

/** Come si prepara un modello: le regole in breve e il prompt per l'IA. */
function GuidaModello() {
  return (
    <Fisarmonica titolo="Come preparare il modello">
      <div className="space-y-3 text-sm">
        <p>
          Il modello è un file <strong>SVG</strong> (testo, come l’HTML) largo di solito 1080 e alto
          1350 (post Instagram), 1920 (storie e stato WhatsApp) o 1080 (quadrato). Le parti che chi
          manda il biglietto può cambiare si scrivono fra doppie graffe:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          <li>
            <code className="text-ink">{'{{nome}}'}</code> diventa il campo «Nome»;
          </li>
          <li>
            <code className="text-ink">{'{{dedica=Buone feste a tutti}}'}</code> il campo «Dedica»
            col testo già scritto;
          </li>
          <li>
            <code className="text-ink">{'{{a_chi:A chi è dedicato}}'}</code> un campo con
            l’etichetta che scegli tu;
          </li>
          <li>
            <code className="text-ink">{'{{nome?:Nome della persona}}'}</code> un campo facoltativo:
            chi lo manda sceglie con un interruttore se metterlo. Un elemento con{' '}
            <code className="text-ink">data-se=&quot;nome&quot;</code> compare solo col nome, uno
            con <code className="text-ink">data-se-non=&quot;nome&quot;</code> solo senza;
          </li>
          <li>
            <code className="text-ink">{'{{logo}}'}</code>,{' '}
            <code className="text-ink">{'{{squadra}}'}</code> e{' '}
            <code className="text-ink">{'{{anno}}'}</code> li riempie l’app da sola.
          </li>
        </ul>
        <p className="text-muted">
          Senza segnaposto il biglietto è <strong className="text-ink">generico</strong>: si scarica
          così com’è. Il modo più semplice per farne uno: copia questo testo in un’intelligenza
          artificiale (Claude, ChatGPT, Gemini…), scrivi in fondo che biglietto vuoi, salva la
          risposta in un file <code className="text-ink">.svg</code> e caricalo qui. Nasce spento:
          provalo con «Personalizza» e poi accendilo.
        </p>
        <CopiaPrompt testo={PROMPT_IA} />
      </div>
    </Fisarmonica>
  );
}
