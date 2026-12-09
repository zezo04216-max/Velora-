import React, { useEffect, useState } from 'react';
import { TrialNoticeModal, noticeSeen, markNotice } from './TrialNoticeModal';
import { BarChart3 } from 'lucide-react';
import type { BookingRecord, UserProfile } from '../types/velora';
import { formatEgp } from '../utils/veloraLogic';
import { PLAN_FRAME, TierTag, useMySubscription } from './TierFrame';
import { isProviderTrialLive } from '../config/trial';

/** Booking report from the provider's own bookings. Growth: monthly. Platinum: weekly + monthly. */
export const ProviderReport: React.FC<{ user: UserProfile; bookings: BookingRecord[] }> = ({ user, bookings }) => {
  const sub = useMySubscription(user.id);
  const paidTier = sub ? PLAN_FRAME[sub.planId] : undefined;
  const isProv = user.role !== 'client' && user.role !== 'admin';
  const trial = isProv && !paidTier && isProviderTrialLive(user.trialStartMs);
  const tier = trial ? 'platinum' : paidTier;
  const [note, setNote] = useState(false);
  useEffect(() => { if (trial && !noticeSeen('report')) { markNotice('report'); setNote(true); } }, [trial]);
  if (!isProv) return null;
  // Booking reports are for every provider tier (owner's call): monthly for all, weekly added on Platinum.
  const mine = bookings.filter((b) => b.providerOwnerId === user.id);
  const calc = (days: number) => {
    const from = Date.now() - days * 86400000;
    const list = mine.filter((b) => new Date(b.createdAt).getTime() >= from);
    const confirmed = list.filter((b) => b.status === 'confirmed' || b.status === 'admin_approved');
    return {
      received: list.length,
      confirmed: confirmed.length,
      rejected: list.filter((b) => b.status === 'rejected').length,
      value: confirmed.reduce((n, b) => n + (b.estimatedTotalEgp || 0), 0),
    };
  };
  const periods = tier === 'platinum' ? [{ t: 'تقرير الأسبوع (آخر 7 أيام)', d: 7 }, { t: 'تقرير الشهر (آخر 30 يومًا)', d: 30 }] : [{ t: 'تقرير الشهر (آخر 30 يومًا)', d: 30 }];
  return (
    <section dir="rtl" className="rounded-2xl border border-[#E8DCF3] bg-white p-5 space-y-4" data-testid="provider-report">
      <div className="flex items-center gap-2 text-[#5B3278] font-bold text-sm">
        <BarChart3 className="w-4 h-4" />
        <span>تقارير الحجوزات{sub ? ` · ${sub.planNameAr}` : ''}</span>
        {trial && <TierTag tier="platinum" open className="mr-auto" />}
      </div>
      {tier !== 'platinum' && <p className="text-[11px] text-[#7A6A88]">التقرير الأسبوعي متاح في الباقة البلاتينية.</p>}
      {note && <TrialNoticeModal tier="platinum" feature="تقارير الحجوزات الأسبوعية والشهرية" onClose={() => setNote(false)} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {periods.map((p) => {
          const r = calc(p.d);
          return (
            <div key={p.d} className="rounded-xl bg-[#F8F3FC] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#5E4D6B]">{p.t}</p>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div><p className="text-xl font-bold text-[#24172E]">{r.received}</p><p className="text-[11px] text-[#6B5A78]">طلب حجز وارد</p></div>
                <div><p className="text-xl font-bold text-[#24172E]">{r.confirmed}</p><p className="text-[11px] text-[#6B5A78]">حجز مؤكد</p></div>
                <div><p className="text-xl font-bold text-[#24172E]">{r.rejected}</p><p className="text-[11px] text-[#6B5A78]">مرفوض</p></div>
                <div><p className="text-sm font-bold text-[#24172E] pt-1.5">{formatEgp(r.value)}</p><p className="text-[11px] text-[#6B5A78]">قيمة الحجوزات المؤكدة</p></div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
