import React, { useEffect, useState } from 'react';
import { loadClickCounts, type ClickCount } from '../utils/contactClicks';

const KIND: Record<string, string> = { venue: 'قاعة', photographer: 'مصور', service: 'خدمة' };

/** How many customers pressed contact on each listing (a number only, no personal data). */
export const AdminClicks: React.FC = () => {
  const [rows, setRows] = useState<ClickCount[]>([]);
  useEffect(() => { loadClickCounts().then(setRows).catch(() => {}); }, []);
  if (!rows.length) return null;
  return (
    <div className="rounded-3xl border border-[#E8DCF3] bg-white p-4 space-y-2 mb-6" dir="rtl">
      <h3 className="font-serif font-bold text-[#24172E]">ضغطات زر التواصل</h3>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF7FD] px-3 py-2 text-sm">
          <span className="text-[#24172E] truncate">{r.title} <span className="text-[11px] text-[#6B5A78]">({KIND[r.kind] || r.kind})</span></span>
          <span className="font-bold tabular-nums text-[#5B3278]">{r.count}</span>
        </div>
      ))}
    </div>
  );
};
