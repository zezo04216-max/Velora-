import { spotlight } from '../utils/spotlight';
import { InvitationAudioEditor } from './InvitationAudioEditor';
import { GuestInviteSender } from './GuestInviteSender';
import { goTo } from '../utils/nav';
import { isTrialLive, trialEndOf } from '../config/trial';
import { TrialNoticeModal, noticeSeen, markNotice } from './TrialNoticeModal';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Lock,
  ExternalLink,
  Mail,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  Camera,
} from 'lucide-react';
import type { UserSubscriptionRecord,
  ElectronicInvitationRecord,
  InvitationDesignId,
  InvitationRsvpRecord,
  InvitationStats,
  UserProfile,
} from '../types/velora';
import { apiFetch, uploadImageFile } from '../utils/api';
import { VELORA_PRESET_PHOTOS, resolveMediaUrl } from '../utils/veloraAssets';
import { PREMIUM_DESIGN_IDS, INVITATION_DESIGNS, buildInvitationUrl, formatEgp } from '../utils/veloraLogic';
import { FitToScreen } from './FitToScreen';
import { InvitationCardRenderer, InvitationCardThumb } from './InvitationCardRenderer';
import { motion } from 'motion/react';
import { TrialRequestCard } from './TrialRequestCard';
import { CinematicTabPanel } from './CinematicMotion';

interface InvitationsViewProps {
  invitations: ElectronicInvitationRecord[];
  user: UserProfile | null;
  onInvitationCreated: (inv: ElectronicInvitationRecord) => void;
  onInvitationDeleted: (id: string) => void;
  onOpenGuestLink: (slug: string) => void;
  onRequireAuth: () => void;
  onGoPackages?: () => void;
}

const SUB_MSG = 'برجاء الاشتراك في الباقة الجولد';
const PREMIUM_MSG = 'برجاء الاشتراك في باقة بريميوم (1000 ج.م)';

export const InvitationsView: React.FC<InvitationsViewProps> = ({
  invitations,
  user,
  onInvitationCreated,
  onInvitationDeleted,
  onOpenGuestLink,
  onRequireAuth,
  onGoPackages,
}) => {
  const [designId, setDesignId] = useState<InvitationDesignId>('blushpeony');
  const [replayKey, setReplayKey] = useState(0);
  const [groomName, setGroomName] = useState('');
  const [brideName, setBrideName] = useState('');
  const [weddingDate, setWeddingDate] = useState(() => new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10));
  const [weddingTime, setWeddingTime] = useState('19:25');
  const [venueName, setVenueName] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [invitationText, setInvitationText] = useState(
    'يسعدنا حضوركم ومشاركتكم أجمل لحظاتنا في ليلة العمر.'
  );
  const [couplePhoto, setCouplePhoto] = useState('');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [copiedSlug, setCopiedSlug] = useState('');
  const [templatePrices, setTemplatePrices] = useState<Record<InvitationDesignId, number>>({
    royal: INVITATION_DESIGNS.royal.priceEgp,
    luxury: INVITATION_DESIGNS.luxury.priceEgp,
    romantic: INVITATION_DESIGNS.romantic.priceEgp,
    classic: INVITATION_DESIGNS.classic.priceEgp,
    modern: INVITATION_DESIGNS.modern.priceEgp,
    floral: INVITATION_DESIGNS.floral.priceEgp,
    minimal: INVITATION_DESIGNS.minimal.priceEgp,
    lavender: 0,
    roses: 0,
    arches: 0,
    sage: 0,
    noirgold: 0,
    sagewreath: 0,
    redroses: 0,
    bluegold: 0,
    lilacbloom: 0,
    blushpeony: 0,
  });

  // Inspect RSVPs for selected invitation
  const [selectedStatsSlug, setSelectedStatsSlug] = useState<string>(
    invitations[0]?.slug || ''
  );
  const [rsvps, setRsvps] = useState<InvitationRsvpRecord[]>([]);
  const [liveStats, setLiveStats] = useState<InvitationStats | null>(null);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [rsvpError, setRsvpError] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState<'all' | 'attending' | 'declined' | 'messages'>('all');
  const [rsvpQuery, setRsvpQuery] = useState('');

  const [hasSubReal, setHasSub] = useState(false);
  const [subLoaded, setSubLoaded] = useState(false);
  const [subEndsAt, setSubEndsAt] = useState(0);
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);
  useEffect(() => { const f = () => setNarrow(window.innerWidth < 640); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const [trialNow, setTrialNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setTrialNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const trialEnd = trialEndOf(user?.trialStartMs);
  const trialLeft = Math.max(0, trialEnd - trialNow);
  const trialActive = Boolean(user) && !hasSubReal && isTrialLive(user?.trialStartMs, trialNow);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const trialDays = Math.floor(trialLeft / 86400000);
  const trialClock = `${pad2(Math.floor(trialLeft / 3600000) % 24)}:${pad2(Math.floor(trialLeft / 60000) % 60)}:${pad2(Math.floor(trialLeft / 1000) % 60)}`;
  const hasSub = hasSubReal || trialActive;
  const [hasPremium, setHasPremium] = useState(false);
  const [note, setNote] = useState<null | { tier: 'vip_couple' | 'premium_couple'; feature: string; then?: () => void }>(null);
  const trialNotice = (tier: 'vip_couple' | 'premium_couple', feature: string, then: () => void) => {
    if (trialActive && !noticeSeen(tier)) { markNotice(tier); setNote({ tier, feature, then }); } else then();
  };
  const [hasCards, setHasCards] = useState(false);
  const [subMsg, setSubMsg] = useState('');
  const [premOpen, setPremOpen] = useState(true);
  const [premWarn, setPremWarn] = useState(false);
  useEffect(() => {
    if (!user) {
      setHasSub(false);
      return;
    }
    apiFetch<{ subscriptions: UserSubscriptionRecord[] }>('/api/subscriptions/mine')
      .then((res) => {
        const now = Date.now();
        const live = (res?.subscriptions || []).filter(
          (x) => x.status === 'active' && x.audience === 'client' && (!x.endsAt || new Date(x.endsAt).getTime() > now)
        );
        setHasSub(live.length > 0);
        setSubEndsAt(Math.max(0, ...live.map((x) => (x.endsAt ? new Date(x.endsAt).getTime() : 0))));
        setSubLoaded(true);
        setHasPremium(live.some((x) => x.planId === 'plan-client-premium'));
        setHasCards(live.some((x) => x.planId === 'plan-client-premium'));
      })
      .catch(() => { setHasSub(false); setSubLoaded(true); });
  }, [user]);

  useEffect(() => {
    apiFetch<{ templatePrices: Record<InvitationDesignId, number> }>('/api/invitation-pricing')
      .then((res) => {
        if (res?.templatePrices) setTemplatePrices((prev) => ({ ...prev, ...res.templatePrices }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (invitations.length === 0) return;
    if (!selectedStatsSlug || !invitations.some((i) => i.slug === selectedStatsSlug)) {
      setSelectedStatsSlug(invitations[0].slug);
    }
  }, [invitations, selectedStatsSlug]);

  const fetchSelectedRsvps = useCallback(async (slugToLoad: string) => {
    if (!slugToLoad) return;
    setRsvpLoading(true);
    setRsvpError('');
    try {
      const res = await apiFetch<{
        invitation: ElectronicInvitationRecord;
        stats: InvitationStats;
        rsvps: InvitationRsvpRecord[];
      }>(`/api/invitations/${encodeURIComponent(slugToLoad)}`);
      setRsvps(res.rsvps || []);
      setLiveStats(res.stats || res.invitation?.stats || null);
    } catch (err) {
      setRsvpError(err instanceof Error ? err.message : 'تعذر تحميل سجل ردود المدعوين.');
    } finally {
      setRsvpLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedStatsSlug) return;
    void fetchSelectedRsvps(selectedStatsSlug);
    const interval = window.setInterval(() => {
      void fetchSelectedRsvps(selectedStatsSlug);
    }, 6000);
    return () => window.clearInterval(interval);
  }, [selectedStatsSlug, user?.id, invitations.length, fetchSelectedRsvps]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setCouplePhoto(url);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!hasSub) {
      if (onGoPackages) goTo('packages', 'plans');
      else setSubMsg(SUB_MSG);
      return;
    }
    setSaving(true);
    setFeedback('');
    try {
      const res = await apiFetch<{ invitation: ElectronicInvitationRecord }>('/api/invitations', {
        method: 'POST',
        body: JSON.stringify({
          designId,
          groomName,
          brideName,
          weddingDate,
          weddingTime,
          venueName,
          mapUrl,
          invitationText,
          couplePhoto,
          contactPhone,
        }),
      });
      onInvitationCreated(res.invitation);
      spotlight('inv-' + res.invitation.id);
      setSelectedStatsSlug(res.invitation.slug);
      setFeedback(
        res.invitation.paymentStatus === 'pending'
          ? 'تم حفظ الدعوة. سيتواصل معك فريق VÉLORA لتأكيد الاشتراك، وبعدها يعمل رابط الدعوة للمدعوين.'
          : 'تم إنشاء الدعوة وحفظها! يمكنك الآن نسخ رابطها ومشاركته مع جميع المدعوين.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'تعذر حفظ الدعوة.');
    } finally {
      setSaving(false);
    }
  };

  const copyShareUrl = async (slug: string) => {
    const fullUrl = buildInvitationUrl(window.location.origin, slug);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(''), 2500);
    } catch {
      setFeedback(fullUrl);
    }
  };

  const selectedInvitation =
    invitations.find((i) => i.slug === selectedStatsSlug) || invitations[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 space-y-6 sm:space-y-10">
      {/* Studio Header */}
      <div className="space-y-1.5 border-b border-[#E8DCF3] pb-5">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B3278]">
          <Mail className="w-4 h-4" />
          <span>استوديو الدعوات الإلكترونية الفاخرة</span>
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#24172E]">
          صمّم دعوتك الإلكترونية وشاركها فورًا
        </h1>
        <p className="text-sm text-[#5E4D6B]">
          11 تصميمًا مختلفًا مع معاينة حية، عداد تنازلي مباشر، ورابط مستقل يفتح للضيوف بدون تسجيل
        </p>
      </div>

      {user && user.role !== 'admin' && subLoaded && !hasSubReal && !trialActive && !user.trialStartMs && <TrialRequestCard user={{ id: user.id, name: user.name }} />}

      {trialActive && (
        <div data-testid="trial-countdown" className="rounded-2xl border border-[#E8DCF3] bg-[#F3ECF9] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-[#24172E]">الدعوات مجانية لمدة يومين</span>
          <span className="text-sm text-[#5B3278]">تنتهي فترة حسابك المجانية بعد: <b dir="ltr" className="tabular-nums">{trialDays > 0 ? `${trialDays} يوم ` : ''}{trialClock}</b></span>
        </div>
      )}

      {user && subLoaded && hasSubReal && subEndsAt > 0 && (
        <div data-testid="sub-expiry-note" className="rounded-2xl border border-[#E8DCF3] bg-[#FAF7FD] px-4 py-3 text-xs text-[#5E4D6B]">
          دعواتك تعمل للضيوف طوال مدة اشتراكك، حتى <b>{new Date(subEndsAt).toLocaleDateString('ar-EG')}</b>. بعد انتهاء الاشتراك تتوقف الدعوات حتى تجدّد، وبمجرد التجديد تعمل من جديد بنفس الرابط.
        </div>
      )}

      {/* Builder + Live Preview Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Controls */}
        <form onSubmit={handleSaveInvitation} className="lg:col-span-5 velora-card rounded-3xl p-6 space-y-5">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#24172E]">
              1. اختر تصميم الدعوة (اسحب لرؤية المزيد)
            </label>
            <div className="flex gap-2 overflow-x-auto snap-x pb-2 -mx-1 px-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 lg:grid-cols-2 sm:gap-2.5 sm:overflow-visible">
              {(Object.keys(INVITATION_DESIGNS) as InvitationDesignId[]).filter((id) => !PREMIUM_DESIGN_IDS.includes(id)).map((id) => {
                const d = INVITATION_DESIGNS[id];
                const active = designId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => trialNotice('vip_couple', 'تصاميم الدعوات الإلكترونية', () => {
                      setDesignId(id);
                      setSubMsg(hasSub ? '' : SUB_MSG);
                    })}
                    className={`shrink-0 snap-start w-[96px] sm:w-auto p-1.5 sm:p-2.5 rounded-xl border text-right transition-all space-y-1 sm:space-y-1.5 ${
                      active
                        ? 'border-[#5B3278] bg-[#F3ECF9] ring-1 ring-[#5B3278]'
                        : 'border-[#E8DCF3] bg-white hover:bg-[#FAF7FD]'
                    }`}
                  >
                    <div className="flex justify-center">
                      <InvitationCardThumb designId={id} priceEgp={1} width={narrow ? 80 : 128} height={narrow ? 100 : 160} />
                    </div>
                    <div className="h-7 sm:h-8 flex items-center justify-center text-[10px] sm:text-xs font-bold text-[#24172E] text-center leading-tight overflow-hidden">{d.labelAr}</div>
                    <div className="flex items-center justify-between text-[10px] font-bold">
                      <span className="px-1 sm:px-1.5 py-0.5 rounded bg-[#FDF7EA] text-[9px] sm:text-[10px] mx-auto sm:mx-0 text-[#8E6F2D] border border-[#EAD6A5]">
                        {trialActive ? 'مجانية لمدة يومين' : 'مدفوعة'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            {note && <TrialNoticeModal tier={note.tier} feature={note.feature} onClose={() => { const t = note.then; setNote(null); t?.(); }} />}
            <div data-testid="premium-designs" className="rounded-2xl border border-[#C5A25D]/50 bg-gradient-to-b from-[#2A1740] to-[#160C24] p-3.5 space-y-3">
              <button type="button" onClick={() => setPremOpen((o) => !o)} aria-expanded={premOpen} className="w-full flex items-center justify-between gap-2 text-right">
                <span className="font-display text-base font-bold text-[#EAD4A0]">✦ تصاميم باقة بريميوم</span>
                <ChevronDown className={`w-4 h-4 shrink-0 text-[#C5A25D] transition-transform ${premOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {premOpen && (
                <div className="flex gap-2 overflow-x-auto snap-x pb-1">
                  {PREMIUM_DESIGN_IDS.map((id) => {
                    const d = INVITATION_DESIGNS[id];
                    const active = designId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-testid={`prem-${id}`}
                        onClick={() => {
                          if (!hasCards && !trialActive) { setDesignId(designId); setSubMsg(PREMIUM_MSG); setPremWarn(true); return; }
                          trialNotice('premium_couple', 'التصاميم المميزة وإرسال الدعوات للضيوف بالواتساب', () => {
                            setPremWarn(false);
                            setDesignId(id);
                            setSubMsg(hasSub ? '' : SUB_MSG);
                          });
                        }}
                        className={`shrink-0 snap-start w-[108px] sm:w-[130px] p-1.5 rounded-xl border text-right space-y-1 ${active ? 'border-[#C5A25D] bg-[#2F1B47] ring-1 ring-[#C5A25D]' : 'border-[#C5A25D]/35 bg-[#1D1030]'}`}
                      >
                        <div className="flex justify-center"><InvitationCardThumb designId={id} priceEgp={1} width={narrow ? 80 : 100} height={narrow ? 100 : 125} /></div>
                        <div className="h-9 flex items-center justify-center text-xs font-bold text-[#F4E9F7] text-center leading-tight overflow-hidden">{d.labelAr}</div>
                        <div className="text-center text-[11px] font-bold text-[#EAD4A0]">{hasCards || trialActive ? (trialActive && !hasCards ? 'مفتوحة في التجربة' : 'متاحة لباقتك') : (<span className="inline-flex items-center justify-center gap-1"><Lock className="w-3 h-3 shrink-0" aria-hidden="true" /> باقة بريميوم · 1000 ج.م</span>)}</div>
                      </button>
                    );
                  })}
                </div>
              )}
              {premWarn && !hasCards && (
                <div data-testid="premium-warn" className="rounded-xl border border-[#C5A25D]/40 bg-[#3A2158] px-3.5 py-3 text-sm font-bold text-[#F4E9F7] leading-relaxed flex items-center justify-between gap-2">
                  <span>{PREMIUM_MSG}</span>
                  <button type="button" onClick={() => goTo('packages', 'plans')} className="underline text-[#EAD4A0] shrink-0">صفحة الباقات</button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">اسم العريس</label>
              <input
                required
                value={groomName}
                onChange={(e) => setGroomName(e.target.value)}
                placeholder="اسم العريس"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">اسم العروسة</label>
              <input
                required
                value={brideName}
                onChange={(e) => setBrideName(e.target.value)}
                placeholder="اسم العروسة"
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">تاريخ الفرح</label>
              <input
                required
                type="date"
                value={weddingDate}
                onChange={(e) => setWeddingDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">الوقت</label>
              <input
                required
                type="time"
                value={weddingTime}
                onChange={(e) => setWeddingTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">اسم القاعة / المكان</label>
            <input
              required
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="اسم القاعة أو المكان"
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">رابط الخريطة</label>
            <input
              value={mapUrl}
              onChange={(e) => setMapUrl(e.target.value)}
              placeholder="https://maps.google.com/..."
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">
              رقم التواصل (يظهر عند تأكيد حضور الضيف لاستقبال صور الحفل)
            </label>
            <input
              required
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+20 10..."
              className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">نص الدعوة</label>
            <textarea
              rows={2}
              value={invitationText}
              onChange={(e) => setInvitationText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
            />
          </div>

          {/* Photo chooser or real file upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#5E4D6B]">صورة الدعوة (اختياري)</label>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3278] cursor-pointer hover:underline">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'جاري الرفع...' : 'رفع صورة من جهازك'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {VELORA_PRESET_PHOTOS.slice(0, 4).map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setCouplePhoto(p.key)}
                  className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 ${
                    couplePhoto === p.key ? 'border-[#5B3278]' : 'border-transparent'
                  }`}
                >
                  <img src={`/thumbs/${p.key.split('/').pop()!.replace('.jpg', '.webp')}`} alt={p.labelAr} loading="lazy" decoding="async" onError={(e) => { const im = e.currentTarget; if (im.dataset.fb !== '1') { im.dataset.fb = '1'; im.src = p.url; } }} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-xs font-semibold">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            data-testid="save-share-btn"
            className="w-full py-3.5 rounded-xl bg-[#5B3278] hover:bg-[#482461] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {saving ? 'جاري الحفظ...' : user && !hasSub ? 'برجاء الاشتراك' : 'حفظ الدعوة ومشاركتها'}
            </span>
          </button>
        </form>

        {/* Live Card Preview */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#5E4D6B]">
            <span className="font-bold text-[#5B3278]">معاينة حية للدعوة</span>
            <span className="tabular-nums">
              التصميم المختار: {INVITATION_DESIGNS[designId].labelAr}{trialActive ? ' — مجانية لمدة يومين (تنتهي الدعوة بعد يومين من إنشائها)' : ' — مدفوعة'}
            </span>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => { setReplayKey((k) => k + 1); document.getElementById('invite-live-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E8DCF3] bg-white text-[#5B3278] text-xs font-bold hover:bg-[#F3ECF9]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>إعادة تشغيل العرض</span>
            </button>
          </div>
          <div className="mx-auto" id="invite-live-preview" style={{ maxWidth: 420, scrollMarginTop: 72 }}>
          <FitToScreen chrome>
          <InvitationCardRenderer
            key={`${designId}-${replayKey}`}
            animate
            preview={trialActive || ((templatePrices[designId] || 0) > 0 && !hasSubReal && user?.role !== 'admin')}
            invitation={{
              designId,
              designPriceEgp: 1,
              groomName: groomName || 'اسم العريس',
              brideName: brideName || 'اسم العروسة',
              weddingDate,
              weddingTime,
              venueName,
              mapUrl,
              invitationText,
              couplePhoto,
            }}
          />
          </FitToScreen>
          </div>
        </div>
      </div>

      {/* Saved Invitations & RSVP Stats (Isolated strictly inside Invitations section) */}
      <section className="space-y-5 pt-4 border-t border-[#E8DCF3]">
        <h2 className="font-display text-2xl font-bold text-[#24172E]">
          الدعوات المحفوظة وإحصائيات الحضور ({invitations.length})
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {invitations.map((inv) => {
            const shareUrl = buildInvitationUrl(
              typeof window !== 'undefined' ? window.location.origin : '',
              inv.slug
            );
            const active = selectedInvitation?.id === inv.id;
            return (
              <div
                key={inv.id}
                data-spot={'inv-' + inv.id}
                className={`velora-card rounded-2xl p-5 space-y-3 ${
                  active ? 'ring-2 ring-[#5B3278]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#F3ECF9] text-[#5B3278] text-[11px] font-bold">
                        {INVITATION_DESIGNS[inv.designId]?.labelAr || inv.designId}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#FDF7EA] text-[#8E6F2D]"
                      >
                        مدفوعة
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#24172E] mt-1">
                      {inv.groomName} و {inv.brideName}
                    </h3>
                    <p className="text-xs text-[#6B5A78]">{inv.weddingDate} · {inv.venueName}</p>
                  </div>
                  {user && (user.id === inv.ownerId || user.role === 'admin') && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/invitations/${inv.id}`, { method: 'DELETE' });
                        onInvitationDeleted(inv.id);
                      }}
                      className="p-1.5 text-[#9A2D3C] hover:bg-[#FDF1F2] rounded-lg"
                      aria-label="حذف الدعوة"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {user && user.role !== 'admin' && subLoaded && !hasSub && !((inv.designPriceEgp || 0) > 0) && (
                  <div data-testid="card-expired-note" className="p-3 rounded-xl bg-[#FDF1F2] border border-[#EBC9CE] text-[11px] font-semibold text-[#9A2D3C] space-y-2">
                    <p>هذه الدعوة متوقفة للضيوف لأن اشتراكك انتهى. جدّد الاشتراك لتعمل من جديد بنفس الرابط.</p>
                    <button type="button" onClick={() => goTo('packages', 'plans')} className="underline font-bold">تجديد الاشتراك</button>
                  </div>
                )}
                <div className="p-2 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3] text-[11px] font-mono text-[#5E4D6B] truncate" dir="ltr">
                  {shareUrl}
                </div>

                <button
                  type="button"
                  data-testid="album-shortcut"
                  onClick={() => goTo('workspace', 'album')}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#6E1F45] text-white text-xs font-bold"
                >
                  <Camera className="w-4 h-4" />
                  <span>ألبوم الفرح: أدره من مساحة فرحنا</span>
                </button>

                {hasPremium ? (
                  <InvitationAudioEditor slug={inv.slug} />
                ) : (
                  <p className="text-[11px] text-[#8A2D5A] font-semibold p-3 rounded-xl bg-[#FBF1F5] border border-[#EBC9D8]">الرسالة الصوتية أو الموسيقى عند فتح الدعوة متاحة في باقة بريميوم فقط.</p>
                )}
                <GuestInviteSender slug={inv.slug} groomName={inv.groomName} brideName={inv.brideName} premium={hasPremium || trialActive} />

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyShareUrl(inv.slug)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-xs font-bold"
                  >
                    {copiedSlug === inv.slug ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedSlug === inv.slug ? 'تم النسخ' : 'نسخ الرابط'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGuestLink(inv.slug)}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-[#5B3278] text-white text-xs font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>معاينة الظرف والدعوة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStatsSlug(inv.slug)}
                    className="w-full py-2 rounded-xl border border-[#E8DCF3] text-xs font-semibold text-[#5E4D6B] hover:bg-[#FAF7FD]"
                  >
                    عرض الردود والتهاني ({inv.stats?.totalGuests || 0})
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Dedicated Invitation Analytics & Guest Congratulations Board */}
        {selectedInvitation && (() => {
          const stats = liveStats || selectedInvitation.stats;
          const filteredRsvps = rsvps.filter((r) => {
            if (rsvpFilter === 'attending' && r.response !== 'attending') return false;
            if (rsvpFilter === 'declined' && r.response !== 'declined') return false;
            if (rsvpFilter === 'messages' && !r.congratulationMessage?.trim()) return false;
            if (rsvpQuery.trim()) {
              const q = rsvpQuery.trim().toLowerCase();
              if (
                !r.guestName.toLowerCase().includes(q) &&
                !(r.congratulationMessage || '').toLowerCase().includes(q)
              ) {
                return false;
              }
            }
            return true;
          });

          return (
            <div className="velora-card rounded-3xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#24172E]">
                    سجل ردود المدعوين — {selectedInvitation.groomName} &amp; {selectedInvitation.brideName}
                  </h3>
                  <p className="text-xs text-[#6B5A78] mt-0.5 font-mono">{selectedInvitation.slug}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchSelectedRsvps(selectedInvitation.slug)}
                  disabled={rsvpLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3ECF9] hover:bg-[#E8DCF3] text-[#5B3278] text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rsvpLoading ? 'animate-spin' : ''}`} />
                  <span>{rsvpLoading ? 'جاري التحديث...' : 'تحديث الردود'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-4 rounded-2xl bg-[#FAF7FD] border border-[#E8DCF3]">
                  <div className="flex items-center gap-1.5 text-xs text-[#6B5A78]">
                    <Users className="w-4 h-4 text-[#5B3278]" />
                    <span>إجمالي المسجلين</span>
                  </div>
                  <p className="font-display text-2xl font-bold text-[#24172E] mt-1 tabular-nums">
                    {stats?.totalGuests || 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F3ECF9] border border-[#DFCEF0]">
                  <div className="flex items-center gap-1.5 text-xs text-[#5B3278]">
                    <UserCheck className="w-4 h-4" />
                    <span>الموافقون على الحضور</span>
                  </div>
                  <p className="font-display text-2xl font-bold text-[#5B3278] mt-1 tabular-nums">
                    {stats?.attendingCount || 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FDF1F2] border border-[#EAC1C7]">
                  <div className="flex items-center gap-1.5 text-xs text-[#9A2D3C]">
                    <UserX className="w-4 h-4" />
                    <span>المعتذرون</span>
                  </div>
                  <p className="font-display text-2xl font-bold text-[#9A2D3C] mt-1 tabular-nums">
                    {stats?.declinedCount || 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7FD] border border-[#E8DCF3]">
                  <div className="flex items-center gap-1.5 text-xs text-[#6B5A78]">
                    <MessageSquareHeart className="w-4 h-4 text-[#C5A25D]" />
                    <span>{hasPremium ? 'رسائل التهنئة' : 'رسائل التهنئة (بريميوم)'}</span>
                  </div>
                  <p className="font-display text-2xl font-bold text-[#24172E] mt-1 tabular-nums">
                    {hasPremium ? stats?.messagesCount || 0 : <Lock className="w-5 h-5 text-[#C5A25D]" aria-hidden="true" />}
                  </p>
                </div>
              </div>

              {/* Filter & Search Bar inside RSVP Log */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: `الكل (${rsvps.length})` },
                    { id: 'attending', label: 'الموافقون' },
                    { id: 'declined', label: 'المعتذرون' },
                    { id: 'messages', label: 'التهاني المكتوبة' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRsvpFilter(tab.id as typeof rsvpFilter)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        rsvpFilter === tab.id
                          ? 'text-white border-[#5B3278]'
                          : 'bg-white text-[#5E4D6B] border-[#E8DCF3] hover:bg-[#FAF7FD]'
                      }`}
                    >
                      {rsvpFilter === tab.id && (
                        <motion.span
                          layoutId="rsvp-tab-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-[7px] bg-[#5B3278] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#8C799B] absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={rsvpQuery}
                    onChange={(e) => setRsvpQuery(e.target.value)}
                    placeholder="ابحث باسم المدعو أو التهنئة..."
                    className="w-full pr-8 pl-3 py-1.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-xs focus:outline-none focus:border-[#5B3278]"
                  />
                </div>
              </div>

              {rsvpError && (
                <div className="p-3 rounded-xl bg-[#FDF1F2] border border-[#EAC1C7] text-xs font-semibold text-[#9A2D3C]">
                  {rsvpError}
                </div>
              )}

              <CinematicTabPanel tabKey={rsvpFilter} className="space-y-2.5">
                {filteredRsvps.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-2xl bg-[#FAF7FD] border border-[#E8DCF3] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#24172E]">{r.guestName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            r.response === 'attending'
                              ? 'bg-[#5B3278] text-white'
                              : 'bg-[#FDF1F2] text-[#9A2D3C]'
                          }`}
                        >
                          {r.response === 'attending'
                            ? `حاضر (${r.companionsCount})`
                            : 'معتذر عن الحضور'}
                        </span>
                      </div>
                      {hasPremium && r.congratulationMessage && (
                        <p className="text-xs text-[#5E4D6B]">«{r.congratulationMessage}»</p>
                      )}
                    </div>
                    <span className="text-[11px] text-[#8C799B] tabular-nums">
                      {r.guestPhone || '—'}
                    </span>
                  </div>
                ))}
                {filteredRsvps.length === 0 && !rsvpLoading && (
                  <p className="text-xs text-[#7A6A88]">
                    {rsvps.length === 0
                      ? 'لم يسجل ضيوف ردودهم على هذه الدعوة بعد. شارك الرابط ليظهر تأكيد الحضور هنا فورًا.'
                      : 'لا توجد ردود مطابقة لخيارات الفلترة المحددة.'}
                  </p>
                )}
              </CinematicTabPanel>
            </div>
          );
        })()}
      </section>
    </div>
  );
};
