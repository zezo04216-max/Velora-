import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { myTrialRequest, submitTrialRequest, startProviderTrial, type TrialRequest } from '../utils/trialRequests';

/** Shown to signed-in accounts that have no trial yet: ask for the 2 free days with a WhatsApp number. */
export const TrialRequestCard: React.FC<{ user: { id: string; name: string }; provider?: boolean }> = ({ user, provider }) => {
  const [req, setReq] = useState<TrialRequest | null | undefined>(undefined);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { myTrialRequest(user.id).then(setReq).catch(() => setReq(null)); }, [user.id]);
  if (req === undefined) return null;
  const box = 'rounded-2xl border border-[#E8DCF3] bg-[#F3ECF9] px-4 py-3 space-y-2';
  if (req && req.status === 'pending') return <div data-testid="trial-pending" className={box}><p className="text-sm font-bold text-[#24172E]">تم استلام طلب التجربة المجانية</p><p className="text-xs text-[#5E4D6B]">هنفعّلها لك بعد مراجعة سريعة، وهيوصلك إشعار هنا.</p></div>;
  if (req && req.status === 'rejected') return <div className={box}><p className="text-sm font-bold text-[#9A2D3C]">تعذر تفعيل التجربة المجانية</p><p className="text-xs text-[#5E4D6B]">تواصل معنا على واتساب، أو اشترك في الباقة الجولد.</p></div>;
  if (req && req.status === 'approved') return null;
  const send = async () => {
    setBusy(true); setErr('');
    if (provider) {
      const pr = await startProviderTrial(user.id, phone);
      setBusy(false);
      if (pr === 'started') return;
      setErr(pr === 'bad_phone' ? 'اكتب رقم موبايل مصري صحيح (مثال: 01012345678).' : 'الرقم ده أخد الشهر المجاني قبل كده، أو حصل خطأ. كلمنا على واتساب.');
      return;
    }
    const r = await submitTrialRequest(user, phone);
    setBusy(false);
    if (r === 'ok') setReq(await myTrialRequest(user.id).catch(() => null));
    else if (r === 'bad_phone') setErr('اكتب رقم موبايل مصري صحيح (مثال: 01012345678).');
    else setErr('الرقم ده اتقدم عليه طلب قبل كده، أو حصل خطأ. كلمنا على واتساب.');
  };
  return (
    <div data-testid="trial-request" data-tour="trial-card" className={box}>
      <p className="text-sm font-bold text-[#24172E] inline-flex items-center gap-2"><Gift className="w-4 h-4" />{provider ? 'شهر مجاني بكل مميزات الموقع لإعلانك' : 'جرّب الدعوات مجانًا لمدة يومين'}</p>
      <p className="text-xs text-[#5E4D6B]">اكتب رقم الواتساب الخاص بك. {provider ? 'الشهر المجاني بيبدأ فورًا ولرقم واحد مرة واحدة، وبعد 30 يوم بتختار تشترك في باقة أو لا، ومفيش تجديد تلقائي.' : 'التجربة لرقم واحد مرة واحدة، وبنفعّلها بعد مراجعة سريعة.'}</p>
      <div className="flex gap-2">
        <input dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" className="flex-1 min-w-0 rounded-xl border border-[#D9C8EA] bg-white px-3 py-2 text-sm" />
        <button type="button" disabled={busy || !phone.trim()} onClick={() => void send()} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-60">{busy ? '...' : provider ? 'ابدأ الشهر المجاني' : 'اطلب التجربة'}</button>
      </div>
      {err && <p className="text-xs font-semibold text-[#9A2D3C]">{err}</p>}
    </div>
  );
};
