import React, { useState } from 'react';
import { Plus, Heart, Trash2, ChevronLeft } from 'lucide-react';
import type { CoupleWorkspaceRecord } from '../types/velora';
import { WorkspaceEmptyState } from './WorkspaceEmptyState';

/** Lists all of the user's weddings; tapping one opens its workspace. */
export const WeddingList: React.FC<{
  weddings: CoupleWorkspaceRecord[];
  base: CoupleWorkspaceRecord;
  onOpen: (id: string) => void;
  onCreate: (rec: CoupleWorkspaceRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ weddings, base, onOpen, onCreate, onDelete }) => {
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const target = weddings.find((w) => w.id === confirmId);

  if (weddings.length === 0 || adding) {
    return (
      <WorkspaceEmptyState
        workspace={base}
        startOpen={adding}
        onCancel={() => setAdding(false)}
        onSave={async (rec) => { await onCreate(rec); setAdding(false); }}
      />
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-8 pb-28 space-y-4" dir="rtl" data-testid="wedding-list">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-[#24172E]">أفراحي ({weddings.length})</h1>
        <button type="button" onClick={() => setAdding(true)} aria-label="إضافة فرح" data-testid="wedding-add"
          className="w-12 h-12 rounded-full bg-[#5B3278] text-white shadow-lg inline-flex items-center justify-center">
          <Plus className="w-6 h-6" />
        </button>
      </div>
      <div className="space-y-3">
        {weddings.map((w) => (
          <div key={w.id} className="velora-card rounded-2xl p-4 flex items-center gap-3" data-testid="wedding-card">
            <button type="button" onClick={() => onOpen(w.id as string)} className="flex-1 min-w-0 text-right flex items-center gap-3">
              <Heart className="w-6 h-6 text-[#5B3278] shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-[#24172E] truncate">{w.coupleTitle}</span>
                <span className="block text-[11px] text-[#6B5A78] mt-0.5">
                  {w.weddingDate || 'بدون تاريخ'} · {w.governorate}{w.guestsCount ? ` · ${w.guestsCount} مدعو` : ''}
                </span>
              </span>
              <ChevronLeft className="w-4 h-4 text-[#6B5A78] shrink-0" />
            </button>
            <button type="button" onClick={() => { setErr(''); setConfirmId(w.id as string); }} aria-label="حذف الفرح" data-testid="wedding-delete"
              className="w-10 h-10 rounded-full border border-[#F0C9CF] text-[#B3122A] inline-flex items-center justify-center shrink-0">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
      {target && (
        <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" data-testid="wedding-confirm">
          <div className="velora-card rounded-3xl p-6 max-w-sm w-full space-y-4 text-center">
            <h2 className="font-display text-lg font-bold text-[#24172E]">حذف الفرح؟</h2>
            <p className="text-sm text-[#5E4D6B]">سيتم حذف «{target.coupleTitle}» بميزانيته ومهامه وجدوله نهائيًا. الحجوزات والدعوات نفسها لا تُحذف.</p>
            {err && <p className="text-xs font-semibold text-[#B3122A]">{err}</p>}
            <div className="flex gap-2">
              <button type="button" disabled={busy} data-testid="wedding-confirm-yes"
                onClick={async () => { setBusy(true); try { await onDelete(target.id as string); setConfirmId(''); } catch { setErr('تعذر الحذف، حاول مرة أخرى.'); } setBusy(false); }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[#B3122A] text-white text-sm font-bold disabled:opacity-60">نعم، احذف</button>
              <button type="button" onClick={() => setConfirmId('')} className="flex-1 px-4 py-2.5 rounded-xl border border-[#E8DCF3] text-sm font-bold">إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
