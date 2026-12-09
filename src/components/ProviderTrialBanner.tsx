import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../utils/firebase';
import { goTo } from '../utils/nav';
import { providerTrialEndOf } from '../config/trial';
import { ROLE_PLAN_PREFIX, formatEgp } from '../utils/veloraLogic';

type P = { name: string; price: number };
const TIERS: Array<[string, string]> = [['starter', 'البداية'], ['royal', 'النمو الملكي'], ['platinum', 'الشريك البلاتيني']];

/** Provider on the 30-day free month: days left and exactly what applies after it ends. Prices are read live from the plan docs. */
export const ProviderTrialBanner: React.FC<{ user: { role: string; trialStartMs?: number } }> = ({ user }) => {
  const [plans, setPlans] = useState<P[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(t); }, []);
  useEffect(() => {
    const prefix = ROLE_PLAN_PREFIX[user.role] || 'plan-provider-';
    if (!db) return;
    Promise.all(TIERS.map(async ([t, n]) => {
      const s = await getDoc(doc(db!, 'subscriptionPlans', prefix + t));
      const price = Number((s.data() as { monthlyPriceEgp?: number } | undefined)?.monthlyPriceEgp || 0);
      return { name: n, price };
    })).then((r) => setPlans(r.filter((x) => x.price > 0))).catch(() => setPlans([]));
  }, [user.role]);
  const end = providerTrialEndOf(user.trialStartMs);
  const left = Math.max(0, end - now);
  const days = Math.floor(left / 86400000);
  const hours = Math.floor(left / 3600000) % 24;
  return (
    <div data-testid="provider-trial-banner" dir="rtl" className="rounded-2xl border border-[#E8DCF3] bg-[#F3ECF9] px-4 py-3 space-y-2">
      <p className="text-sm font-bold text-[#24172E] inline-flex items-center gap-2"><Gift className="w-4 h-4" />تجربتك المجانية شغالة: باقي {days} يوم و{hours} ساعة</p>
      <p className="text-xs text-[#5E4D6B] leading-6">خلال الشهر المجاني كل مميزات الموقع مفتوحة لإعلانك. بعد ما تخلص تقف المميزات الإضافية، ولو عايز تكمل بيها تختار باقة من دول:</p>
      {plans && plans.length > 0 && (
        <ul className="text-xs text-[#24172E] font-semibold space-y-1">
          {plans.map((p) => <li key={p.name}>{p.name}: {formatEgp(p.price)} في الشهر</li>)}
        </ul>
      )}
      <button type="button" onClick={() => goTo('packages', 'plans')} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold">شوف الباقات</button>
    </div>
  );
};
