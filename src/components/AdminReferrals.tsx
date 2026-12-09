import React, { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Gift, Loader2 } from 'lucide-react';
import { db } from '../utils/firebase';

/**
 * Admin: مين دعا مين + حالة كل حساب (الكود، الدعوات، اللفة، الخصم).
 * Rules: referrals readable by admin only; referralAccounts by any signed-in.
 */

type Acct = {
  id: string; code?: string; referredBy?: string; cycle?: string; count?: number;
  spinUsedCycle?: string; discountPct?: number; discountExpiresAt?: string; discountPlanScope?: string;
};
type Ref = { id: string; referrerUid?: string; code?: string; createdAt?: string };

export const AdminReferrals: React.FC = () => {
  const [accts, setAccts] = useState<Acct[]>([]);
  const [refs, setRefs] = useState<Ref[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      if (!db) { setErr('قاعدة البيانات غير متاحة'); setLoading(false); return; }
      try {
        const [a, r] = await Promise.all([getDocs(collection(db, 'referralAccounts')), getDocs(collection(db, 'referrals'))]);
        setAccts(a.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Acct, 'id'>) })));
        setRefs(r.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ref, 'id'>) })));
      } catch { setErr('تعذر التحميل'); }
      setLoading(false);
    })();
  }, []);

  if (loading) return <p className="flex items-center gap-2 text-sm text-[#7A6A88]"><Loader2 className="w-4 h-4 animate-spin" /> بيحمّل...</p>;
  if (err) return <p className="text-sm font-bold text-[#9A2D3C]">{err}</p>;

  const codeOf = (uid: string) => accts.find((a) => a.id === uid)?.code || uid.slice(0, 8);

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex items-center gap-2">
        <Gift className="w-5 h-5 text-[#5B3278]" />
        <h2 className="text-base font-black text-[#24172E]">الإحالات وعجلة الخصم</h2>
      </div>

      <div className="velora-card rounded-2xl p-4 space-y-2">
        <h3 className="text-sm font-black text-[#24172E]">مين دعا مين ({refs.length})</h3>
        {refs.length === 0 && <p className="text-xs text-[#7A6A88]">لسه مفيش دعوات.</p>}
        {refs.map((r) => (
          <div key={r.id} className="flex items-center justify-between text-xs border-b border-[#F0E7F8] last:border-0 py-1.5">
            <span className="font-bold text-[#24172E]">{codeOf(r.id)}</span>
            <span className="text-[#7A6A88]">اتدعى بواسطة</span>
            <span className="font-bold text-[#5B3278]" dir="ltr">{r.code || codeOf(r.referrerUid || '')}</span>
            <span className="text-[10px] text-[#7A6A88]" dir="ltr">{(r.createdAt || '').slice(0, 10)}</span>
          </div>
        ))}
      </div>

      <div className="velora-card rounded-2xl p-4 space-y-2">
        <h3 className="text-sm font-black text-[#24172E]">حسابات الإحالة ({accts.length})</h3>
        {accts.length === 0 && <p className="text-xs text-[#7A6A88]">لسه مفيش حسابات.</p>}
        {accts.map((a) => (
          <div key={a.id} className="text-xs border-b border-[#F0E7F8] last:border-0 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-black text-[#5B3278]" dir="ltr">{a.code}</span>
            <span className="text-[#24172E]">دعوات: {a.count || 0}</span>
            {a.spinUsedCycle && <span className="text-[#7A6A88]">لف: {a.spinUsedCycle}</span>}
            {a.discountPct ? (
              <span className="font-bold text-[#5B3278]">خصم {a.discountPct}% ({a.discountPlanScope}) لحد {(a.discountExpiresAt || '').slice(0, 10)}</span>
            ) : null}
            {a.referredBy && <span className="text-[#7A6A88]" dir="ltr">via {a.referredBy}</span>}
          </div>
        ))}
      </div>

      <p className="text-[10px] text-[#7A6A88]">إعدادات اللفة (عدد الدعوات المطلوبة ومدة الخصم) في config/referral. نِسَب العجلة على السيرفر فقط ومش ظاهرة لأي حد.</p>
    </div>
  );
};
