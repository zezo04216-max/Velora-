import React, { useEffect, useRef, useState } from 'react';
import { Crown, Headset, Send } from 'lucide-react';
import { PLAN_FRAME, useMySubscription } from './TierFrame';
import { addDoc, collection, doc, increment, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { db } from '../utils/firebase';
import { pushTo } from '../utils/push';
import { apiFetch } from '../utils/api';
import type { UserProfile, UserSubscriptionRecord } from '../types/velora';
import type { VeloraRoute } from './VeloraHeader';

interface Msg { id: string; senderId: string; senderRole: 'client' | 'admin'; text: string; createdAt: string }
interface Chat { clientId: string; clientName: string; lastText: string; lastAt: string; unreadAdmin: number; unreadClient: number; senderTier?: string }

const timeLabel = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
};

/** Unread admin replies for the signed-in client. */
export function useClientSupportUnread(userId?: string): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!db || !userId) { setN(0); return; }
    return onSnapshot(doc(db, 'supportChats', userId), (s) => setN(Number((s.data() as Chat | undefined)?.unreadClient || 0)), () => setN(0));
  }, [userId]);
  return n;
}

/** Number of conversations waiting for the admin. */
export function useAdminSupportUnread(enabled: boolean): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!db || !enabled) { setN(0); return; }
    return onSnapshot(collection(db, 'supportChats'), (s) => setN(s.docs.filter((d) => Number((d.data() as Chat).unreadAdmin || 0) > 0).length), () => setN(0));
  }, [enabled]);
  return n;
}

function useThread(chatId: string | null): Msg[] {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  useEffect(() => {
    if (!db || !chatId) { setMsgs([]); return; }
    const q = query(collection(db, 'supportChats', chatId, 'messages'), orderBy('createdAt', 'asc'));
    return onSnapshot(q, (s) => setMsgs(s.docs.map((d) => ({ ...(d.data() as Msg), id: d.id }))), () => setMsgs([]));
  }, [chatId]);
  return msgs;
}

const Bubbles: React.FC<{ msgs: Msg[]; me: 'client' | 'admin' }> = ({ msgs, me }) => {
  const end = useRef<HTMLDivElement | null>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  return (
    <div className="flex flex-col gap-2 max-h-[52vh] overflow-y-auto p-3 rounded-2xl bg-[#FAF7FD] border border-[#E8DCF3]" data-testid="support-thread">
      {msgs.length === 0 && <p className="text-xs text-[#5E4D6B] text-center py-6">لا توجد رسائل بعد.</p>}
      {msgs.map((m) => {
        const mine = m.senderRole === me;
        return (
          <div key={m.id} className={'max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed ' + (mine ? 'self-start bg-[#5B3278] text-white' : 'self-end bg-white border border-[#E8DCF3] text-[#24172E]')}>
            <div className="whitespace-pre-wrap break-words">{m.text}</div>
            <div className={'text-[10px] mt-1 ' + (mine ? 'text-white/70' : 'text-[#8A7A96]')}>{timeLabel(m.createdAt)}</div>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
};

const Composer: React.FC<{ onSend: (t: string) => Promise<void>; placeholder: string }> = ({ onSend, placeholder }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setErr('');
    try { await onSend(t.slice(0, 2000)); setText(''); } catch { setErr('تعذر الإرسال، حاول مرة أخرى.'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex gap-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={placeholder} maxLength={2000}
          className="flex-1 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm resize-none" />
        <button type="submit" disabled={busy || !text.trim()} className="px-4 rounded-xl bg-[#5B3278] text-white font-bold text-sm disabled:opacity-50 inline-flex items-center gap-1.5">
          <Send className="w-4 h-4" /><span>إرسال</span>
        </button>
      </div>
      {err && <p className="text-xs text-[#B3122A]">{err}</p>}
    </form>
  );
};

/** true = active Premium client plan, false = not, null = still loading / signed out. */
export function usePremiumClient(user: UserProfile | null): boolean | null {
  const [premium, setPremium] = useState<boolean | null>(null);
  useEffect(() => {
    if (!user || user.role !== 'client') { setPremium(null); return; }
    let off = false;
    apiFetch<{ subscriptions: UserSubscriptionRecord[] }>('/api/subscriptions/mine')
      .then((res) => {
        if (off) return;
        const now = Date.now();
        setPremium((res.subscriptions || []).some((x) => x.status === 'active' && x.audience === 'client' && x.planId === 'plan-client-premium' && (!x.endsAt || new Date(x.endsAt).getTime() > now)));
      })
      .catch(() => !off && setPremium(false));
    return () => { off = true; };
  }, [user]);
  return premium;
}

/** Client chat with Velora support. Premium-only (UI gate, like the other Premium features). */
export const SupportChatView: React.FC<{ user: UserProfile | null; onNavigate: (r: VeloraRoute) => void; onRequireAuth: () => void }> = ({ user, onNavigate, onRequireAuth }) => {
  const premium = usePremiumClient(user);
  const sub = useMySubscription(user?.id);
  const providerTop = Boolean(user && user.role !== 'client' && user.role !== 'admin' && sub && ['royal', 'platinum'].includes(PLAN_FRAME[sub.planId] || ''));
  const allowed = Boolean(user) && (premium === true || providerTop);
  const msgs = useThread(allowed && user ? user.id : null);
  const unread = useClientSupportUnread(allowed ? user?.id : undefined);
  useEffect(() => {
    if (allowed && user && db && unread > 0) void setDoc(doc(db, 'supportChats', user.id), { unreadClient: 0 }, { merge: true }).catch(() => {});
  }, [allowed, unread, user]);

  const send = async (text: string) => {
    if (!db || !user) throw new Error('no db');
    const now = new Date().toISOString();
    await addDoc(collection(db, 'supportChats', user.id, 'messages'), { senderId: user.id, senderRole: 'client', text, createdAt: now });
    await setDoc(doc(db, 'supportChats', user.id), { clientId: user.id, clientName: user.name.slice(0, 120), lastText: text.slice(0, 300), lastAt: now, unreadAdmin: increment(1), senderTier: providerTop ? PLAN_FRAME[sub!.planId] : '' }, { merge: true });
    pushTo('admin', 'رسالة دعم جديدة من ' + user.name, text, '/');
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-4" dir="rtl">
      <div className="flex items-center gap-2 text-[#5B3278]"><Headset className="w-5 h-5" /><h1 className="text-xl font-extrabold">دعم VÉLORA</h1></div>
      {!user && (
        <div className="rounded-2xl border border-[#E8DCF3] bg-white p-5 space-y-3 text-sm">
          <p>سجل دخولك لتتواصل مع فريق الدعم.</p>
          <button type="button" onClick={onRequireAuth} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white font-bold">تسجيل الدخول</button>
        </div>
      )}
      {user && premium === null && <p className="text-sm text-[#5E4D6B]">جاري التحميل...</p>}
      {user && premium === false && (
        <div className="rounded-2xl border border-[#D8C5EC] bg-[#F3ECF9] p-5 space-y-3 text-sm" data-testid="support-locked">
          <div className="flex items-center gap-2 font-bold text-[#6E1F45]"><Crown className="w-4 h-4" /> متاح لمشتركي بريميوم</div>
          <p className="text-[#5E4D6B]">اكتب لنا احتياجك وميزانيتك وفريق VÉLORA يرشح لك ويرتب معاك الأنسب، دردشة مباشرة مع شخص حقيقي.</p>
          <button type="button" onClick={() => onNavigate('packages')} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white font-bold">شوف الباقات</button>
        </div>
      )}
      {allowed && (
        <div className="space-y-3">
          <p className="text-xs text-[#5E4D6B]">اكتب احتياجك (مثلاً: قاعة ومصور، الميزانية، التاريخ) وهنرد عليك هنا.</p>
          <Bubbles msgs={msgs} me="client" />
          <Composer onSend={send} placeholder="اكتب رسالتك للدعم..." />
        </div>
      )}
    </div>
  );
};

/** Admin inbox: every client conversation, unread first, with reply box. */
export const SupportInbox: React.FC<{ adminId: string }> = ({ adminId }) => {
  const [chats, setChats] = useState<Array<Chat & { id: string }>>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => {
    if (!db) return;
    return onSnapshot(collection(db, 'supportChats'), (s) => {
      const list = s.docs.map((d) => ({ ...(d.data() as Chat), id: d.id }));
      list.sort((a, b) => (Number(b.unreadAdmin > 0) - Number(a.unreadAdmin > 0)) || (Number(b.senderTier === 'platinum') - Number(a.senderTier === 'platinum')) || String(b.lastAt).localeCompare(String(a.lastAt)));
      setChats(list);
    }, () => setChats([]));
  }, []);
  const msgs = useThread(openId);
  const cur = chats.find((c) => c.id === openId);
  useEffect(() => {
    if (db && openId && cur && cur.unreadAdmin > 0) void setDoc(doc(db, 'supportChats', openId), { unreadAdmin: 0 }, { merge: true }).catch(() => {});
  }, [openId, cur]);
  const reply = async (text: string) => {
    if (!db || !openId) throw new Error('no db');
    const now = new Date().toISOString();
    await addDoc(collection(db, 'supportChats', openId, 'messages'), { senderId: adminId, senderRole: 'admin', text, createdAt: now });
    await setDoc(doc(db, 'supportChats', openId), { lastText: text.slice(0, 300), lastAt: now, unreadClient: increment(1) }, { merge: true });
    pushTo(openId, 'رد جديد من دعم VÉLORA', text, '/support');
  };
  return (
    <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4" dir="rtl" data-testid="support-inbox">
      <div className="space-y-2">
        {chats.length === 0 && <p className="text-xs text-[#5E4D6B]">لا توجد محادثات بعد.</p>}
        {chats.map((c) => (
          <button key={c.id} type="button" onClick={() => setOpenId(c.id)}
            className={'w-full text-right rounded-xl border px-3 py-2.5 ' + (openId === c.id ? 'border-[#5B3278] bg-[#F3ECF9]' : 'border-[#E8DCF3] bg-white')}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm truncate">{c.clientName || 'عميل'}</span>
              {c.unreadAdmin > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#B3122A] text-white text-[11px] flex items-center justify-center tabular-nums">{c.unreadAdmin}</span>}
            </div>
            {c.senderTier === 'platinum' && <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#5B3278] text-white text-[10px] font-bold">أولوية بلاتيني</span>}
            <div className="text-[11px] text-[#5E4D6B] truncate mt-0.5">{c.lastText}</div>
            <div className="text-[10px] text-[#8A7A96] mt-0.5">{timeLabel(c.lastAt)}</div>
          </button>
        ))}
      </div>
      <div className="space-y-3">
        {!openId && <p className="text-sm text-[#5E4D6B]">اختر محادثة من القائمة.</p>}
        {openId && (
          <>
            <div className="font-bold text-sm">{cur?.clientName || 'عميل'}</div>
            <Bubbles msgs={msgs} me="admin" />
            <Composer onSend={reply} placeholder="اكتب ردك للعميل..." />
          </>
        )}
      </div>
    </div>
  );
};

/** Floating entry for signed-in clients, with an unread dot for admin replies. */
export const SupportFab: React.FC<{ unread: number; onOpen: () => void }> = ({ unread, onOpen }) => (
  <button type="button" onClick={onOpen} aria-label="الدعم" data-testid="support-fab"
    className="fixed z-40 right-3 bottom-[92px] md:bottom-6 w-12 h-12 rounded-full bg-[#5B3278] text-white shadow-lg flex items-center justify-center">
    <Headset className="w-5 h-5" />
    {unread > 0 && <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B3122A] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">{unread}</span>}
  </button>
);
