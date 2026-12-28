import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requirePermesso } from '@/lib/auth';
import { fmtDateTime } from '@/lib/format';
import { peso } from '@/lib/allegati';
import { Intestazione, Vuoto } from '@/components/ui';
import { Icona } from '@/components/Icona';
import { AzioneBottone } from '@/components/AzioneBottone';
import { BottoneElimina } from '@/components/CardRiga';
import { CorpoEmail } from '@/components/CorpoEmail';
import { SegnaEmailLetta } from '@/components/SegnaEmailLetta';
import { SpostaEmail } from '@/components/SpostaEmail';
import { eliminaEmail, segnaEmailNonLetta } from '@/actions/caselle';
import { linkPosta } from '@/lib/posta-link';
import { cartelle, leggiMessaggio, miaCasella, type Indirizzo } from '@/lib/posta-casella';

export const dynamic = 'force-dynamic';

const elenco = (v: Indirizzo[]) =>
  v.map((x) => (x.nome ? `${x.nome} <${x.email}>` : x.email)).join(', ');

export default async function EmailPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; f?: string; u?: string }>;
}) {
  const me = await requirePermesso('posta.usa');
  const q = await searchParams;
  const uid = Number(q.u);
  const casella = !me.vistoDa && q.c ? await miaCasella(me.id, q.c) : null;
  if (!casella || !Number.isInteger(uid) || uid < 1) redirect('/posta');
  const f = q.f || 'INBOX';

  const indietro = (
    <Link
      href={linkPosta('', { c: casella.id, f })}
      prefetch={false}
      className="mb-4 inline-block text-xs text-nvg hover:underline"
    >
      ← Torna alla posta
    </Link>
  );
  let m;
  let lista;
  try {
    [m, lista] = await Promise.all([leggiMessaggio(casella, f, uid), cartelle(casella)]);
  } catch (e) {
    return (
      <>
        {indietro}
        <Vuoto testo={e instanceof Error ? e.message : 'Il server di posta non risponde.'} />
      </>
    );
  }
  if (!m)
    return (
      <>
        {indietro}
        <Vuoto testo="Questa email non c’è più: è stata spostata o cancellata." />
      </>
    );

  const valori = { c: casella.id, f, u: String(uid) };
  const altri = [...m.a, ...m.cc].filter((x) => x.email !== casella.email);
  const nelCestino = lista.find((x) => x.path === f)?.uso === '\\Trash';
  const scrivi = (modo: string) => linkPosta('/scrivi', { ...valori, modo });

  return (
    <>
      {!m.letta && <SegnaEmailLetta c={casella.id} f={f} u={uid} />}
      {indietro}
      <Intestazione titolo={m.oggetto} />
      <div className="card">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className="break-words font-medium">{elenco(m.da) || 'Sconosciuto'}</p>
            <p className="mt-0.5 break-words text-xs text-muted">A: {elenco(m.a) || '—'}</p>
            {m.cc.length > 0 && (
              <p className="break-words text-xs text-muted">Cc: {elenco(m.cc)}</p>
            )}
            <p className="mt-0.5 text-xs text-muted">{fmtDateTime(m.quando)}</p>
          </div>
          <BottoneElimina
            azione={eliminaEmail}
            valori={valori}
            conferma={nelCestino ? 'Cancellarla per sempre?' : undefined}
            etichetta={nelCestino ? 'Cancella per sempre' : 'Sposta nel cestino'}
          />
        </div>

        {m.file.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {m.file.map((a) => (
              <li key={a.parte} className="max-w-full">
                <a
                  href={`/api/posta/allegato?${new URLSearchParams({ ...valori, p: a.parte })}`}
                  download
                  className="inline-flex max-w-full items-center gap-2 rounded-md border border-line bg-surface2 px-3 py-2 text-xs hover:border-nvgdim"
                >
                  <Icona nome="allegato" size={14} />
                  <span className="min-w-0 truncate">{a.nome}</span>
                  <span className="shrink-0 text-muted">{peso(a.byte)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4">
          {m.html ? (
            <CorpoEmail html={m.html} />
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm">
              {m.testo || <span className="text-muted">Email senza testo.</span>}
            </p>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-start justify-end gap-2 border-t border-line pt-4">
          <SpostaEmail valori={valori} cartelle={lista.filter((x) => x.path !== f)} />
          <AzioneBottone azione={segnaEmailNonLetta} valori={valori} className="btn-ghost">
            Non letta
          </AzioneBottone>
          <Link href={scrivi('inoltra')} prefetch={false} className="btn-ghost">
            Inoltra
          </Link>
          {altri.length > 0 && (
            <Link href={scrivi('tutti')} prefetch={false} className="btn-ghost">
              Rispondi a tutti
            </Link>
          )}
          <Link href={scrivi('rispondi')} prefetch={false} className="btn-primary">
            Rispondi
          </Link>
        </div>
      </div>
    </>
  );
}
