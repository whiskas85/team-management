import Link from 'next/link';
import { prisma } from '@/lib/db';
import {
  ETICHETTA_TAPPA,
  avanzamento,
  includePratica,
  messaggioFine,
  verificaPratica,
} from '@/lib/rinnovi';
import { Markdown } from './Markdown';
import { fmtEuro } from '@/lib/format';
import { FormAzione } from './Form';
import { Invia } from './Bottone';
import { BottoneModale } from './Modale';
import { PiedeFinestra } from './PiedeFinestra';
import { Campo } from './ui';
import { accettaPratica, chiudiRiquadroPratica, rifiutaPratica } from '@/actions/rinnovi';

/**
 * Il riquadro d'oro: l'iscrizione dell'anno, in cima alla pagina iniziale.
 *
 * Arrivata, chiede di accettarla o rifiutarla; accettata, resta lì e porta
 * sempre al passo a cui si è arrivati; completata, dice «sei in squadra» con
 * un «Ok», e premuto quello sparisce.
 */
export async function RiquadroIscrizione({ userId }: { userId: string }) {
  let pr = await prisma.praticaIscrizione.findFirst({
    where: {
      userId,
      OR: [
        { stato: { in: ['INVIATA', 'ACCETTATA'] } },
        // completata: resta col suo «Ok» finché non lo si preme
        { stato: 'COMPLETATA', vistaIl: null },
      ],
    },
    orderBy: { inviataIl: 'desc' },
    include: includePratica,
  });
  if (!pr) return null;
  // la quota confermata dalla cassa la chiude da sola: allora si festeggia
  if (avanzamento(pr).completabile && (await verificaPratica(pr.id)))
    pr = await prisma.praticaIscrizione.findUnique({
      where: { id: pr.id },
      include: includePratica,
    });
  if (!pr) return null;
  const a = avanzamento(pr);
  const titolo = `${pr.modello.tipo === 'ISCRIZIONE' ? 'Iscrizione' : 'Reiscrizione'} ${pr.stagione.nome}`;

  return (
    <section className="lingotto mb-6" aria-label={titolo}>
      <div className="lingotto-luce" aria-hidden />
      <div className="relative">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5b4300]">
          {pr.modello.nome}
        </p>
        <h2 className="mt-1 text-xl font-bold text-[#2b1f00]">{titolo}</h2>
        {pr.modello.descrizione && (
          <p className="mt-1 text-sm text-[#3d2c00]">{pr.modello.descrizione}</p>
        )}

        {pr.stato === 'COMPLETATA' ? (
          <>
            <div className="mt-1 text-[#3d2c00]">
              <Markdown testo={await messaggioFine(pr)} />
            </div>
            <div className="mt-4 flex justify-end">
              <FormAzione azione={chiudiRiquadroPratica} className="contents">
                <input type="hidden" name="id" value={pr.id} />
                <Invia icona="approva" className="btn lingotto-btn">
                  Ok
                </Invia>
              </FormAzione>
            </div>
          </>
        ) : pr.stato === 'INVIATA' ? (
          <>
            <p className="mt-2 text-sm text-[#3d2c00]">
              Ti aspettiamo in squadra anche quest’anno: accetta e completala in pochi passi
              {a.quota > 0 ? ` (quota ${fmtEuro(a.quota)})` : ''}.
            </p>
            {/* i pulsanti a destra, «Accetta» per ultimo */}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Rifiuta id={pr.id} />
              {/* col merchandising da scegliere, si accetta dalla pratica, dove si spunta */}
              {(await prisma.articoloModello.count({ where: { modelloId: pr.modelloId } })) > 0 ? (
                <Link href={`/iscrizione/${pr.id}`} className="btn lingotto-btn">
                  Apri e accetta →
                </Link>
              ) : (
                <FormAzione azione={accettaPratica} className="contents">
                  <input type="hidden" name="id" value={pr.id} />
                  <Invia icona="approva" className="btn lingotto-btn">
                    Accetta l’iscrizione
                  </Invia>
                </FormAzione>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2b1f00]/20">
              <div
                className="h-full rounded-full bg-[#2b1f00]/80"
                style={{ width: `${a.percento}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-[#3d2c00]">
              {a.percento}% · ora: <strong>{ETICHETTA_TAPPA[a.tappa]}</strong>
              {a.tappa === 'pagamento' && a.dichiarato && ' (in attesa della conferma della cassa)'}
            </p>
            <div className="mt-4 flex justify-end">
              <Link href={`/iscrizione/${pr.id}`} className="btn lingotto-btn">
                Continua →
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/** Rifiutare, con un perché facoltativo: chi gestisce lo legge. */
export function Rifiuta({
  id,
  className = 'btn lingotto-btn-ghost',
}: {
  id: string;
  className?: string;
}) {
  return (
    <BottoneModale
      etichetta="Rifiuta"
      icona="rifiuta"
      titolo="Rifiuti l’iscrizione?"
      className={className}
    >
      <FormAzione azione={rifiutaPratica}>
        <input type="hidden" name="id" value={id} />
        <p className="text-sm text-muted">
          Chi gestisce le iscrizioni lo saprà. Se cambi idea, chiediglielo: te la rimanda.
        </p>
        <Campo label="Vuoi dire perché? (facoltativo)">
          <input
            name="motivo"
            className="input"
            placeholder="es. quest’anno non riesco a giocare"
          />
        </Campo>
        <PiedeFinestra>
          <Invia icona="rifiuta" className="btn-danger">
            Rifiuta l’iscrizione
          </Invia>
        </PiedeFinestra>
      </FormAzione>
    </BottoneModale>
  );
}
