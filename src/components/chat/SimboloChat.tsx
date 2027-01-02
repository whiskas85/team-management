import Link from 'next/link';
import { Icona } from '../Icona';

/**
 * Il simbolo della chat su un'attività, uguale sulla card e nella sua scheda.
 * Apre la chat con il cursore già nella casella. Chi non la può leggere non lo
 * vede proprio: che ci sia una chat riservata non si dice.
 */
export function SimboloChat({ chat }: { chat: { id: string; nonLetti: number } }) {
  const scritta = chat.nonLetti ? `Chat, ${chat.nonLetti} da leggere` : 'Chat';
  return (
    <Link
      href={`/chat/${chat.id}?scrivi=1`}
      aria-label={scritta}
      title={scritta}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-nvg hover:border-nvgdim"
    >
      <Icona nome="chat" size={19} />
      {chat.nonLetti > 0 && (
        <span className="num absolute -right-2 -top-2 min-w-5 rounded-full bg-nvg px-1 text-center text-[11px] font-semibold leading-5 text-nvgink">
          {chat.nonLetti > 99 ? '99+' : chat.nonLetti}
        </span>
      )}
    </Link>
  );
}
