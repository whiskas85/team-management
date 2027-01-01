'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

/** Dice al server che questi avvisi sono stati letti; sopravvive al cambio pagina. */
export function segnaLette(ids: string[]) {
  return fetch('/api/notifiche', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ids }),
    keepalive: true,
  }).catch(() => null);
}

/**
 * Aprendo la pagina di cui parla un avviso, l'avviso è letto: che ci si arrivi
 * dalla campanella, dalla notifica sul telefono o per conto proprio.
 */
export function SegnaNotifiche({ aperte }: { aperte: { id: string; url: string }[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const ids = aperte
    .filter((n) => n.url.split(/[?#]/)[0] === pathname)
    .map((n) => n.id)
    .join(',');

  useEffect(() => {
    if (!ids) return;
    void segnaLette(ids.split(',')).then((r) => {
      if (r?.ok) router.refresh();
    });
  }, [ids, router]);

  return null;
}
