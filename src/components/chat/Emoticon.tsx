'use client';

import { useState } from 'react';
import { Icona } from '../Icona';

const GRUPPI: [string, string][] = [
  ['Faccine', '😀 😁 😂 🤣 😊 😇 🙂 😉 😍 😘 😋 😜 🤪 😎 🤓 🥳 😏 😒 😔 😢 😭 😤 😡 🤬 😱 😨 😅 🤔 🤫 🤐 😴 🤢 🤯 🥶 🥵 😬 🙄 😮 🤠 💀'],
  ['Gesti', '👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🖐️ 🖖 👋 👏 🙌 🙏 🤝 💪 ✊ 👊 🤛 🤜 ✍️ 🫡 🤷 🤦 🙋 🙅 🙆 🏃 🚶 🧎 👀 🧠 🦾 🫶'],
  ['Squadra', '🎯 🔫 🪖 🎖️ 🏅 🏆 🥇 🛡️ ⚔️ 💣 🧨 💥 🔥 ⚡ 🔋 📻 🔦 🧭 🗺️ 🏕️ ⛺ 🌲 ⛰️ 🚩 🏁 🚙 🛻 🚗 ⛽ 🎒 🥾 🧤 🥽 🩹 🧰 🔧 📷 🎥 🚁 🐺'],
  ['Tavola e tempo', '🍕 🍔 🌭 🥪 🍝 🥩 🍖 🥗 🍟 🍫 🍰 🎂 🍪 🍎 🍌 ☕ 🍺 🍻 🍷 🥤 💧 ☀️ 🌤️ ⛅ 🌧️ ⛈️ 🌩️ ❄️ ☃️ 🌈 🌙 ⭐ 🌡️ 💨 🌫️ 🎄 🎃 🎁 🎉 🎊'],
  ['Simboli', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 💯 ✅ ❌ ❓ ❗ ⚠️ ⛔ 🚫 🆗 🆘 🔴 🟠 🟡 🟢 🔵 ⚫ ⚪ ⏰ ⏳ 📅 📍 📌 📎 🔒 🔑 🔔 🔕 💬 📣 💰 🇮🇹'],
];

/**
 * Le emoticon, al posto della tastiera: un gruppo alla volta, che ci sta tutto
 * — così qui dentro non c'è niente da scorrere.
 */
export function Emoticon({
  onScegli,
  onCancella,
  gif,
}: {
  onScegli: (e: string) => void;
  onCancella: () => void;
  /** Il pulsante delle GIF, se sono accese. */
  gif?: React.ReactNode;
}) {
  const [gruppo, setGruppo] = useState(0);
  // il tocco non deve togliere il cursore dalla casella
  const resta = (e: React.PointerEvent) => e.preventDefault();
  return (
    <div className="pt-2" role="group" aria-label="Emoticon">
      <div className="grid grid-cols-8 sm:grid-cols-10">
        {GRUPPI[gruppo][1].split(' ').map((e) => (
          <button
            key={e}
            type="button"
            onPointerDown={resta}
            onClick={() => onScegli(e)}
            className="flex h-10 items-center justify-center rounded-lg text-2xl hover:bg-surface2"
          >
            {e}
          </button>
        ))}
      </div>
      <div className="mt-1 flex items-center border-t border-line pt-1">
        {GRUPPI.map(([nome, lista], i) => (
          <button
            key={nome}
            type="button"
            onPointerDown={resta}
            onClick={() => setGruppo(i)}
            aria-label={nome}
            title={nome}
            aria-pressed={i === gruppo}
            className={`flex h-10 flex-1 items-center justify-center rounded-lg text-xl ${
              i === gruppo ? 'bg-nvg/15' : 'opacity-60 hover:opacity-100'
            }`}
          >
            {lista.split(' ')[0]}
          </button>
        ))}
        {gif}
        <button
          type="button"
          onPointerDown={resta}
          onClick={onCancella}
          aria-label="Cancella l’ultimo carattere"
          className="flex h-10 flex-1 items-center justify-center rounded-lg text-muted hover:text-ink"
        >
          <Icona nome="cancella" size={21} />
        </button>
      </div>
    </div>
  );
}
