import React, { useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * Shared full-screen photo viewer: swipe left/right (RTL-natural: left = next),
 * التالي/رجوع buttons, LTR counter, tap outside to close.
 * touchAction pan-y keeps vertical scroll and the browser edge-swipe safe.
 */
export const SwipeLightbox: React.FC<{ photos: string[]; index: number; onIndex: (i: number) => void; onClose: () => void; z?: string }> = ({ photos, index, onIndex, onClose, z = 'z-[90]' }) => {
  const touchX = useRef<number | null>(null);
  const cur = photos[index];
  if (!cur) return null;
  const prev = () => onIndex(Math.max(0, index - 1));
  const next = () => onIndex(Math.min(photos.length - 1, index + 1));
  // Portal to body: a transformed/filtered ancestor would trap fixed positioning.
  return createPortal(
    <div
      className={`fixed inset-0 ${z} bg-black/90 flex flex-col items-center justify-center p-4`}
      style={{ touchAction: 'pan-y' }}
      onClick={onClose}
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const x0 = touchX.current;
        touchX.current = null;
        if (x0 === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? x0) - x0;
        if (Math.abs(dx) < 40) return;
        // RTL: swipe left = next photo, swipe right = previous
        if (dx < 0) next(); else prev();
      }}
    >
      <img src={cur} alt="" className="max-w-full max-h-[78vh] rounded-xl object-contain" onClick={(e) => e.stopPropagation()} />
      {photos.length > 1 && (
        <div className="flex items-center gap-3 mt-4" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            disabled={index === 0}
            onClick={prev}
            className="px-4 py-2 rounded-full text-sm font-bold text-white border border-white/40 disabled:opacity-30"
          >
            رجوع
          </button>
          <span className="text-white/80 text-sm tabular-nums" dir="ltr">{index + 1} / {photos.length}</span>
          <button
            type="button"
            disabled={index === photos.length - 1}
            onClick={next}
            className="px-4 py-2 rounded-full text-sm font-bold text-white border border-white/40 disabled:opacity-30"
          >
            التالي
          </button>
        </div>
      )}
    </div>,
    document.body
  );
};
