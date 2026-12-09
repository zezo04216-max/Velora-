import React, { useState } from 'react';
import { Loader2, Phone } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { egyptMobile } from '../utils/contactClicks';

/**
 * Shown after login to any account with no phone on file (Google/email signups).
 * Dismissible for the session; reappears on next login until a valid Egyptian
 * mobile is saved. The number lets Velora reach the account and feeds the
 * one-trial-per-phone check.
 */

export const PhoneRequiredModal: React.FC<{ onLater: () => void }> = ({ onLater }) => {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const save = async () => {
    if (busy) return;
    const normalized = egyptMobile(phone);
    if (!normalized) { setErr('اكتب رقم موبايل مصري صحيح: 11 رقم يبدأ بـ 01'); return; }
    setBusy(true);
    setErr('');
    try {
      await apiFetch('/api/auth/profile', { method: 'PUT', body: JSON.stringify({ phone: normalized }) });
      // the profile watcher updates the account and closes this modal
    } catch (e) {
      setErr(String((e as Error).message) || 'حصل خطأ — جرب تاني');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 p-4" dir="rtl">
      <div className="velora-card w-full max-w-sm rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Phone className="w-5 h-5 text-[#5B3278]" />
          <h2 className="font-display text-xl font-bold text-[#24172E]">رقم الموبايل</h2>
        </div>
        <p className="text-xs text-[#5E4D6B] leading-relaxed">برجاء كتابة رقمك عشان نقدر نتواصل معاك.</p>
        <div className="space-y-1.5">
          <input
            dir="ltr"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01xxxxxxxxx"
            className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3] text-sm font-bold text-[#24172E] focus:outline-none focus:border-[#5B3278] text-center"
          />
          {err && <p className="text-[11px] font-bold text-[#9A2D3C]">{err}</p>}
        </div>
        <button type="button" onClick={save} disabled={busy} className="w-full py-3 rounded-xl bg-[#5B3278] text-white text-sm font-black disabled:opacity-40 flex items-center justify-center gap-1">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'حفظ الرقم'}
        </button>
        <button type="button" onClick={onLater} className="w-full py-1 text-[11px] font-bold text-[#7A6A88]">لاحقًا</button>
      </div>
    </div>
  );
};
