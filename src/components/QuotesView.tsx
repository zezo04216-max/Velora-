import React, { useCallback, useEffect, useState } from 'react';
import { MessageSquareQuote, RefreshCw, Send } from 'lucide-react';
import { decide, loadMessages, loadMyThreads, MAX_QUOTE_TEXT, sendMessage, type QuoteMessage, type QuoteThread } from '../utils/quotes';
import type { UserProfile } from '../types/velora';

const ST: Record<QuoteThread['status'], { t: string; c: string }> = {
  open: { t: 'بانتظار الرد', c: 'bg-[#FDF7EA] text-[#8E6F2D]' },
  accepted: { t: 'تم القبول', c: 'bg-[#EEF8F1] text-[#2F7A4B]' },
  declined: { t: 'اعتذر المقدم', c: 'bg-[#FDF1F2] text-[#9A2D3C]' },
  closed: { t: 'مغلق', c: 'bg-[#F5F2F7] text-[#6B5A78]' },
};

export const QuotesView: React.FC<{ user: UserProfile | null; onRequireAuth: () => void }> = ({ user, onRequireAuth }) => {
  const [threads, setThreads] = useState<QuoteThread[]>([]);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState('');
  const [msgs, setMsgs] = useState<QuoteMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setThreads(await loadMyThreads(user.id));
    } catch {
      setErr('تعذر تحميل الطلبات.');
    } finally {
      setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    void load();
  }, [load]);

  const open = async (t: QuoteThread) => {
    if (openId === t.id) return setOpenId('');
    setOpenId(t.id);
    setMsgs([]);
    setErr('');
    setMsgLoading(true);
    try {
      setMsgs(await loadMessages(t.id));
    } catch {
      setErr('تعذر تحميل الرسائل.');
    } finally {
      setMsgLoading(false);
    }
  };

  if (!user)
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-sm font-semibold text-[#24172E]">سجّل الدخول لمتابعة طلبات الأسعار.</p>
        <button type="button" onClick={onRequireAuth} className="px-5 py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold">تسجيل الدخول</button>
      </div>
    );

  const patch = (t: QuoteThread, p: Partial<QuoteThread>) => setThreads((x) => x.map((y) => (y.id === t.id ? { ...y, ...p } : y)));
  const act = async (t: QuoteThread, s: 'accepted' | 'declined' | 'closed') => {
    setBusy(true);
    setErr('');
    try {
      patch(t, await decide(t, s, t.providerId === user.id));
    } catch {
      setErr('تعذر تحديث الطلب.');
    } finally {
      setBusy(false);
    }
  };
  const send = async (t: QuoteThread) => {
    setBusy(true);
    setErr('');
    try {
      const m = await sendMessage(t, user.id, text, msgs);
      setMsgs((x) => [...x, m]);
      setText('');
      patch(t, { lastMessageAt: m.createdAt, lastFrom: user.id });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'تعذر الإرسال.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 pb-24 space-y-4" data-testid="quotes-view">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="w-5 h-5 text-[#5B3278]" />
          <h1 className="font-display text-2xl font-bold text-[#24172E]">طلبات الأسعار</h1>
        </div>
        <button type="button" onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-[#5B3278] text-xs font-bold">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />تحديث
        </button>
      </div>
      <p className="text-xs text-[#6B5A78]">المحادثة هنا نصية فقط. لا تظهر أرقام الهاتف إلا بعد قبول مقدم الخدمة للطلب، وفقط لو سمح بإظهار رقمه.</p>
      {err && <div className="p-3 rounded-xl bg-[#FDF1F2] border border-[#EAC1C7] text-xs font-semibold text-[#9A2D3C]">{err}</div>}
      {!loading && threads.length === 0 && <p className="text-sm text-[#7A6A88]">لا توجد طلبات بعد. افتح صفحة قاعة أو مصور أو خدمة واضغط «اطلب عرض سعر».</p>}
      {threads.map((t) => {
        const isProvider = t.providerId === user.id;
        const canChat = t.status === 'open' || t.status === 'accepted';
        const unread = t.lastFrom !== user.id && openId !== t.id;
        return (
          <div key={t.id} className="velora-card rounded-3xl p-4 space-y-3">
            <button type="button" onClick={() => open(t)} className="w-full text-right space-y-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[#24172E]">{t.targetTitle}</h3>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${ST[t.status].c}`}>{ST[t.status].t}</span>
              </div>
              <p className="text-[11px] text-[#6B5A78]">{isProvider ? `من ${t.clientName}` : 'طلبك'}{t.eventDate ? ` · الفرح ${t.eventDate}` : ''}{unread ? ' · رد جديد' : ''}</p>
            </button>
            {openId === t.id && (
              <div className="space-y-3 border-t border-[#E8DCF3] pt-3">
                <p className="text-sm text-[#24172E] bg-[#FAF7FD] rounded-xl p-3 whitespace-pre-wrap">{t.details}</p>
                {t.status === 'accepted' && !isProvider && (
                  <p className="text-xs font-semibold text-[#2F7A4B] bg-[#EEF8F1] border border-[#BFE3CC] rounded-xl p-2.5">
                    'قبل مقدم الخدمة طلبك. أكملوا الحديث هنا في المحادثة، وأرقام التواصل تظهر بعد تأكيد الحجز.'
                  </p>
                )}
                {msgLoading ? <p className="text-xs text-[#6B5A78]">جاري تحميل الرسائل...</p> : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {msgs.map((m) => (
                      <div key={m.id} className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${m.from === user.id ? 'mr-0 ml-auto bg-[#5B3278] text-white' : 'bg-[#F3ECF9] text-[#24172E]'}`}>{m.text}</div>
                    ))}
                    {msgs.length === 0 && <p className="text-xs text-[#8C799B]">لا رسائل بعد.</p>}
                  </div>
                )}
                {isProvider && t.status === 'open' && (
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => act(t, 'accepted')} className="px-4 py-2 rounded-xl bg-[#2F7A4B] text-white text-xs font-bold">قبول الطلب</button>
                    <button type="button" disabled={busy} onClick={() => act(t, 'declined')} className="px-4 py-2 rounded-xl border border-[#E8DCF3] text-[#9A2D3C] text-xs font-bold">اعتذار</button>
                  </div>
                )}
                {!isProvider && canChat && (
                  <button type="button" disabled={busy} onClick={() => act(t, 'closed')} className="px-3 py-1.5 rounded-xl border border-[#E8DCF3] text-[#6B5A78] text-[11px] font-bold">إغلاق الطلب</button>
                )}
                {canChat ? (
                  <div className="flex gap-2 items-end">
                    <textarea value={text} maxLength={MAX_QUOTE_TEXT} onChange={(e) => setText(e.target.value)} rows={2} placeholder="اكتب رسالتك (نص فقط)" className="flex-1 px-3 py-2 rounded-xl border border-[#E8DCF3] text-sm" />
                    <button type="button" disabled={busy || !text.trim()} onClick={() => send(t)} aria-label="إرسال" className="p-3 rounded-xl bg-[#5B3278] text-white disabled:opacity-50"><Send className="w-4 h-4" /></button>
                  </div>
                ) : <p className="text-[11px] text-[#8C799B]">المحادثة مغلقة.</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
