import React from 'react';
import { Aperture } from 'lucide-react';

/**
 * The site's own stock images that are venue photos. A photographer cover that points at one of
 * these is not the photographer's work, so it must never be shown as their portfolio cover.
 */
const VENUE_STOCK_COVERS = [
  '/src/assets/images/velora_venue_palace_1795424759214.jpg',
  '/src/assets/images/velora_venue_garden_1795424759691.jpg',
];

/** True when a photographer has no cover of their own (missing, or the site's venue stock photo). */
export function isGenericVenueCover(src?: string | null): boolean {
  const s = (src || '').trim();
  if (!s) return true;
  return VENUE_STOCK_COVERS.some((stock) => {
    const file = stock.split('/').pop() || '';
    return s === stock || (file.length > 0 && s.includes(file));
  });
}

/** Neutral VÉLORA-branded cover used instead of a wrong stock photo. No text, no claims. */
export const ProviderCoverPlaceholder: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`relative flex items-center justify-center overflow-hidden bg-[#120818] ${className}`}
    aria-hidden="true"
    data-testid="provider-cover-placeholder"
  >
    <div
      className="absolute inset-0"
      style={{
        background:
          'radial-gradient(120% 95% at 50% 0%, #3B2352 0%, #24172E 48%, #120818 100%)',
      }}
    />
    <div className="absolute inset-3 rounded-xl border border-[#C5A25D]/20" />
    <div className="relative flex flex-col items-center gap-2.5">
      <Aperture className="w-8 h-8 text-[#C5A25D]" strokeWidth={1.2} />
      <span className="font-display text-[11px] tracking-[0.45em] text-[#E8DCF3]/65">VÉLORA</span>
    </div>
  </div>
);
