import React, { useCallback, useEffect, useState } from 'react';
import { Gift, MessageCircle, RefreshCw } from 'lucide-react';
import { extendProviderTrial, trialUserInfo, decideTrial, freeTrialNumber, pendingTrialRequests, type TrialRequest } from '../utils/trialRequests';

const LABEL: Record<TrialRequest['status'], string> = { pending: 'بانتظار الموافقة', approved: 'تم التفعيل', rejected: 'مرفوض' };

/** Admin: free-trial requests (one per WhatsApp number). Approving starts the account's 2-day trial. */
export const TrialRequestsPanel: React.FC<{ onCount?: (n: number) => void }> = ({ onCount }) => {
  const [rows, setRows] = useState<TrialRequest[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [info, setInfo] = useState<Record<string, { role: string; trialStartMs: number }>>({});
  const load = useCallback(async () => {
    const r = await pendingTrialRequests().catch(() => []);
    setRows(r);
    const m: Record<string, { role: string; trialStartMs: number }> = {};
    await Promise.all(r.filter((x) => x.status === 'approved').map(async (x) => { const i = await trialUserInfo(x.userId).catch(() => null); if (i) m[x.id] = i; }));
    setInfo(m);
    onCount?.(r.filter((x) => x.status === 'pending').length);
  }, [onCount]);
  useEffect(() => { void load(); }, [load]);
  const act = async (r: TrialRequest, ok: boolean) => {
    setBusy(r.id); setMsg('');
    const e = await decideTrial(r, ok).catch(() => 'حصل خطأ، جرّب تاني');
    setMsg(e);
    await load();
    setBusy('');
  };
  return (
    <div data-testid="trial-requests" className="velora-card rounded-3xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold text-[#24172E] inline-flex items-center gap-2"><Gift className="w-5 h-5" />طلبات التجربة المجانية</h3>
        <button type="button" onClick={() => void load()} className="p-2 rounded-lg hover:bg-[#F3ECF9]" aria-label="تحديث"><RefreshCw className="w-4 h-4" /></button>
      </div>
      {msg && <p className="text-xs font-semibold text-[#9A2D3C]">{msg}</p>}
      {rows.length === 0 && <p className="text-sm text-[#6B5A78]">لا توجد طلبات.</p>}
      {rows.map((r) => (
        <div key={r.id} className="rounded-2xl border border-[#E8DCF3] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <b className="text-[#24172E]">{r.name || 'عميل'}</b>
            <span className="text-xs text-[#6B5A78]">{LABEL[r.status]}</span>
          </div>
          <a href={`https://wa.me/${r.phone}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1F7A4D] underline" dir="ltr"><MessageCircle className="w-3.5 h-3.5" />{r.phone}</a>
          <div className="flex flex-wrap gap-2">
            {r.status === 'pending' && (
              <>
                <button type="button" disabled={busy === r.id} onClick={() => void act(r, true)} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-60">تفعيل التجربة (عميل: يومين · مقدم خدمة: 7 أيام)</button>
                <button type="button" disabled={busy === r.id} onClick={() => void act(r, false)} className="px-4 py-2 rounded-xl border border-[#EBC9CE] text-[#9A2D3C] text-xs font-bold disabled:opacity-60">رفض</button>
              </>
            )}
            {r.status === 'approved' && info[r.id] && ['venue_owner', 'photographer', 'service_provider'].includes(info[r.id].role) && info[r.id].trialStartMs > 0 && (
              <>
                <span className="text-xs text-[#6B5A78] self-center">باقي {Math.max(0, Math.ceil((info[r.id].trialStartMs + 30 * 86400000 - Date.now()) / 86400000))} يوم</span>
                <button type="button" data-testid="extend-trial" disabled={busy === r.id} onClick={async () => { setBusy(r.id); setMsg(await extendProviderTrial(r.userId).catch(() => 'حصل خطأ، جرّب تاني')); await load(); setBusy(''); }} className="px-4 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-60">تمديد التجربة يومين</button>
              </>
            )}
            {r.status === 'rejected' && (
              <button type="button" disabled={busy === r.id} onClick={async () => { setBusy(r.id); await freeTrialNumber(r).catch(() => {}); await load(); setBusy(''); }} className="px-4 py-2 rounded-xl border border-[#E8DCF3] text-xs font-bold">تحرير الرقم (يسمح بطلب جديد)</button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
