import { useEffect } from 'react';

/**
 * Cards fade out as they scroll up under the header and fade back in when you scroll back.
 * Uses IntersectionObserver (no per-frame scroll work) and a CSS transition.
 */
export const ScrollFade: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const headerH = Math.round(document.querySelector('header')?.getBoundingClientRect().height || 64);
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          const gone = !e.isIntersecting && e.boundingClientRect.bottom < headerH + 8;
          el.classList.toggle('sf-out', gone);
        }
      },
      { rootMargin: `-${headerH}px 0px 0px 0px`, threshold: 0 }
    );
    const scan = () => {
      document.querySelectorAll<HTMLElement>('.velora-card').forEach((el) => {
        if (seen.has(el) || el.parentElement?.closest('.velora-card')) return;
        seen.add(el);
        io.observe(el);
      });
    };
    scan();
    let t = 0;
    const mo = new MutationObserver(() => {
      if (t) return;
      t = window.setTimeout(() => {
        t = 0;
        scan();
      }, 400);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      if (t) clearTimeout(t);
    };
  }, []);
  return null;
};
