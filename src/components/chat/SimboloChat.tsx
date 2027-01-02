import Link from 'next/link';
import { Icona } from '../Icona';

/**
 * Il simbolo della chat su un'attività, uguale sulla card e nella sua scheda.
 * Chi non c'è ancora dentro arriva al riquadro che dice come si entra.
 */
export function SimboloChat({
  eventoId,
  chat,
}: {
  eventoId: string;
  chat: { id: string | null; nonLetti: number };
}) {
  const scritta = !chat.id ? 'Chat: come si entra' : chat.nonLetti ? `Chat, ${chat.nonLetti} da leggere` : 'Chat';
  return (
    <Link
      href={chat.id ? `/chat/${chat.id}` : `/calendario/${eventoId}#chat`}
      aria-label={scritta}
      title={scritta}
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface hover:border-nvgdim ${
        chat.id ? 'text-nvg' : 'text-muted'
      }`}
    >
      <Icona nome="commento" size={19} />
      {chat.nonLetti > 0 && (
        <span className="num absolute -right-2 -top-2 min-w-5 rounded-full bg-nvg px-1 text-center text-[11px] font-semibold leading-5 text-nvgink">
          {chat.nonLetti > 99 ? '99+' : chat.nonLetti}
        </span>
      )}
    </Link>
  );
}
