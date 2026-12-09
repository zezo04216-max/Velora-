import React, { useEffect, useState } from 'react';
import { Copy, Gift, Loader2, X } from 'lucide-react';
import { markWelcomeSeen, refApply, refInit, refStatus } from '../utils/referral';
import { apiFetch } from '../utils/api';
import { egyptMobile } from '../utils/contactClicks';
import { VISIBLE_SERVICE_CATEGORIES } from '../utils/veloraLogic';

/** Provider tracks asked in the welcome popup: halls + photographers first (same names as the app), then every service category. */
const PROVIDER_INTEREST_OPTIONS = [
  { key: 'venue', labelAr: 'القاعات' },
  { key: 'photographer', labelAr: 'قسم المصورين' },
  ...VISIBLE_SERVICE_CATEGORIES.map((c) => ({ key: c.key, labelAr: c.labelAr })),
];

/**
 * Welcome popup after sign-in (once per account): shows the personal referral code,
 * an optional "were you invited?" code field, and asks what they'll use Velora for.
 * Providers pick their service type here; the choice is stored on the account
 * (providerInterest) without changing role or plan.
 * No per-friend discount promises; the wheel lives on the profile card.
 */

export const ReferralWelcomeModal: React.FC<{ uid: string; needPhone?: boolean; onClose: (role?: 'client' | 'provider') => void }> = ({ uid, needPhone = false, onClose }) => {
  const [code, setCode] = useState('');
  const [hasRef, setHasRef] = useState(true);
  const [inv, setInv] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState<'main' | 'phone' | 'provider'>('main');
  const [phone, setPhone] = useState('');
  const [phoneErr, setPhoneErr] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [savingCat, setSavingCat] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const r = await refInit();
        setCode(r.code);
        const s = await refStatus();
        setHasRef(!!s.state?.referredBy);
      } catch { setCode(''); }
    })();
  }, []);

  const close = (role?: 'client' | 'provider') => { markWelcomeSeen(uid); onClose(role); };

  const apply = async () => {
    if (busy || inv.trim().length < 3) return;
    setBusy(true);
    setMsg('');
    try {
      await refApply(inv.trim());
      setMsg('تمام! الكود اتسجل');
      setHasRef(true);
    } catch (e) {
      const m = String((e as Error).message);
      setMsg(m === 'self' ? 'ده كودك إنت' : m === 'already' ? 'عندك كود دعوة مسجل بالفعل' : 'الكود ده مش موجود — اتأكد منه');
    } finally { setBusy(false); }
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const savePhone = async () => {
    if (phoneBusy) return;
    const normalized = egyptMobile(phone);
    if (!normalized) { setPhoneErr('اكتب رقم موبايل مصري صحيح: 11 رقم يبدأ بـ 01'); return; }
    setPhoneBusy(true);
    setPhoneErr('');
    try {
      await apiFetch('/api/auth/profile', { method: 'PUT', body: JSON.stringify({ phone: normalized }) });
      setStep('provider');
    } catch (e) {
      setPhoneErr(String((e as Error).message) || 'حصل خطأ — جرب تاني');
    } finally { setPhoneBusy(false); }
  };

  const pickCategory = async (key: string) => {
    if (savingCat) return;
    setSavingCat(key);
    try {
      await apiFetch('/api/auth/provider-interest', { method: 'POST', body: JSON.stringify({ category: key }) });
    } catch { /* still close: the choice is informational */ }
    close('provider');
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" dir="rtl">
      <div className="velora-card w-full max-w-sm rounded-3xl p-6 space-y-4 relative">
        <button type="button" aria-label="إغلاق" onClick={() => close()} className="absolute top-3 left-3 p-1.5 rounded-full bg-[#F3ECF9] text-[#5B3278]">
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2">
          <Gift className="w-6 h-6 text-[#5B3278]" />
          <h2 className="font-display text-xl font-bold text-[#24172E]">أهلًا بيك في VÉLORA</h2>
        </div>

        {step === 'main' && (
          <>
            <p className="text-xs text-[#5E4D6B] leading-relaxed">
              ده كود الخصم الشخصي بتاعك — شاركه مع صحابك وتقدر تكسب خصم من 5% لحد 25% على باقات معينة.
            </p>
            <div className="flex items-center gap-2">
              <div dir="ltr" className="flex-1 px-4 py-3 rounded-xl bg-[#F3ECF9] border border-[#E8DCF3] text-center font-black tracking-widest text-[#5B3278]">
                {code || <Loader2 className="w-4 h-4 animate-spin mx-auto" />}
              </div>
              <button type="button" onClick={copy} disabled={!code} className="flex items-center gap-1 px-3 py-3 rounded-xl bg-[#5B3278] text-white text-xs font-black disabled:opacity-40">
                <Copy className="w-3.5 h-3.5" /> {copied ? 'اتنسخ!' : 'نسخ'}
              </button>
            </div>

            {!hasRef && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-[#5E4D6B]">حد دعاك للموقع؟ اكتب كوده (مرة واحدة بس):</p>
                <div className="flex items-center gap-2">
                  <input
                    dir="ltr"
                    value={inv}
                    onChange={(e) => setInv(e.target.value)}
                    placeholder="friend-code"
                    className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3] text-sm font-bold text-[#24172E] focus:outline-none focus:border-[#5B3278]"
                  />
                  <button type="button" onClick={apply} disabled={busy || inv.trim().length < 3} className="px-3 py-2.5 rounded-xl bg-[#F3ECF9] border border-[#E8DCF3] text-[#5B3278] text-xs font-black disabled:opacity-40">
                    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'تفعيل'}
                  </button>
                </div>
                {msg && <p className="text-[11px] font-bold text-[#5B3278]">{msg}</p>}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-bold text-[#5E4D6B]">هتستخدم فيلورا إزاي؟</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => close('client')} className="py-3 rounded-xl bg-[#5B3278] text-white text-xs font-black">بحضّر لفرحي</button>
                <button type="button" onClick={() => setStep(needPhone ? 'phone' : 'provider')} className="py-3 rounded-xl bg-[#F3ECF9] border border-[#E8DCF3] text-[#24172E] text-xs font-black">أنا مقدم خدمة</button>
              </div>
            </div>
          </>
        )}

        {step === 'phone' && (
          <div className="space-y-3">
            <p className="text-xs text-[#5E4D6B] leading-relaxed">برجاء كتابة رقمك عشان نقدر نتواصل معاك.</p>
            <input
              dir="ltr"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01xxxxxxxxx"
              className="w-full px-3 py-2.5 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3] text-sm font-bold text-[#24172E] focus:outline-none focus:border-[#5B3278] text-center"
            />
            {phoneErr && <p className="text-[11px] font-bold text-[#9A2D3C]">{phoneErr}</p>}
            <button type="button" onClick={savePhone} disabled={phoneBusy} className="w-full py-3 rounded-xl bg-[#5B3278] text-white text-xs font-black disabled:opacity-40 flex items-center justify-center gap-1">
              {phoneBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'حفظ ومتابعة'}
            </button>
            <button type="button" onClick={() => setStep('main')} className="w-full py-1 text-[11px] font-bold text-[#7A6A88]">رجوع</button>
          </div>
        )}

        {step === 'provider' && (
          <div className="space-y-3">
            <p className="text-xs text-[#5E4D6B] leading-relaxed">إيه نوع خدمتك؟ اختار الفئة الأقرب ليك:</p>
            <div className="grid grid-cols-2 gap-2 max-h-72 overflow-y-auto">
              {PROVIDER_INTEREST_OPTIONS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => pickCategory(c.key)}
                  disabled={!!savingCat}
                  className="px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-[#24172E] text-xs font-bold hover:bg-[#F3ECF9] disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  {savingCat === c.key ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : c.labelAr}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setStep('main')} className="w-full py-2 text-[11px] font-bold text-[#7A6A88]">رجوع</button>
          </div>
        )}
      </div>
    </div>
  );
};
