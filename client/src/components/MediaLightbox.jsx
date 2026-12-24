import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function MediaLightbox({ media, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!media) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
        aria-label="Close preview"
      >
        <X className="w-6 h-6" />
      </button>
      <div
        className="max-w-5xl max-h-[90vh] w-full flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {media.type === 'video' ? (
          <video
            src={media.url}
            controls
            autoPlay
            className="max-h-[85vh] max-w-full rounded-xl shadow-2xl"
          />
        ) : (
          <img
            src={media.url}
            alt="Full media view"
            className="max-h-[85vh] max-w-full rounded-xl object-contain shadow-2xl"
          />
        )}
      </div>
    </div>
  );
}
