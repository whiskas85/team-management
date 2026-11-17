import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { CORS, nuovoClientId, nuovoSegreto, ritornoAssistente } from '@/lib/oidc';

export const dynamic = 'force-dynamic';

const errore = (codice: string, descrizione: string, status = 400) =>
  NextResponse.json({ error: codice, error_description: descrizione }, { status, headers: CORS });

/** Quanti assistenti al massimo si registrano in un'ora: oltre è qualcuno che bussa a vuoto. */
const TETTO_ORARIO = 60;

/**
 * Un assistente che si registra da sé (RFC 7591): Claude lo fa la prima volta
 * che si aggiunge il gestionale come connettore.
 *
 * È aperto a tutti, come vuole il protocollo, ma un'app nata così:
 * - fa **solo l'assistente** (ambito `mcp`), mai «Accedi con …»;
 * - torna solo agli indirizzi di Claude o al computer di chi si collega;
 * - per entrare ha comunque bisogno che una persona della squadra faccia
 *   l'accesso e dica di sì.
 * Quelle che nessuno ha mai autorizzato si buttano dopo un giorno.
 */
export async function POST(req: Request) {
  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return errore('invalid_client_metadata', 'Corpo JSON non leggibile.');
  }

  const ritorni = Array.isArray(corpo.redirect_uris)
    ? [...new Set(corpo.redirect_uris.filter((u): u is string => typeof u === 'string'))]
    : [];
  if (ritorni.length === 0 || ritorni.length > 10) {
    return errore('invalid_redirect_uri', 'Servono da 1 a 10 redirect_uris.');
  }
  const sbagliato = ritorni.find((u) => !ritornoAssistente(u));
  if (sbagliato) {
    return errore(
      'invalid_redirect_uri',
      `«${sbagliato}» non è un indirizzo di ritorno ammesso per un assistente.`,
    );
  }

  const metodo =
    typeof corpo.token_endpoint_auth_method === 'string'
      ? corpo.token_endpoint_auth_method
      : 'none';
  if (!['none', 'client_secret_post', 'client_secret_basic'].includes(metodo)) {
    return errore('invalid_client_metadata', 'token_endpoint_auth_method non supportato.');
  }

  // pulizia: gli assistenti registrati e mai autorizzati da nessuno
  await prisma.appCollegata
    .deleteMany({
      where: {
        assistente: true,
        createdAt: { lt: new Date(Date.now() - 86400_000) },
        consensi: { none: {} },
      },
    })
    .catch(() => null);
  const ultimaOra = await prisma.appCollegata.count({
    where: { assistente: true, createdAt: { gt: new Date(Date.now() - 3600_000) } },
  });
  if (ultimaOra >= TETTO_ORARIO) {
    return errore('temporarily_unavailable', 'Troppe registrazioni: riprova più tardi.', 429);
  }

  const nome =
    (typeof corpo.client_name === 'string' && corpo.client_name.trim().slice(0, 80)) ||
    'Assistente';
  const s = metodo === 'none' ? null : await nuovoSegreto();
  const clientId = nuovoClientId();
  const app = await prisma.appCollegata.create({
    data: {
      nome,
      clientId,
      segretoHash: s?.hash ?? null,
      redirectUris: ritorni,
      assistente: true,
    },
  });

  return NextResponse.json(
    {
      client_id: clientId,
      ...(s ? { client_secret: s.segreto, client_secret_expires_at: 0 } : {}),
      client_id_issued_at: Math.floor(app.createdAt.getTime() / 1000),
      client_name: nome,
      redirect_uris: ritorni,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: metodo,
      scope: 'mcp',
    },
    { status: 201, headers: { ...CORS, 'Cache-Control': 'no-store' } },
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
