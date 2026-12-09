import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Palette } from 'lucide-react';

export type ThemeId = 'violet' | 'night';
const KEY = 'velora-theme-v4';
const THEMES: Array<{ id: ThemeId; name: string; hint: string; main: string; tint: string }> = [
  { id: 'violet', name: 'البنفسجي الملكي', hint: 'الشكل الأصلي', main: '#5B3278', tint: '#F3ECF9' },
  { id: 'night', name: 'ليل الورد', hint: 'داكن بتوهج وردي وزجاج', main: '#EC74BC', tint: '#0D0715' },
];

export function applyTheme(id: ThemeId) {
  if (id === 'violet') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', id);
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode */
  }
}

export const ThemeSwitcher: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      const v = localStorage.getItem(KEY);
      return v === 'violet' ? v : 'night';
    } catch {
      return 'night';
    }
  });
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed z-50 left-3 bottom-20 lg:bottom-5" dir="rtl">
      {open && (
        <div className="mb-2 w-60 rounded-2xl border border-[#E8DCF3] bg-white p-2 shadow-xl" data-testid="theme-menu">
          <div className="px-2 py-1.5 text-[11px] font-bold text-[#5E4D6B]">اختر شكل الموقع</div>
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTheme(t.id);
                setOpen(false);
              }}
              className="w-full flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-[#F3ECF9] text-right"
            >
              <span className="flex w-9 h-9 shrink-0 overflow-hidden rounded-full border border-[#E8DCF3]">
                <span className="w-1/2" style={{ background: t.main }} />
                <span className="w-1/2" style={{ background: t.tint }} />
              </span>
              <span className="flex-1">
                <span className="block text-xs font-bold text-[#24172E]">{t.name}</span>
                <span className="block text-[10px] text-[#7A6A88]">{t.hint}</span>
              </span>
              {theme === t.id && <Check className="w-4 h-4 text-[#5B3278]" />}
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="تغيير شكل الموقع"
        className="w-11 h-11 rounded-full bg-white border border-[#E8DCF3] text-[#5B3278] shadow-lg flex items-center justify-center"
      >
        <Palette className="w-5 h-5" />
      </button>
    </div>,
    document.body
  );
};
