import React from 'react';
import { createPortal } from 'react-dom';
import { Gift } from 'lucide-react';
import { TierTag } from './TierFrame';
import type { MembershipFrameTier } from '../types/velora';

/** Centered notice for a provider on the free trial who just used a feature that belongs to a paid package. */
export const TrialNoticeModal: React.FC<{ tier: MembershipFrameTier; feature: string; onClose: () => void }> = ({ tier, feature, onClose }) => createPortal(
  <div className="fixed inset-0 z-[300] flex items-center justify-center p-5 bg-[#1B0F26]/60 backdrop-blur-sm" dir="rtl" role="dialog" aria-modal="true" data-testid="trial-notice" onClick={onClose}>
    <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E8DCF3] shadow-2xl p-6 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
      <div className="mx-auto w-14 h-14 rounded-full bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center"><Gift className="w-7 h-7" /></div>
      <h3 className="text-lg font-bold text-[#24172E]">هدية ترحيب من فيلورا</h3>
      <div className="flex justify-center"><TierTag tier={tier} open /></div>
      <p className="text-sm text-[#5E4D6B] leading-7">
        {feature} من مميزات باقة <b dir="ltr">{({ starter: 'VIP', royal: 'GOLD', platinum: 'PLATINUM', vip_couple: 'COUPLE VIP', premium_couple: 'PREMIUM' } as Record<string, string>)[tier] || ''}</b>، وإحنا فتحناها لك بالكامل علشان تجربها براحتك خلال {tier === 'starter' || tier === 'royal' || tier === 'platinum' ? '7 أيام' : 'يومين'} التجربة المجانية.
        <br />استمتع بيها، ولما تعجبك تقدر تشترك في الباقة وتكمل معاها.
      </p>
      <button type="button" onClick={onClose} className="w-full rounded-2xl bg-[#5B3278] text-white py-3 text-sm font-bold">يلا نجرّب</button>
    </div>
  </div>,
  document.body
);

export const noticeSeen = (k: string) => { try { return sessionStorage.getItem('velora_tn_' + k) === '1'; } catch { return false; } };
export const markNotice = (k: string) => { try { sessionStorage.setItem('velora_tn_' + k, '1'); } catch { /* ignore */ } };
