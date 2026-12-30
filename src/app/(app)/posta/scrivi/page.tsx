import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';
import { peso } from '@/lib/allegati';
import { Campo, Intestazione } from '@/components/ui';
import { FormAzione } from '@/components/Form';
import { Invia } from '@/components/Bottone';
import { CampoFile } from '@/components/CampoFile';
import { Destinatari } from '@/components/Destinatari';
import { CorpoEmailNuova } from '@/components/CorpoEmailNuova';
import { mandaEmail } from '@/actions/caselle';
import { testoDaHtml } from '@/lib/email-corpo';
import { linkPosta } from '@/lib/posta-link';
import { leggiRubrica } from '@/lib/rubrica';
import { leggiMessaggio, mieCaselle } from '@/lib/posta-casella';

export const dynamic = 'force-dynamic';

const MB20 = 20 * 1024 * 1024;

/** Scrivere un'email: nuova, una risposta (con sotto quello a cui si risponde) o un inoltro. */
export default async function ScriviEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; f?: string; u?: string; modo?: string }>;
}) {
  const me = await requireUser();
  const q = await searchParams;
  const mie = me.vistoDa
    ? []
    : (await mieCaselle(me.id)).filter((x) => x.passwordCifrata);
  // si risponde solo da una casella che si legge; per scriverne una nuova basta poter mandare
  const casella = q.modo
    ? mie.find((x) => x.id === q.c && x.accesso.leggere)
    : (mie.find((x) => x.id === q.c) ?? mie[0]);
  if (!casella) redirect('/posta/account');
  const f = q.f || 'INBOX';
  const uid = Number(q.u);
  const [rubrica, m] = await Promise.all([
    leggiRubrica(),
    q.modo && Number.isInteger(uid) && uid > 0
      ? leggiMessaggio(casella, f, uid).catch(() => null)
      : null,
  ]);
  const inoltra = !!m && q.modo === 'inoltra';
  const risponde = !!m && !inoltra;

  // si risponde a chi l'ha scritta; se l'ho scritta io, a chi l'avevo mandata
  const mio = (e: string) => e === casella.email;
  let a: string[] = [];
  let cc: string[] = [];
  if (m && risponde) {
    const da = (m.rispondiA.length ? m.rispondiA : m.da).map((x) => x.email);
    a = da.some(mio) ? m.a.map((x) => x.email) : da;
    if (q.modo === 'tutti')
      cc = [...m.a, ...m.cc].map((x) => x.email).filter((e) => !mio(e) && !a.includes(e));
  }
  const prefisso = inoltra ? 'I: ' : 'R: ';
  const oggetto = m
    ? new RegExp(inoltra ? '^(i|fwd?|fw):' : '^(r|re):', 'i').test(m.oggetto)
      ? m.oggetto
      : prefisso + m.oggetto
    : '';
  const originale = m ? (m.testo || testoDaHtml(m.html ?? '')).trim().slice(0, 50_000) : '';
  const chi = m?.da.map((x) => x.nome || x.email).join(', ');
  const sotto = !m
    ? ''
    : (inoltra
        ? `\n\n---\nDa: ${m.da.map((x) => x.email).join(', ')}\nData: ${fmtDateTime(m.quando)}\nOggetto: ${m.oggetto}\n\n${originale}`
        : `\n\nIl ${fmtDateTime(m.quando)}, ${chi} ha scritto:\n${originale
            .split('\n')
            .map((r) => `> ${r}`)
            .join('\n')}`);
  const firma = casella.accesso.firma;
  const torna = m
    ? linkPosta('/messaggio', { c: casella.id, f, u: uid })
    : linkPosta('', { c: casella.id });

  return (
    <>
      <Intestazione
        titolo={inoltra ? 'Inoltra' : risponde ? 'Rispondi' : 'Nuova email'}
        sottotitolo={m ? `Da ${casella.email}` : undefined}
      />
      <div className="card">
        <FormAzione azione={mandaEmail}>
          <CorpoEmailNuova
            da={
              m
                ? null
                : mie.map((x) => ({
                    id: x.id,
                    nome: x.nomeMittente ? `${x.nomeMittente} · ${x.email}` : x.email,
                    firma: x.accesso.firma,
                  }))
            }
            scelto={casella.id}
            firma={firma}
            sotto={sotto}
          >
            <div>
              {m && (
                <>
                  <input type="hidden" name="c" value={casella.id} />
                  <input type="hidden" name="f" value={f} />
                  <input type="hidden" name="u" value={uid} />
                  <input type="hidden" name="modo" value={inoltra ? 'inoltra' : 'rispondi'} />
                </>
              )}
              <Destinatari name="a" etichetta="A *" iniziali={a} rubrica={rubrica} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Destinatari name="cc" etichetta="Cc" iniziali={cc} rubrica={rubrica} />
              <Destinatari name="ccn" etichetta="Ccn" rubrica={rubrica} />
            </div>
            <Campo label="Oggetto *">
              <input
                name="oggetto"
                required
                maxLength={300}
                defaultValue={oggetto}
                className="input"
              />
            </Campo>
          </CorpoEmailNuova>
          {inoltra && m.file.length > 0 && (
            <fieldset>
              <legend className="label">Allegati dell’originale</legend>
              <div className="space-y-1.5">
                {m.file.map((x) => (
                  <label key={x.parte} className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="originale"
                      value={x.parte}
                      defaultChecked
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--nvg)]"
                    />
                    <span className="min-w-0 break-all">
                      {x.nome} <span className="text-xs text-muted">{peso(x.byte)}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <CampoFile
            label="Allegati"
            multiple
            maxBytes={MB20}
            maxTotale={MB20}
            aiuto="Anche più di uno, 20 MB in tutto."
          />
          <div className="flex justify-end gap-2">
            <Link href={torna} prefetch={false} className="btn-ghost">
              Annulla
            </Link>
            <Invia icona="email">Manda</Invia>
          </div>
        </FormAzione>
      </div>
    </>
  );
}
