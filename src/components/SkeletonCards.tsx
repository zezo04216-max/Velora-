import React from 'react';

/** Grey placeholder cards shown while the listings load. Same card shape as the real ones. */
export const SkeletonCards: React.FC<{ n?: number }> = ({ n = 3 }) => (
  <>
    {Array.from({ length: n }).map((_, i) => (
      <div key={i} aria-hidden="true" className="velora-card rounded-2xl overflow-hidden animate-pulse" data-testid="skeleton-card">
        <div className="h-52 bg-[#E8DCF3]/40" />
        <div className="p-5 space-y-3">
          <div className="h-3 w-1/3 rounded-full bg-[#E8DCF3]/50" />
          <div className="h-5 w-4/5 rounded-full bg-[#E8DCF3]/60" />
          <div className="h-3 w-full rounded-full bg-[#E8DCF3]/40" />
          <div className="h-3 w-2/3 rounded-full bg-[#E8DCF3]/40" />
          <div className="flex items-center justify-between pt-2">
            <div className="h-4 w-24 rounded-full bg-[#E8DCF3]/50" />
            <div className="h-9 w-28 rounded-xl bg-[#E8DCF3]/60" />
          </div>
        </div>
      </div>
    ))}
  </>
);
