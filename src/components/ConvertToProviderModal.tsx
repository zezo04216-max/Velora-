import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../utils/api';

const LABEL: Record<string, string> = { venue_owner: 'صاحب قاعة', photographer: 'مصور', service_provider: 'مقدم خدمة' };

/** A client account that wants to add provider data: say clearly it becomes a provider account, then convert on confirm. */
export const ConvertToProviderModal: React.FC<{ target: 'venue_owner' | 'photographer' | 'service_provider'; onClose: () => void; onDone: () => void }> = ({ target, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      await apiFetch('/api/auth/become-provider', { method: 'POST', body: JSON.stringify({ role: target }) });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تحويل الحساب، حاول مرة أخرى.');
      setBusy(false);
    }
  };
  return createPortal(
    <div className="fixed inset-0 z-50 bg-[#24172E]/65 backdrop-blur-sm flex items-center justify-center p-4" dir="rtl" data-testid="convert-provider">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-[#E8DCF3]">
        <h2 className="font-display text-xl font-bold text-[#24172E]">تحويل حسابك لمقدم خدمة</h2>
        <p className="text-sm text-[#5E4D6B] leading-relaxed">
          هيتم تحويل الاكونت بتاعك من <strong className="text-[#5B3278]">عميل</strong> لـ <strong className="text-[#5B3278]">مقدم خدمة ({LABEL[target]})</strong>، وبعدها تكمل إضافة بياناتك على طول. بياناتك وحسابك زي ما هم.
        </p>
        {err && <p className="text-xs font-semibold text-[#9A2D3C]">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2.5 rounded-xl border border-[#E8DCF3] text-xs font-semibold text-[#5E4D6B]">إلغاء</button>
          <button type="button" onClick={go} disabled={busy} className="px-5 py-2.5 rounded-xl bg-[#5B3278] hover:bg-[#482461] text-white text-xs font-bold disabled:opacity-60" data-testid="convert-confirm">
            {busy ? 'جاري التحويل...' : 'حوّل حسابي وكمّل'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
