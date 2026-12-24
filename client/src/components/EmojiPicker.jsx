import { useState } from 'react';
import { Smile } from 'lucide-react';

const EMOJI_SETS = {
  Popular: ['😀', '😂', '🥰', '😍', '🔥', '❤️', '👍', '👏', '🎉', '✨', '🙌', '💯', '🤩', '😎', '🥳', '🫶'],
  Faces: ['😊', '😇', '🤣', '😉', '🤔', '😮', '😢', '😭', '🤯', '😴', '🤗', '😅', '😬', '🫡', '🙏', '👀'],
  Fun: ['🚀', '☕', '🍕', '🎵', '📸', '💻', '🌅', '🌈', '⭐', '⚡', '🏆', '💡', '🎮', '📚', '💬', '✅'],
};

export default function EmojiPicker({ onSelect, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('Popular');

  return (
    <div className="relative inline-block shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center justify-center p-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-amber-50 hover:text-amber-600 dark:text-slate-300 dark:hover:bg-amber-950/40 transition"
        aria-label="Add emoji"
        title="Add emoji"
      >
        <Smile className="w-4 h-4 text-amber-500" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            className={`fixed inset-x-3 bottom-20 mx-auto max-w-[290px] sm:mx-0 sm:max-w-none sm:absolute sm:inset-x-auto sm:bottom-full sm:mb-2 sm:w-64 z-50 card p-3 shadow-2xl space-y-2 ${
              align === 'right' ? 'sm:right-0' : 'sm:left-0'
            }`}
          >
            <div className="flex gap-1 border-b border-slate-100 dark:border-slate-800 pb-2">
              {Object.keys(EMOJI_SETS).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`flex-1 py-1 rounded-lg text-[11px] font-semibold transition ${
                    category === cat
                      ? 'bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400'
                      : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-1">
              {EMOJI_SETS[category].map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSelect(emoji);
                    setOpen(false);
                  }}
                  className="text-lg hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg p-1 transition hover:scale-110"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
