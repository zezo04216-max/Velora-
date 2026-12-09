import React from 'react';
import { Calculator } from 'lucide-react';
import type { CoupleChecklistCategory } from '../types/velora';
import { formatEgp } from '../utils/veloraLogic';

export const BUDGET_SPLIT: Array<{ category: CoupleChecklistCategory; label: string; pct: number }> = [
  { category: 'venue', label: 'القاعة', pct: 38 },
  { category: 'catering', label: 'الضيافة والأكل', pct: 22 },
  { category: 'photographer', label: 'التصوير', pct: 12 },
  { category: 'decor', label: 'الديكور', pct: 9 },
  { category: 'kosha', label: 'الكوشة', pct: 5 },
  { category: 'makeup_hair', label: 'المكياج والشعر', pct: 4 },
  { category: 'flowers', label: 'الورد', pct: 4 },
  { category: 'music', label: 'الموسيقى', pct: 3 },
  { category: 'invitations', label: 'الدعوات', pct: 1 },
  { category: 'other', label: 'مصاريف أخرى', pct: 2 },
];

interface Props {
  totalBudgetEgp: number;
  guestsCount: number;
  saving: boolean;
  onApply: (split: Record<string, number>) => void;
}

export const BudgetCalculator: React.FC<Props> = ({ totalBudgetEgp, guestsCount, saving, onApply }) => {
  const amount = (pct: number) => Math.round((totalBudgetEgp * pct) / 100 / 500) * 500;
  const perGuest = guestsCount > 0 ? Math.round(totalBudgetEgp / guestsCount) : 0;
  return (
    <div className="velora-card rounded-3xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[#24172E] flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#5B3278]" />
            <span>حاسبة ميزانية الفرح</span>
          </h2>
          <p className="text-xs text-[#5E4D6B]">
            اكتب ميزانيتك فوق وعدد المعازيم، وهنقترحلك توزيع جاهز على كل بند. التوزيع تقريبي وتقدر تعدل أي رقم بعد ما تطبقه.
          </p>
        </div>
        <div className="text-left space-y-0.5 tabular-nums">
          <p className="text-xs text-[#5E4D6B]">الميزانية: <b className="text-[#5B3278]">{formatEgp(totalBudgetEgp)}</b></p>
          <p className="text-xs text-[#5E4D6B]">تكلفة الفرد تقريبًا: <b className="text-[#5B3278]">{formatEgp(perGuest)}</b></p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {BUDGET_SPLIT.map((r) => (
          <div key={r.category} className="space-y-1 p-3 rounded-xl bg-[#FAF7FD] border border-[#EFE5F8]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#24172E]">{r.label} <span className="text-[#6B5A78] font-semibold">({r.pct}%)</span></span>
              <span className="font-bold text-[#5B3278] tabular-nums">{formatEgp(amount(r.pct))}</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white overflow-hidden"><div className="h-full bg-[#C5A25D]" style={{ width: `${r.pct * 2.5}%` }} /></div>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={saving || totalBudgetEgp <= 0}
        onClick={() => onApply(Object.fromEntries(BUDGET_SPLIT.map((r) => [r.category, amount(r.pct)])))}
        className="w-full py-3 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-50"
      >
        طبّق التوزيع على قائمة التجهيزات
      </button>
    </div>
  );
};
