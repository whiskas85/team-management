import { NextResponse, type NextRequest } from 'next/server';

/**
 * Scrive il metodo della richiesta in un'intestazione che le pagine possono
 * leggere: serve a «Vedi come» (lib/auth) per distinguere il guardare (GET)
 * dal fare (tutto il resto). Si sovrascrive sempre: chi la manda da fuori non
 * decide niente.
 */
export function middleware(req: NextRequest) {
  const intestazioni = new Headers(req.headers);
  intestazioni.set('x-zd-metodo', req.method);
  return NextResponse.next({ request: { headers: intestazioni } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icona-|sw.js|manifest).*)'],
};
