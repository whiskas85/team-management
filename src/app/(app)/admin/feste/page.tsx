import { requirePermesso } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { Badge, Campo, Intestazione, Vuoto } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { BottoneModale } from '@/components/Modale';
import { Invia } from '@/components/Bottone';
import { PiedeFinestra } from '@/components/PiedeFinestra';
import { AzioneBottone } from '@/components/AzioneBottone';
import { BottoneElimina } from '@/components/CardRiga';
import { ProvaEffetto } from '@/components/EffettiFesta';
import { accendiEffetto, eliminaEffetto, salvaEffetto } from '@/actions/feste';
import {
  CHIAVI_EFFETTO,
  DURATA_MAX,
  DURATA_MIN,
  TIPI_EFFETTO,
  effettoDiOggi,
  giornoIso,
  logoFesta,
  nelPeriodo,
  type TipoEffetto,
} from '@/lib/feste';

type Effetto = Awaited<ReturnType<typeof prisma.effettoFesta.findMany>>[number];

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
/** «8 dic», o «8 dic 2026» quando l'anno conta. */
function giornoBreve(d: Date, anno: boolean) {
  const [y, m, g] = giornoIso(d).split('-').map(Number);
  return `${g} ${MESI[m - 1]}${anno ? ` ${y}` : ''}`;
}
function periodo(e: Effetto) {
  const dal = giornoBreve(e.dal, !e.ogniAnno);
  const al = giornoBreve(e.al, !e.ogniAnno);
  return `${dal === al ? dal : `dal ${dal} al ${al}`}${e.ogniAnno ? ' · ogni anno' : ''}`;
}

export default async function FestePage() {
  await requirePermesso('squadra.feste');
  const [effetti, oggi] = await Promise.all([
    prisma.effettoFesta.findMany({ orderBy: [{ attivo: 'desc' }, { dal: 'asc' }] }),
    effettoDiOggi(),
  ]);
  const accesi = effetti.filter((e) => e.attivo).length;

  return (
    <>
      <Intestazione
        titolo="Effetti delle feste"
        sottotitolo="Qualche secondo di festa a ogni apertura dell’app"
        descrizione="Nel periodo scelto, chi apre il gestionale vede per pochi secondi la neve, i fuochi o le uova, e al posto del logo della squadra quello delle feste, se l’hai caricato. Un effetto alla volta: se due periodi si sovrappongono vale il più corto."
      />

      <div className="card">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="titolo-sezione">Gli effetti</p>
            <p className="mt-1 text-xs text-muted">
              {effetti.length === 0
                ? 'Nessun effetto ancora.'
                : `${effetti.length} ${effetti.length === 1 ? 'effetto' : 'effetti'}, ${accesi} ${
                    accesi === 1 ? 'acceso' : 'accesi'
                  }${oggi ? ` · oggi: ${oggi.nome}` : ' · oggi nessuno'}`}
            </p>
          </div>
          <BottoneModale
            etichetta="Aggiungi"
            icona="aggiungi"
            titolo="Nuovo effetto"
            className="btn-primary btn-sm"
          >
            <FormEffetto />
          </BottoneModale>
        </div>

        {effetti.length === 0 ? (
          <Vuoto testo="Aggiungine uno: Natale con la neve, Capodanno con i fuochi…" />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {effetti.map((e) => {
              const tipo = TIPI_EFFETTO[e.tipo as TipoEffetto];
              const adesso = e.attivo && oggi?.id === e.id;
              return (
                <li key={e.id} className="py-3">
                  <div className="flex items-center gap-3">
                    {e.logoPath ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoFesta(e)}
                        alt=""
                        className="h-10 w-10 shrink-0 rounded-full border border-line object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface2 text-lg">
                        {SIMBOLO[e.tipo as TipoEffetto] ?? '✨'}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {e.nome}
                        {adesso ? (
                          <Badge tono="ok">in corso</Badge>
                        ) : e.attivo ? (
                          <Badge tono="info">acceso</Badge>
                        ) : (
                          <Badge>spento</Badge>
                        )}
                      </p>
                      <p className="text-xs text-muted">
                        {tipo?.nome ?? e.tipo} · {e.durata} secondi · {periodo(e)}
                        {e.attivo &&
                          !adesso &&
                          nelPeriodo(e) &&
                          ' · nel periodo, ma ne vale un altro'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    <ProvaEffetto tipo={e.tipo} durata={e.durata} />
                    <BottoneElimina
                      azione={eliminaEffetto}
                      valori={{ id: e.id }}
                      conferma={`Eliminare «${e.nome}»?`}
                      etichetta={`Elimina «${e.nome}»`}
                      piccolo
                    />
                    <BottoneModale
                      etichetta="Modifica"
                      icona="modifica"
                      titolo={`Modifica «${e.nome}»`}
                      className="btn-ghost btn-sm"
                    >
                      <FormEffetto e={e} />
                    </BottoneModale>
                    <AzioneBottone
                      azione={accendiEffetto}
                      valori={{ id: e.id, attivo: e.attivo ? '0' : '1' }}
                      className={e.attivo ? 'btn-ghost btn-sm' : 'btn-primary btn-sm'}
                    >
                      {e.attivo ? 'Spegni' : 'Accendi'}
                    </AzioneBottone>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}

const SIMBOLO: Record<TipoEffetto, string> = {
  NEVE: '❄️',
  FUOCHI: '🎆',
  UOVA: '🥚',
  CORIANDOLI: '🎉',
  CUORI: '❤️',
  ZUCCHE: '🎃',
  BEFANA: '🧹',
  TRICOLORE: '🇮🇹',
  ESTATE: '🍉',
};

function FormEffetto({ e }: { e?: Effetto }) {
  return (
    <FormAzione azione={salvaEffetto}>
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Campo label="Nome">
          <input
            name="nome"
            defaultValue={e?.nome}
            className="input"
            placeholder="Natale"
            required
          />
        </Campo>
        <Campo label="Effetto">
          <select name="tipo" defaultValue={e?.tipo ?? 'NEVE'} className="input">
            {CHIAVI_EFFETTO.map((k) => (
              <option key={k} value={k}>
                {SIMBOLO[k]} {TIPI_EFFETTO[k].nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Dal">
          <input
            name="dal"
            type="date"
            defaultValue={e ? giornoIso(e.dal) : ''}
            className="input"
            required
          />
        </Campo>
        <Campo label="Al (compreso)">
          <input
            name="al"
            type="date"
            defaultValue={e ? giornoIso(e.al) : ''}
            className="input"
            required
          />
        </Campo>
        <Campo label="Durata">
          <select name="durata" defaultValue={String(e?.durata ?? 4)} className="input">
            {Array.from({ length: DURATA_MAX - DURATA_MIN + 1 }, (_, i) => DURATA_MIN + i).map(
              (s) => (
                <option key={s} value={s}>
                  {s} secondi
                </option>
              ),
            )}
          </select>
        </Campo>
      </div>
      <div className="space-y-2 text-sm">
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            name="ogniAnno"
            defaultChecked={e?.ogniAnno ?? true}
            className="mt-1"
          />
          <span>
            Ogni anno
            <span className="block text-xs text-muted">
              Conta solo giorno e mese: torna da sé l’anno dopo. Per le feste che cambiano data
              (Pasqua, Carnevale) lascialo spento e cambia le date ogni anno.
            </span>
          </span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="attivo" defaultChecked={e?.attivo ?? true} /> Acceso
        </label>
      </div>
      <div>
        <p className="titolo-sezione">Logo delle feste</p>
        <p className="mt-1 text-xs text-muted">
          Facoltativo: nel periodo prende il posto del logo della squadra in cima all’app. Quadrato,
          meglio PNG con lo sfondo trasparente.
        </p>
        {e?.logoPath && (
          <div className="mt-2 flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoFesta(e)}
              alt=""
              className="h-12 w-12 rounded-full border border-line object-cover"
            />
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" name="togliLogo" /> Toglilo
            </label>
          </div>
        )}
        <div className="mt-2">
          <Campo label={e?.logoPath ? 'Sostituiscilo con' : 'Carica il logo'}>
            <input
              type="file"
              name="logo"
              accept=".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif"
              className="input"
            />
          </Campo>
        </div>
      </div>
      <PiedeFinestra>
        <Invia icona="salva">{e ? 'Salva' : 'Aggiungi'}</Invia>
      </PiedeFinestra>
    </FormAzione>
  );
}
