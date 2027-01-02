import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth';
import { assicuraChat, chatta, creaGruppi, elencoChat, scriveInPrivato } from '@/lib/chat';
import { puo } from '@/lib/permessi';
import { vedeAttivitaSquadra } from '@/lib/domain';
import { temaPagina } from '@/lib/tema-server';
import { Chat } from '@/components/chat/Chat';
import { Intestazione, Vuoto } from '@/components/ui';

export const metadata: Metadata = { title: 'Chat' };
export const dynamic = 'force-dynamic';

/**
 * Tutto sta nel layout, non nella pagina: aprendo una chat l'indirizzo cambia
 * (`/chat/<id>`) e una pagina, al primo aggiornamento, si rimonterebbe da capo
 * — finestre chiuse, punto di lettura perso. Il layout resta. Quale chat è
 * aperta lo legge `Chat` dall'indirizzo.
 */
export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  if (!chatta(me))
    return (
      <>
        <Intestazione titolo="Chat" />
        <Vuoto testo="Le chat sono di chi le scrive: con «Vedi come» non si guardano." />
      </>
    );
  await assicuraChat(me);
  return (
    <>
      {/* sul telefono niente testata: lo spazio è delle chat, e dove si è lo dice il menu */}
      <h1 className="sr-only md:hidden">Chat</h1>
      <div className="hidden md:block">
        <Intestazione titolo="Chat" />
      </div>
      <Chat
        iniziale={await elencoChat(me)}
        privata={scriveInPrivato(me)}
        gruppi={creaGruppi(me)}
        app={(await temaPagina()).app}
        impostazioni={(vedeAttivitaSquadra(me.stato) && puo(me, 'chat.squadra')) || puo(me, 'chat.gif')}
      />
      {children}
    </>
  );
}
