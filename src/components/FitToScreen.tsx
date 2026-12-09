import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Scales its content down (never up) so the whole thing is visible in one phone screen,
 * without page scroll. Lays the content out at a wider width when scaled so it still fills the screen width.
 */
export const FitToScreen: React.FC<{ children: React.ReactNode; sidePad?: number; vPad?: number; chrome?: boolean }> = ({ children, sidePad = 0, vPad = 12, chrome = false }) => {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<{ s: number; w: number; h: number }>({ s: 1, w: 0, h: 0 });
  const busy = useRef(false);

  const measure = useCallback(() => {
    const el = innerRef.current;
    if (!el || busy.current) return;
    busy.current = true;
    const vw = outerRef.current?.clientWidth || document.documentElement.clientWidth || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    const W = Math.max(240, vw);
    const top = outerRef.current ? outerRef.current.getBoundingClientRect().top + window.scrollY : 0;
    let availH = Math.max(320, vh - top - vPad);
    if (chrome) {
      // in-app view: fit exactly the space between the sticky header and the bottom nav
      const hd = document.querySelector('header.sticky') as HTMLElement | null;
      const nv = document.querySelector('nav.fixed.bottom-0') as HTMLElement | null;
      const hH = hd ? hd.getBoundingClientRect().height : 0;
      const nH = nv && getComputedStyle(nv).display !== 'none' ? nv.getBoundingClientRect().height : 0;
      availH = Math.max(320, vh - hH - nH - vPad);
    }
    let s = 1;
    let layoutW = W;
    let h = 0;
    for (let i = 0; i < 3; i++) {
      el.style.width = `${layoutW}px`;
      h = el.offsetHeight;
      const ns = Math.min(1, availH / h);
      if (Math.abs(ns - s) < 0.003) { s = ns; break; }
      s = ns;
      layoutW = W / s;
    }
    setState((p) => (Math.abs(p.s - s) < 0.002 && p.w === Math.round(layoutW) && p.h === Math.round(h) ? p : { s, w: Math.round(layoutW), h: Math.round(h) }));
    busy.current = false;
  }, [sidePad, vPad, chrome]);

  useLayoutEffect(() => { measure(); });
  useEffect(() => {
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    const el = innerRef.current;
    const ro = el ? new ResizeObserver(() => measure()) : null;
    if (el && ro) ro.observe(el);
    const t = window.setTimeout(measure, 600);
    return () => { window.removeEventListener('resize', onResize); window.visualViewport?.removeEventListener('resize', onResize); ro?.disconnect(); window.clearTimeout(t); };
  }, [measure]);

  return (
    <div ref={outerRef} data-fit-card style={{ position: 'relative', width: '100%', height: state.h ? Math.round(state.h * state.s) : undefined, overflow: 'hidden', margin: '0 auto' }}>
      <div ref={innerRef} style={{ position: state.h ? 'absolute' : 'relative', top: 0, left: 0, width: state.w || undefined, transform: `scale(${state.s})`, transformOrigin: 'top left' }}>
        {children}
      </div>
    </div>
  );
};
