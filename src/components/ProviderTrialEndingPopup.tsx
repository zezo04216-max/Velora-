import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles } from 'lucide-react';
import { VELORA_WHATSAPP } from '../config/contact';
import { goTo } from '../utils/nav';
import { providerTrialEndOf, isProviderTrialLive } from '../config/trial';

const PROVIDER_ROLES = ['venue_owner', 'photographer', 'service_provider'];
const DAY = 86400000;

/** Mid-screen popup for a provider whose free month ends in two days or less. Shown once per day per browser session. */
export const ProviderTrialEndingPopup: React.FC<{ user: { id: string; role: string; trialStartMs?: number } | null }> = ({ user }) => {
  const key = user ? 'velora_tend_' + user.id + '_' + new Date().toDateString() : '';
  const [closed, setClosed] = useState(() => { try { return !!key && sessionStorage.getItem(key) === '1'; } catch { return false; } });
  if (!user || closed || !PROVIDER_ROLES.includes(user.role) || !isProviderTrialLive(user.trialStartMs)) return null;
  const left = providerTrialEndOf(user.trialStartMs) - Date.now();
  if (left > 2 * DAY) return null;
  const close = () => { try { sessionStorage.setItem(key, '1'); } catch { /* ignore */ } setClosed(true); };
  const days = Math.ceil(left / DAY);
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-5 bg-[#1B0F26]/60 backdrop-blur-sm" dir="rtl" role="dialog" aria-modal="true" data-testid="trial-ending-popup" onClick={close}>
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E8DCF3] shadow-2xl p-6 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto w-14 h-14 rounded-full bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center"><Sparkles className="w-7 h-7" /></div>
        <h3 className="text-lg font-bold text-[#24172E]">{days <= 1 ? 'فاضل أقل من يوم على انتهاء فترتك التجريبية' : 'فاضل يومين على انتهاء فترتك التجريبية'}</h3>
        <p className="text-sm text-[#5E4D6B] leading-7">شكرًا إنك اخترت فيلورا وجرّبت مميزاتها معانا يسعدنا إن إعلانك كان معانا الأيام دي. وقت ما تحب، تقدر تتعرف على باقاتنا وتختار اللي يناسبك، من غير أي التزام.</p>
        <button type="button" onClick={() => { close(); goTo('packages', 'plans'); }} className="w-full rounded-2xl bg-[#5B3278] text-white py-3 text-sm font-bold">نتعرف على الباقات</button>
        <a href={`https://wa.me/${VELORA_WHATSAPP}?text=${encodeURIComponent('أهلًا فيلورا، محتاج وقت أكتر في الفترة التجريبية لإعلاني. ممكن تمديد؟')}`} target="_blank" rel="noopener noreferrer" data-testid="trial-extend" onClick={close} className="block w-full rounded-2xl border border-[#E8DCF3] text-[#5B3278] py-2.5 text-sm font-bold">محتاج وقت أكتر؟ اطلب تمديد الفترة التجريبية</a>
        <button type="button" onClick={close} className="w-full rounded-2xl bg-[#F3ECF9] text-[#5B3278] py-2.5 text-sm font-bold">شكرًا، كمّل تجربتك</button>
      </div>
    </div>,
    document.body
  );
};
