import React, { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import type { UserSubscriptionRecord } from '../types/velora';
import { Lock, BadgeCheck, Building2, Camera, Crown, Gem, Heart, Layers, Sparkles, Star } from 'lucide-react';
import type { MembershipFrameTier } from '../types/velora';

/** Frame classes per membership tier: higher tiers are visibly stronger. */
export function tierFrameClass(tier?: MembershipFrameTier): string {
  switch (tier) {
    case 'starter': // lilac: single clean ring
      return 'outline outline-[3px] outline-[#9AA0AD] outline-offset-0 shadow-[0_0_0_5px_rgba(200,205,214,.35),0_10px_24px_-12px_rgba(90,98,115,.55)]';
    case 'royal': // gold: ring + soft gold halo
      return 'outline outline-[4px] outline-[#C9A24B] outline-offset-0 shadow-[0_0_0_7px_rgba(201,162,75,.2),0_16px_34px_-12px_rgba(201,162,75,.65)]';
    case 'platinum': // deep purple + silver double ring
      return 'outline outline-[5px] outline-[#B3122A] outline-offset-0 shadow-[0_0_0_4px_#fff,0_0_0_9px_rgba(179,18,42,.35),0_18px_40px_-12px_rgba(179,18,42,.6)]';
    case 'vip_couple': // rose
      return 'outline outline-[4px] outline-[#AEB6C4] outline-offset-0 shadow-[0_0_0_6px_rgba(174,182,196,.28),0_14px_30px_-12px_rgba(120,130,150,.6)]';
    case 'premium_couple': // wine + rose gold double ring
      return 'outline outline-[5px] outline-[#6E1F45] outline-offset-0 shadow-[0_0_0_4px_#fff,0_0_0_9px_#D8A48F,0_18px_40px_-12px_rgba(110,31,69,.6)]';
    default:
      return '';
  }
}

/** Small groom + bride figures (groom in suit, bride in gown) used for the Premium frame. */
const CoupleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 28 20" className={className} fill="currentColor" aria-hidden="true">
    <circle cx="8" cy="3.2" r="2.4" />
    <path d="M5 7h6l1 6H9.6V19H6.4v-6H4z" />
    <circle cx="20" cy="3.2" r="2.4" />
    <path d="M20 6.4c-1.6 0-2.6.9-2.8 2.4L14.6 19h10.8l-2.6-10.2C22.6 7.3 21.6 6.4 20 6.4z" />
  </svg>
);

const BADGE: Record<string, { cls: string; Icon: React.ElementType; fallback: string }> = {
  starter: { cls: 'bg-[#EEF0F4] text-[#3B4252] border-[#9AA0AD]', Icon: Star, fallback: 'شريك' },
  royal: { cls: 'bg-[#7A4A9E] text-white border-[#7A4A9E]', Icon: Crown, fallback: 'شريك ملكي' },
  platinum: {
    cls: 'bg-gradient-to-l from-[#6E0A18] via-[#B3122A] to-[#E04A5A] text-white border-[#B3122A]',
    Icon: Gem,
    fallback: 'شريك بلاتيني',
  },
  vip_couple: { cls: 'bg-[#8F98A8] text-white border-[#8F98A8]', Icon: Sparkles, fallback: 'VIP' },
  premium_couple: { cls: 'bg-[#6E1F45] text-white border-[#6E1F45]', Icon: CoupleIcon, fallback: 'بريميوم' },
};

export const TierBadge: React.FC<{ tier?: MembershipFrameTier; label?: string; className?: string }> = ({
  tier,
  label,
  className = '',
}) => {
  const b = tier ? BADGE[tier] : undefined;
  if (!b) return null;
  const Icon = b.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${b.cls} ${className}`}
    >
      <Icon className="h-3 w-3" />
      <span>{label || b.fallback}</span>
    </span>
  );
};

const BAND: Record<string, { cls: string; Icon: React.ElementType; fallback: string }> = {
  starter: { cls: 'bg-gradient-to-l from-[#9AA0AD] via-[#DDE1E8] to-[#A9AFBC] text-[#1F2430]', Icon: Star, fallback: 'مشترك · باقة البداية' },
  royal: { cls: 'bg-gradient-to-l from-[#A67C1E] via-[#E3C26B] to-[#B8892B] text-[#2A1A05]', Icon: Crown, fallback: 'مشترك · النمو الملكي' },
  platinum: { cls: 'bg-gradient-to-l from-[#6E0A18] via-[#B3122A] to-[#E04A5A] text-white', Icon: Gem, fallback: 'مشترك · الشريك البلاتيني' },
  vip_couple: { cls: 'bg-gradient-to-l from-[#A83B6F] to-[#D9768F] text-white', Icon: Sparkles, fallback: 'مشترك · الباقة الجولد' },
  premium_couple: { cls: 'bg-gradient-to-l from-[#4A1230] via-[#8A2D5A] to-[#D8A48F] text-white', Icon: CoupleIcon, fallback: 'مشترك · بريميوم' },
};

/** Full-width strip at the top of a card: says plainly "this one is subscribed to a package". */
export const TierBand: React.FC<{ tier?: MembershipFrameTier; label?: string; plain?: boolean; track?: PlanTrack }> = ({ tier, label, plain, track }) => {
  const b = tier ? BAND[tier] : undefined;
  if (!b) return null;
  const Icon = track === 'photographer' ? Camera : track === 'venue' ? Building2 : track === 'combo' ? Layers : b.Icon;
  return (
    <div className={`flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-extrabold tracking-wide ${b.cls}`} data-testid="tier-band">
      <Icon className="h-3.5 w-3.5" />
      <span>{plain && label ? label : label ? `مشترك · ${label}` : b.fallback}</span>
    </div>
  );
};

export type PlanTrack = 'photographer' | 'venue' | 'services' | 'couple' | 'combo';

/** Which track a plan belongs to, from its id (plan-photo-*, plan-venue-*, plan-provider-* = other services, plan-client-*). */
export function trackOfPlan(planId?: string): PlanTrack {
  if (!planId) return 'services';
  if (planId.startsWith('plan-combo')) return 'combo';
  if (planId.startsWith('plan-photo-')) return 'photographer';
  if (planId.startsWith('plan-venue-')) return 'venue';
  if (planId.startsWith('plan-client-')) return 'couple';
  return 'services';
}

const EN_TIER: Record<string, string> = { starter: 'VIP', royal: 'GOLD', platinum: 'PLATINUM', vip_couple: 'COUPLE VIP', premium_couple: 'PREMIUM' };
const TIER_INK: Record<string, string> = { starter: '#7B8392', royal: '#B8892B', platinum: '#B3122A', vip_couple: '#8F98A8', premium_couple: '#6E1F45' };

/** Two figures hugging, with a tiny pulsing heart. */
const HugIcon: React.FC<{ className?: string; heart?: string }> = ({ className, heart = '#fff' }) => (
  <svg viewBox="0 0 30 22" className={className} fill="currentColor" aria-hidden="true">
    <circle cx="10" cy="5" r="2.6" />
    <circle cx="20" cy="5" r="2.6" />
    <path d="M5.5 20c0-5 1.6-9.4 4.5-9.4 1 0 1.8.4 2.4 1 .6-.6 1.4-1 2.6-1s2 .4 2.6 1c.6-.6 1.4-1 2.4-1 2.9 0 4.5 4.400 4.500 9.400z" />
    <path className="velora-heart" d="M15 14.800c-2-1.500-3-2.500-3-3.600 0-.9.7-1.500 1.500-1.500.6 0 1.200.3 1.500.9.300-.6.900-.9 1.500-.9.800 0 1.500.6 1.500 1.500 0 1.100-1 2.100-3 3.600z" fill="#fff" />
  </svg>
);

/**
 * Mark drawn on the frame itself: a camera chip with viewfinder corners for photographers,
 * a hall chip for venues, each carrying the tier name in English. Needs a `relative` parent.
 */
export const TierMark: React.FC<{ tier?: MembershipFrameTier; track?: PlanTrack }> = ({ tier, track }) => {
  const couple = tier === 'vip_couple' || tier === 'premium_couple';
  if (!tier || (!couple && track !== 'photographer' && track !== 'venue' && track !== 'combo') || !EN_TIER[tier]) return null;
  const ink = TIER_INK[tier];
  const Icon = tier === 'vip_couple' ? Heart : tier === 'premium_couple' ? HugIcon : track === 'combo' ? Layers : track === 'photographer' ? Camera : Building2;
  const corner = 'absolute w-4 h-4 pointer-events-none';
  return (
    <div className="absolute inset-0 pointer-events-none z-10" data-testid="tier-mark" aria-hidden="true">
      {track === 'photographer' && (
        <>
          <span className={`${corner} top-2.5 left-2.5 border-t-2 border-l-2 rounded-tl`} style={{ borderColor: ink }} />
          <span className={`${corner} top-2.5 right-2.5 border-t-2 border-r-2 rounded-tr`} style={{ borderColor: ink }} />
          <span className={`${corner} bottom-2.5 left-2.5 border-b-2 border-l-2 rounded-bl`} style={{ borderColor: ink }} />
          <span className={`${corner} bottom-2.5 right-2.5 border-b-2 border-r-2 rounded-br`} style={{ borderColor: ink }} />
        </>
      )}
      <span
        className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold tracking-[.14em] border-2"
        style={{ color: ink, borderColor: ink, direction: 'ltr' }}
      >
        <Icon className={tier === 'premium_couple' ? 'h-5 w-7 velora-hug' : 'h-3 w-3'} />
        {tier === 'royal' && <Star className="h-3 w-3" fill="currentColor" />}
        {tier === 'platinum' && <Gem className="h-3 w-3" />}
        {EN_TIER[tier]}
      </span>
    </div>
  );
};

const RING: Record<string, string> = {
  starter: '#9AA0AD',
  royal: '#C9A24B',
  platinum: '#B3122A',
  vip_couple: '#A9B1C0',
  premium_couple: '#6E1F45',
};

export type TierTrack = 'venue' | 'photographer' | 'service' | 'combo';
/** Category icon for non-couple tiers: hall, camera, services, bundle. Couples keep heart / hugging couple. */
const CatIcon: React.FC<{ track?: string; style?: React.CSSProperties; className?: string; strokeWidth?: number }> = ({ track, ...r }) => {
  const I = track === 'venue' ? Building2 : track === 'photographer' ? Camera : track === 'combo' ? Layers : Sparkles;
  return <I {...r} />;
};

/** Avatar with a ring in the plan colour and a verified-style check badge, so subscribers stand out. */
export const AvatarRing: React.FC<{ tier?: MembershipFrameTier; track?: string; children: React.ReactNode; size?: number; className?: string }> = ({
  tier,
  track,
  children,
  size = 24,
  className = '',
}) => {
  const c = tier ? RING[tier] : undefined;
  if (!c || !tier) return <span className={`inline-flex ${className}`}>{children}</span>;
  const double = tier === 'platinum' || tier === 'vip_couple' || tier === 'premium_couple';
  const w = size >= 48 ? 3 : 2;
  const ring = double ? `0 0 0 ${w}px #fff, 0 0 0 ${w * 2}px ${c}` : `0 0 0 ${w}px ${c}`;
  const glow = tier === 'premium_couple' ? `, 0 0 14px 2px ${c}66` : tier === 'royal' ? `, 0 0 10px 1px ${c}55` : '';
  const hug = tier === 'premium_couple';
  const badge = Math.max(hug ? 18 : 14, Math.round(size * (hug ? 0.52 : 0.42)));
  const ico = Math.round(badge * 0.62);
  const white = { color: '#fff' } as const;
  return (
    <span className={`relative inline-flex shrink-0 rounded-full ${className}`} style={{ boxShadow: ring + glow, padding: 0 }} data-testid="avatar-ring" data-tier={tier}>
      {children}
      <span
        className="absolute -bottom-1.5 -right-1.5 flex items-center justify-center rounded-full border-2 border-white"
        style={{ width: badge, height: badge, background: c }}
      >
        {tier !== 'vip_couple' && tier !== 'premium_couple' && <CatIcon track={track} style={{ width: ico + 1, height: ico + 1, ...white }} strokeWidth={2.2} />}
        {tier === 'vip_couple' && <Heart style={{ width: ico, height: ico, ...white }} fill="#fff" strokeWidth={1.5} />}
        {tier === 'premium_couple' && <HugIcon className="velora-hug" heart={c} />}
      </span>
    </span>
  );
};

/** Tier pill shown under the account name: each tier has its own colours and icon. */
const PILL: Record<string, { bg: string; fg: string; bd: string; glow?: string }> = {
  starter: { bg: 'linear-gradient(135deg,#F4F5F8,#E3E6EC)', fg: '#4B5363', bd: '#B9BFCB' },
  royal: { bg: 'linear-gradient(135deg,#FFF4D2,#F3D989)', fg: '#7A560C', bd: '#C9A24B', glow: '0 0 12px rgba(201,162,75,.45)' },
  platinum: { bg: 'linear-gradient(135deg,#FFE9EC,#F7B9C2)', fg: '#8E0E22', bd: '#B3122A', glow: '0 0 12px rgba(179,18,42,.30)' },
  vip_couple: { bg: 'linear-gradient(135deg,#FFFFFF,#D5DAE3 50%,#F4F6F9)', fg: '#3F4859', bd: '#A9B1C0', glow: '0 0 12px rgba(169,177,192,.65)' },
  premium_couple: { bg: 'linear-gradient(135deg,#2B1034,#5A1B3D)', fg: '#FBE0EC', bd: '#C4568A', glow: '0 0 16px rgba(196,86,138,.55)' },
};
export const TierPill: React.FC<{ tier?: MembershipFrameTier; track?: string; className?: string }> = ({ tier, track, className = '' }) => {
  const p = tier ? PILL[tier] : undefined;
  if (!tier || !p || !EN_TIER[tier]) return null;
  const ic = 'h-3.5 w-3.5';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[11px] font-extrabold tracking-[.14em] ${className}`}
      style={{ background: p.bg, color: p.fg, borderColor: p.bd, boxShadow: p.glow, direction: 'ltr' }}
      data-testid="tier-pill"
      data-tier={tier}
    >
      {tier !== 'vip_couple' && tier !== 'premium_couple' && <CatIcon track={track} className={ic} />}
      {tier === 'vip_couple' && <Heart className={ic} fill="currentColor" />}
      {tier === 'premium_couple' && <HugIcon className="h-4 w-6 velora-hug" heart="#C4568A" />}
      {EN_TIER[tier]}
    </span>
  );
};

/** Marks which package a feature belongs to ("الميزة دي تبع باقة GOLD"). `open` = unlocked by the free trial. */
export const TierTag: React.FC<{ tier: MembershipFrameTier; open?: boolean; className?: string }> = ({ tier, open, className = '' }) => {
  const p = PILL[tier];
  if (!p || !EN_TIER[tier]) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${className}`}
      style={{ background: p.bg, color: p.fg, borderColor: p.bd }}
      data-testid="tier-tag"
      data-tier={tier}
    >
      {!open && <Lock className="h-3 w-3" />}
      {open ? <>من مميزات باقات فيلورا<Sparkles className="h-3 w-3" /> متاحة في فترتك التجريبية</> : <>الميزة دي تبع باقة <span dir="ltr" style={{ letterSpacing: '.08em' }}>{EN_TIER[tier]}</span></>}
    </span>
  );
};

/** VÉLORA management avatar: purple double ring with a gold V badge. Distinct from the tier frames. */
export const AdminAvatarRing: React.FC<{ children: React.ReactNode; size?: number }> = ({ children, size = 24 }) => {
  const badge = Math.max(13, Math.round(size * 0.42));
  const w = size >= 48 ? 3 : 2;
  return (
    <span
      className="relative inline-flex shrink-0 rounded-full"
      style={{ boxShadow: `0 0 0 ${w}px #fff, 0 0 0 ${w * 2}px #5B3278, 0 0 0 ${w * 2 + 1}px #D9B45A` }}
      data-testid="admin-avatar-ring"
    >
      {children}
      <span
        className="absolute -bottom-1.5 -right-1.5 flex items-center justify-center rounded-full font-display font-extrabold text-white"
        style={{ width: badge, height: badge, fontSize: Math.round(badge * 0.62), background: 'linear-gradient(135deg,#5B3278,#3B1D52)', border: '1.5px solid #D9B45A', lineHeight: 1 }}
      >
        V
      </span>
    </span>
  );
};

/** The signed-in user's live subscription (active and not expired), refreshed once per minute. */
export function useMySubscription(userId?: string): UserSubscriptionRecord | null {
  const [sub, setSub] = useState<UserSubscriptionRecord | null>(null);
  useEffect(() => {
    if (!userId) {
      setSub(null);
      return;
    }
    let off = false;
    const run = () =>
      apiFetch<{ subscriptions: UserSubscriptionRecord[] }>('/api/subscriptions/mine')
        .then((r) => {
          if (off) return;
          const t = Date.now();
          const live = (r.subscriptions || []).filter((x) => x.status === 'active' && x.endsAt && new Date(x.endsAt).getTime() > t);
          live.sort((a, b) => new Date(b.endsAt || 0).getTime() - new Date(a.endsAt || 0).getTime());
          setSub(live[0] || null);
        })
        .catch(() => {});
    void run();
    const iv = window.setInterval(run, 120000);
    return () => {
      off = true;
      window.clearInterval(iv);
    };
  }, [userId]);
  return sub;
}

export const PLAN_TRACK: Record<string, TierTrack> = {
  'plan-venue-starter': 'venue', 'plan-venue-royal': 'venue', 'plan-venue-platinum': 'venue',
  'plan-photo-starter': 'photographer', 'plan-photo-royal': 'photographer', 'plan-photo-platinum': 'photographer',
  'plan-combo2-starter': 'combo', 'plan-combo2-royal': 'combo', 'plan-combo2-platinum': 'combo',
  'plan-combo3-starter': 'combo', 'plan-combo3-royal': 'combo', 'plan-combo3-platinum': 'combo',
  'plan-provider-starter': 'service', 'plan-provider-royal': 'service', 'plan-provider-platinum': 'service',
};

export const PLAN_FRAME: Record<string, MembershipFrameTier> = {
  'plan-provider-starter': 'starter',
  'plan-provider-royal': 'royal',
  'plan-provider-platinum': 'platinum',
  'plan-venue-starter': 'starter',
  'plan-venue-royal': 'royal',
  'plan-venue-platinum': 'platinum',
  'plan-photo-starter': 'starter',
  'plan-photo-royal': 'royal',
  'plan-photo-platinum': 'platinum',
  'plan-combo2-starter': 'starter',
  'plan-combo2-royal': 'royal',
  'plan-combo2-platinum': 'platinum',
  'plan-combo3-starter': 'starter',
  'plan-combo3-royal': 'royal',
  'plan-combo3-platinum': 'platinum',
  'plan-client-vip': 'vip_couple',
  'plan-client-premium': 'premium_couple',
};
