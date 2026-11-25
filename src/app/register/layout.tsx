import { redirect } from 'next/navigation';
import { inDemo } from '@/lib/ambiente';

// l'ambiente si legge a ogni richiesta, non al momento della build
export const dynamic = 'force-dynamic';

/**
 * Nel portale demo non ci si registra e non si recupera una password: si entra
 * coi personaggi dalla pagina di accesso (lib/demo.ts).
 */
export default function Layout({ children }: { children: React.ReactNode }) {
  if (inDemo) redirect('/login');
  return children;
}
