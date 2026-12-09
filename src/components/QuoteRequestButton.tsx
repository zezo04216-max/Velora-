import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageSquareQuote, X } from 'lucide-react';
import { createQuote, MAX_QUOTE_TEXT, type QuoteTarget } from '../utils/quotes';
import { goTo } from '../utils/nav';
import type { UserProfile } from '../types/velora';

/** "اطلب عرض سعر": in-platform request. No phone numbers are exchanged. */
export const QuoteRequestButton: React.FC<{
  user: UserProfile | null;
  ownerId: string;
  targetType: QuoteTarget;
  targetId: string;
  targetTitle: string;
  onRequireAuth: () => void;
  className?: string;
  label?: string;
}> = ({ user, ownerId, targetType, targetId, targetTitle, onRequireAuth, className, label }) => {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [details, setDetails] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (user && user.id === ownerId) return null;

  const submit = async () => {
    if (!user) return;
    if (!date) { setErr('اختر تاريخ الفرح.'); return; }
    setBusy(true);
    setErr('');
    try {
      await createQuote({ clientId: user.id, clientName: user.name, providerId: ownerId, targetType, targetId, targetTitle, eventDate: date, details });
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر إرسال الطلب.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        data-testid="quote-btn"
        onClick={() => (user ? setOpen(true) : onRequireAuth())}
        className={className || 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold'}
      >
        <MessageSquareQuote className="w-4 h-4" />
        <span>{label || 'اطلب عرض سعر'}</span>
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[90] bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => setOpen(false)}>
            <div className="w-full max-w-md bg-white rounded-3xl p-5 space-y-3" dir="rtl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#24172E]">طلب عرض سعر</h3>
                <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق"><X className="w-5 h-5" /></button>
              </div>
              {done ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-[#2F7A4B] bg-[#EEF8F1] border border-[#BFE3CC] rounded-xl p-3">وصل طلبك لمقدم الخدمة. هتلاقي رده في «طلبات الأسعار»، وهيجيلك إشعار.</p>
                  <button type="button" onClick={() => { setOpen(false); goTo('quotes'); }} className="w-full py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold">افتح طلباتي</button>
                </div>
              ) : (
                <>
                  <p className="text-xs text-[#6B5A78]">«{targetTitle}». الطلب والمحادثة داخل Velora فقط، ولا تُعرض أرقام الهاتف.</p>
                  <label className="block text-xs font-bold text-[#24172E]">تاريخ الفرح
                    <input type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-[#24172E]">تفاصيل طلبك
                    <textarea value={details} maxLength={MAX_QUOTE_TEXT} onChange={(e) => setDetails(e.target.value)} rows={4} placeholder="عدد المدعوين، المطلوب بالتفصيل، أي ملاحظات" className="mt-1 w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] text-sm" />
                  </label>
                  {err && <p className="text-xs font-semibold text-[#9A2D3C] bg-[#FDF1F2] border border-[#EAC1C7] rounded-xl p-2.5">{err}</p>}
                  <button type="button" disabled={busy || !details.trim()} onClick={submit} className="w-full py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-50">{busy ? 'جاري الإرسال...' : 'إرسال الطلب'}</button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
