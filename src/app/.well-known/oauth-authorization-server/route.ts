import { NextResponse } from 'next/server';
import { CORS, configurazione } from '@/lib/oidc';

export const dynamic = 'force-dynamic';

/**
 * Le porte del gestionale come server di autorizzazione (RFC 8414): le stesse
 * di openid-configuration. Gli assistenti (Claude) cercano questo indirizzo,
 * le app «Accedi con …» l'altro.
 */
export function GET() {
  return NextResponse.json(configurazione(), {
    headers: { ...CORS, 'Cache-Control': 'public, max-age=3600' },
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
