import React, { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { goTo, scrollToId, takeFocus } from '../utils/nav';
import { InvitationAlbumEditor } from './InvitationAlbumEditor';
import type { ElectronicInvitationRecord, UserProfile, UserSubscriptionRecord } from '../types/velora';

/** Wedding album management inside "مساحة فرحنا". Photos are stored per invitation so guests still see them from the card. */
export const WorkspaceAlbumPanel: React.FC<{ user: UserProfile | null }> = ({ user }) => {
  const [slug, setSlug] = useState('');
  const [premium, setPremium] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoaded(true);
      return;
    }
    Promise.all([
      apiFetch<{ invitations: ElectronicInvitationRecord[] }>('/api/invitations').catch(() => ({ invitations: [] })),
      apiFetch<{ subscriptions: UserSubscriptionRecord[] }>('/api/subscriptions/mine').catch(() => ({ subscriptions: [] })),
    ]).then(([iv, sb]) => {
      const mine = (iv.invitations || []).find((i) => i.ownerId === user.id) || (iv.invitations || [])[0];
      setSlug(mine?.slug || '');
      const now = Date.now();
      setPremium(
        (sb.subscriptions || []).some(
          (x) => x.status === 'active' && x.planId === 'plan-client-premium' && (!x.endsAt || new Date(x.endsAt).getTime() > now)
        )
      );
      setLoaded(true);
    });
  }, [user]);

  useEffect(() => {
    if (!loaded || !takeFocus('album')) return;
    scrollToId('workspace-album', 300);
    if (slug) window.setTimeout(() => window.dispatchEvent(new CustomEvent('velora-open-album', { detail: slug })), 700);
  }, [loaded, slug]);

  return (
    <section id="workspace-album" data-testid="workspace-album" className="velora-card rounded-3xl p-5 sm:p-6 space-y-3 bg-white">
      <div className="flex items-center gap-2">
        <Camera className="w-5 h-5 text-[#6E1F45]" />
        <h3 className="font-display text-lg font-bold text-[#24172E]">ألبوم الفرح</h3>
      </div>
      <p className="text-xs text-[#6B5A78] leading-6">
        ارفع صور فرحكم هنا (حتى 50 صورة في باقة بريميوم). المدعوون يشاهدون الألبوم من بطاقة الدعوة.
      </p>
      {!user ? (
        <button type="button" onClick={() => goTo('invitations')} className="px-4 py-2 rounded-xl bg-[#6E1F45] text-white text-xs font-bold">
          سجّل الدخول لإدارة الألبوم
        </button>
      ) : !loaded ? (
        <p className="text-xs text-[#6B5A78]">جاري التحميل...</p>
      ) : slug ? (
        <InvitationAlbumEditor slug={slug} premium={premium} admin={user?.role === 'admin'} />
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#8A2D5A] p-3 rounded-xl bg-[#FBF1F5] border border-[#EBC9D8]">
            الألبوم مرتبط ببطاقة دعوتك. أنشئ بطاقة الدعوة أولًا ثم ارجع هنا لرفع الصور.
          </p>
          <button type="button" onClick={() => goTo('invitations')} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold">
            إنشاء بطاقة الدعوة
          </button>
        </div>
      )}
    </section>
  );
};
