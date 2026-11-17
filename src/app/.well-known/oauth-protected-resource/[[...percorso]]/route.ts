import { NextResponse } from 'next/server';
import { CORS, risorsaMcp } from '@/lib/oidc';

export const dynamic = 'force-dynamic';

/**
 * La porta degli assistenti come risorsa protetta (RFC 9728): dice a Claude
 * dove chiedere il permesso per entrare in /api/mcp. Risponde anche con il
 * percorso in coda (/.well-known/oauth-protected-resource/api/mcp), che è
 * l'altro modo in cui i client la cercano.
 */
export function GET() {
  return NextResponse.json(risorsaMcp(), {
    headers: { ...CORS, 'Cache-Control': 'public, max-age=3600' },
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
