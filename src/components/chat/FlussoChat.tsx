'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icona } from '../Icona';
import { chiedi, useVivo } from './vivo';

/**
 * Il fumetto in alto, col numero delle chat da leggere. È anche quello che
 * tiene aperto il filo col server in ogni pagina: finché il gestionale è sullo
 * schermo si è «collegati», e il numero si muove da solo.
 */
export function FlussoChat({ iniziale }: { iniziale: number }) {
  const [n, setN] = useState(iniziale);
  const qui = usePathname().startsWith('/chat');
  useEffect(() => setN(iniziale), [iniziale]);

  const attesa = useRef<ReturnType<typeof setTimeout>>(undefined);
  const riconta = useCallback(() => {
    clearTimeout(attesa.current);
    attesa.current = setTimeout(() => {
      chiedi<{ n: number }>('/api/chat/conto')
        .then((d) => setN(d.n))
        .catch(() => null);
    }, 300);
  }, []);
  useEffect(() => () => clearTimeout(attesa.current), []);
  useVivo((e) => {
    if (e.tipo !== 'scrive' && e.tipo !== 'presenza') riconta();
  });

  return (
    <Link
      href="/chat"
      aria-label={n ? `Chat: ${n} da leggere` : 'Chat'}
      title="Chat"
      className={`relative block rounded-md p-1.5 hover:text-ink ${qui ? 'text-nvg' : 'text-muted'}`}
    >
      <Icona nome="commento" size={22} />
      {n > 0 && (
        <span className="num absolute -right-1 top-0 min-w-[15px] rounded-full bg-nvg px-1 text-center text-[9px] font-semibold leading-[15px] text-bg">
          {n > 99 ? '99+' : n}
        </span>
      )}
    </Link>
  );
}
