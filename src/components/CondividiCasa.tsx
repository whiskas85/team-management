import Link from 'next/link';
import { condividiCasa } from '@/actions/macchine';
import { AzioneBottone } from './AzioneBottone';

/**
 * Il riquadro per chi chiede o ha un passaggio e non ha detto «chi mi porta
 * può sapere dove abito»: senza, chi guida non vede la sua casa e non sa di
 * quanto si allunga passarci. Un tocco accende il consenso, lo stesso del
 * profilo; senza indirizzo nel profilo si va a scriverlo.
 */
export function CondividiCasa({
  haCasa,
  eventId,
  chi = 'Chi ti dà un passaggio',
}: {
  haCasa: boolean;
  eventId?: string;
  chi?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2.5 text-sm">
      <span className="min-w-0 basis-full sm:basis-0 sm:flex-1">
        <strong>Non condividi la posizione di casa.</strong>
        <span className="block text-xs text-muted">
          {chi} non vede dove abiti, e non sa di quanto si allunga il viaggio passando da te.
        </span>
      </span>
      {haCasa ? (
        <AzioneBottone
          azione={condividiCasa}
          valori={eventId ? { eventId } : {}}
          icona="naviga"
          className="btn-primary btn-sm ml-auto"
        >
          Condividi la posizione di casa
        </AzioneBottone>
      ) : (
        <Link href="/profilo" className="btn-primary btn-sm ml-auto">
          Scrivi l’indirizzo nel profilo
        </Link>
      )}
    </div>
  );
}
