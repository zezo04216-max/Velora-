import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, MessageCircle, RefreshCw } from 'lucide-react';
import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { apiFetch } from '../utils/api';
import { db } from '../utils/firebase';
import { buildInvitationUrl } from '../utils/veloraLogic';
import { toWhatsappDigits } from './GuestInviteSender';
import type { ElectronicInvitationRecord, UserSubscriptionRecord } from '../types/velora';

type G = { id: string; name: string; phone: string };
export type Row = { inv: ElectronicInvitationRecord; guests: G[]; optIn: boolean; at: number; albumReq?: boolean; albumOk?: boolean };
type Stage = '3d' | '1d' | '6h' | 'later' | 'past';

const HOUR = 3600_000;

/** Wedding start in ms: weddingDate (YYYY-MM-DD) + weddingTime ("HH:MM" or "hh:mm AM/PM"), Cairo time (UTC+2 in winter, +3 summer: close enough for hour windows, we use +2/+3 via Intl). */
function weddingMs(date: string, time: string): number {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec((time || '').trim());
  let h = m ? Number(m[1]) : 18;
  const min = m ? Number(m[2]) : 0;
  if (m?.[3]) h = (h % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  const naive = Date.parse(`${date}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`);
  if (Number.isNaN(naive)) return NaN;
  // convert Cairo wall clock to UTC using the zone offset at that moment
  const off = (() => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', timeZoneName: 'shortOffset' }).formatToParts(new Date(naive));
    const v = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+2';
    const n = Number(v.replace('GMT', '') || 0);
    return (Number.isNaN(n) ? 2 : n) * HOUR;
  })();
  return naive - off;
}

const stageOf = (leftMs: number): Stage => {
  if (leftMs <= 0) return 'past';
  if (leftMs <= 6 * HOUR) return '6h';
  if (leftMs <= 24 * HOUR) return '1d';
  if (leftMs <= 72 * HOUR) return '3d';
  return 'later';
};

const STAGE_TXT: Record<Stage, { badge: string; phrase: string; cls: string }> = {
  '6h': { badge: 'متبقي 6 ساعات', phrase: 'فاضل 6 ساعات بس على فرح', cls: 'bg-[#B3122A] text-white' },
  '1d': { badge: 'متبقي يوم', phrase: 'فاضل يوم واحد بس على فرح', cls: 'bg-[#C9682B] text-white' },
  '3d': { badge: 'متبقي 3 أيام', phrase: 'فاضل 3 أيام بس على فرح', cls: 'bg-[#8A2D5A] text-white' },
  later: { badge: 'قريبًا', phrase: '', cls: 'bg-[#F3ECF9] text-[#5B3278]' },
  past: { badge: 'انتهى', phrase: '', cls: 'bg-[#F5F2F7] text-[#6B5A78]' },
};

/** Admin only: weddings of Premium subscribers who opted in, with a manual one-tap WhatsApp button per guest. */
export const PremiumRemindersPanel: React.FC<{ demoRows?: Row[] }> = ({ demoRows }) => {
  const [rows, setRows] = useState<Row[]>(demoRows || []);
  const [loading, setLoading] = useState(!demoRows);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    if (demoRows) return;
    setLoading(true);
    setErr('');
    try {
      const subs = await apiFetch<{ requests: UserSubscriptionRecord[] }>('/api/admin/subscriptions');
      const now = Date.now();
      const owners = new Set(
        (subs.requests || [])
          .filter((r) => r.status === 'active' && r.planId === 'plan-client-premium' && (!r.endsAt || new Date(r.endsAt).getTime() > now))
          .map((r) => r.userId)
      );
      const invs = await apiFetch<{ invitations: ElectronicInvitationRecord[] }>('/api/invitations');
      const mine = (invs.invitations || []).filter((i) => owners.has(i.ownerId));
      const out: Row[] = [];
      for (const inv of mine) {
        let optIn = false;
        let guests: G[] = [];
        let albumReq = false;
        let albumOk = false;
        if (db) {
          try {
            const d = await getDoc(doc(db, 'invitations', inv.slug, 'prefs', 'reminders'));
            try {
              const ax = (await getDoc(doc(db, 'invitations', inv.slug, 'prefs', 'albumExtra'))).data() as { requested?: boolean; approved?: boolean } | undefined;
              albumReq = !!ax?.requested;
              albumOk = !!ax?.approved;
            } catch {
              /* ignore */
            }
            optIn = !!(d.exists() && (d.data() as { enabled?: boolean }).enabled);
            if (optIn) {
              const g = await getDocs(collection(db, 'invitations', inv.slug, 'guests'));
              guests = g.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<G, 'id'>) }));
            }
          } catch {
            /* rules or network: show the wedding without guests */
          }
        }
        out.push({ inv, guests, optIn, albumReq, albumOk, at: weddingMs(inv.weddingDate, inv.weddingTime) });
      }
      setRows(out.filter((r) => !Number.isNaN(r.at) || r.albumReq).sort((a, b) => a.at - b.at));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر تحميل التذكيرات.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upcoming = rows.filter((r) => r.at > Date.now());
  const albumReqs = rows.filter((r) => r.albumReq && !r.albumOk);
  const approveAlbum = async (r: Row) => {
    if (!db) return;
    await setDoc(doc(db, 'invitations', r.inv.slug, 'prefs', 'albumExtra'), { requested: true, approved: true, approvedAt: new Date().toISOString() });
    setRows((x) => x.map((y) => (y.inv.id === r.inv.id ? { ...y, albumOk: true } : y)));
  };
  const link = (r: Row, g: G) => `${buildInvitationUrl(window.location.origin, r.inv.slug)}&g=${encodeURIComponent(g.name)}`;
  const href = (r: Row, g: G, st: Stage) => {
    const phrase = STAGE_TXT[st].phrase || 'اقترب موعد فرح';
    const text = `أهلاً ${g.name} 🤍\n${phrase} ${r.inv.groomName} و${r.inv.brideName}، ويتشرفوا بحضورك.\nبرجاء فتح الدعوة والتأكد إن كل التفاصيل مظبوطة، عشان دخولك القاعة يكون سهل وسريع.\n${link(r, g)}\nنشوفك على خير 🌸`;
    return `https://wa.me/${toWhatsappDigits(g.phone)}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="space-y-4" data-testid="premium-reminders">
      <div className="velora-card rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#6E1F45]">
            <BellRing className="w-4 h-4" />
            <span>تذكيرات أفراح مشتركي بريميوم</span>
          </div>
          <p className="text-xs text-[#5E4D6B] leading-relaxed">
            يظهر التنبيه قبل الفرح بـ3 أيام ويوم و6 ساعات. تضغط «واتساب» لكل ضيف فتفتح محادثة جاهزة وترسلها بنفسك. تظهر فقط الأفراح التي وافق صاحبها على «Velora يذكّر ضيوفك».
          </p>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-[#5B3278] text-xs font-bold">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث
        </button>
      </div>
      {albumReqs.length > 0 && (
        <div className="velora-card rounded-3xl p-5 space-y-2">
          <h3 className="text-sm font-bold text-[#6E1F45]">طلبات مساحة ألبوم إضافية (50 صورة بـ 200 ج)</h3>
          {albumReqs.map((r) => (
            <div key={r.inv.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3]">
              <span className="text-sm font-bold text-[#24172E]">{r.inv.groomName} و {r.inv.brideName}</span>
              <button type="button" onClick={() => approveAlbum(r)} className="px-3 py-2 rounded-xl bg-[#6E1F45] text-white text-xs font-bold">تأكيد بعد استلام 200 ج</button>
            </div>
          ))}
        </div>
      )}
      {err && <div className="p-3 rounded-xl bg-[#FDF1F2] border border-[#EAC1C7] text-xs font-semibold text-[#9A2D3C]">{err}</div>}
      {!loading && upcoming.length === 0 && (
        <p className="text-sm text-[#7A6A88]">لا توجد أفراح قادمة لمشتركي بريميوم حاليًا.</p>
      )}
      {upcoming.map((r) => {
        const st = stageOf(r.at - Date.now());
        const when = new Date(r.at).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' });
        return (
          <div key={r.inv.id} className="velora-card rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-[#24172E]">{r.inv.groomName} و {r.inv.brideName}</h3>
                <p className="text-xs text-[#6B5A78]">{when}</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-extrabold ${STAGE_TXT[st].cls}`}>{STAGE_TXT[st].badge}</span>
            </div>
            {!r.optIn ? (
              <p className="text-xs font-semibold text-[#8E6F2D] bg-[#FDF7EA] border border-[#EAD6A5] rounded-xl p-2.5">
                صاحب الفرح لم يفعّل «Velora يذكّر ضيوفك» بعد، فلن تظهر أرقام الضيوف.
              </p>
            ) : r.guests.length === 0 ? (
              <p className="text-xs text-[#7A6A88]">لم يضف صاحب الفرح ضيوفًا بعد.</p>
            ) : (
              <div className="space-y-2">
                {r.guests.map((g) => {
                  const k = `${r.inv.slug}:${g.id}:${st}`;
                  const ok = !!toWhatsappDigits(g.phone);
                  return (
                    <div key={g.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3]">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#24172E] truncate">{g.name}</div>
                        <div className="text-[11px] text-[#8C799B] tabular-nums" dir="ltr">{g.phone}{sent[k] ? ' · تم الفتح' : ''}</div>
                      </div>
                      {ok && st !== 'later' ? (
                        <a
                          href={href(r, g, st)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setSent((x) => ({ ...x, [k]: true }))}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          واتساب
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#8C799B] shrink-0">{ok ? 'قبل الموعد بـ3 أيام' : 'رقم غير صالح'}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
