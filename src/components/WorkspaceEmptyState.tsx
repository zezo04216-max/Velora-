import React, { useState } from 'react';
import { Plus, Heart } from 'lucide-react';
import type { CoupleWorkspaceRecord } from '../types/velora';
import { cleanCoupleTitle, getAllEgyptGovernoratesWithExtras } from '../utils/veloraLogic';

/** Shown until the user saves their own wedding: no name or data is created for them. */
export const WorkspaceEmptyState: React.FC<{
  workspace: CoupleWorkspaceRecord;
  onSave: (next: CoupleWorkspaceRecord) => Promise<void>;
  startOpen?: boolean;
  onCancel?: () => void;
}> = ({ workspace, onSave, startOpen = false, onCancel }) => {
  const [open, setOpen] = useState(startOpen);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [guests, setGuests] = useState('');
  const [budget, setBudget] = useState('');
  const [city, setCity] = useState('القاهرة');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const cities = getAllEgyptGovernoratesWithExtras();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = cleanCoupleTitle(title);
    if (!t) { setErr('اكتب اسم الفرح.'); return; }
    setBusy(true); setErr('');
    try {
      await onSave({
        ...workspace,
        coupleTitle: t.slice(0, 80),
        weddingDate: date,
        guestsCount: guests ? Math.max(1, Math.min(5000, Number(guests) || 0)) : 0,
        totalBudgetEgp: budget ? Math.max(0, Number(budget) || 0) : 0,
        governorate: city,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      setErr('تعذر الحفظ، حاول مرة أخرى.');
      setBusy(false);
    }
  };

  const field = 'w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm';
  return (
    <div className="max-w-md mx-auto px-4 py-10 pb-28" dir="rtl" data-testid="workspace-empty">
      {!open ? (
        <div className="velora-card rounded-3xl p-8 text-center space-y-5">
          <Heart className="w-8 h-8 mx-auto text-[#5B3278]" />
          <h1 className="font-display text-2xl font-bold text-[#24172E]">يرجى إضافة فرح</h1>
          <p className="text-xs text-[#5E4D6B]">أضف فرحك بنفسك وبياناته، وبعدها تظهر لك الميزانية والمهام والألبوم.</p>
          <button type="button" onClick={() => setOpen(true)} aria-label="إضافة فرح" data-testid="workspace-add"
            className="w-16 h-16 rounded-full bg-[#5B3278] text-white shadow-lg inline-flex items-center justify-center">
            <Plus className="w-8 h-8" />
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="velora-card rounded-3xl p-6 space-y-4" data-testid="workspace-form">
          <h2 className="font-display text-xl font-bold text-[#24172E]">إضافة فرح</h2>
          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">اسم الفرح</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} dir="auto" maxLength={80} placeholder="مثال: فرح أحمد وسلمى" className={field} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">تاريخ الفرح</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">عدد المدعوين</label>
              <input type="number" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="مثال: 200" className={field} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">الميزانية (ج.م)</label>
              <input type="number" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="مثال: 150000" className={field} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">المحافظة</label>
            <select value={city} onChange={(e) => setCity(e.target.value)} className={field}>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          {err && <p className="text-xs font-semibold text-[#B3122A]">{err}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="flex-1 px-4 py-2.5 rounded-xl bg-[#5B3278] text-white text-sm font-bold disabled:opacity-60">حفظ</button>
            <button type="button" onClick={() => { setOpen(false); onCancel?.(); }} className="px-4 py-2.5 rounded-xl border border-[#E8DCF3] text-sm font-bold">إلغاء</button>
          </div>
        </form>
      )}
    </div>
  );
};
