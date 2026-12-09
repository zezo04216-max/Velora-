import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../utils/api';
import type { TargetEntityType } from '../types/velora';

interface Props {
  targetType: Extract<TargetEntityType, 'venue' | 'photographer'>;
  targetId: string;
  /** Owner of the listing (or admin): can tap days to close or reopen them. */
  canEdit: boolean;
}

type Day = { date: string; manual: boolean };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
// Egypt week starts on Saturday.
const WEEK = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export const AvailabilityCalendar: React.FC<Props> = ({ targetType, targetId, canEdit }) => {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [days, setDays] = useState<Day[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    apiFetch<{ dates: Day[] }>(`/api/availability/calendar?targetType=${targetType}&targetId=${encodeURIComponent(targetId)}`)
      .then((r) => setDays(r.dates || []))
      .catch(() => undefined);
  }, [targetType, targetId]);
  useEffect(load, [load]);

  const map = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());
  const first = new Date(ym.y, ym.m, 1);
  const lead = (first.getDay() + 1) % 7; // Saturday = 0
  const total = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: Array<number | null> = [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];

  const step = (n: number) => setYm((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const atMin = ym.y === now.getFullYear() && ym.m === now.getMonth();

  const toggle = async (date: string) => {
    if (!canEdit || busy || date < todayIso) return;
    setBusy(date);
    setMsg('');
    try {
      await apiFetch('/api/availability/block', { method: 'POST', body: JSON.stringify({ targetType, targetId, date }) });
      load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذر تعديل اليوم.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="velora-card rounded-3xl p-5 space-y-3" id="availability">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-[#24172E]">التقويم والأيام المتاحة</h2>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="الشهر السابق" disabled={atMin} onClick={() => step(-1)} className="p-1.5 rounded-lg bg-[#F3ECF9] disabled:opacity-40"><ChevronRight className="w-4 h-4 text-[#5B3278]" /></button>
          <span className="text-sm font-bold text-[#24172E] min-w-[96px] text-center">{MONTHS[ym.m]} {ym.y}</span>
          <button type="button" aria-label="الشهر التالي" onClick={() => step(1)} className="p-1.5 rounded-lg bg-[#F3ECF9]"><ChevronLeft className="w-4 h-4 text-[#5B3278]" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-[#6B5A78]">
        {WEEK.map((w) => (<span key={w}>{w}</span>))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} />;
          const date = iso(ym.y, ym.m, d);
          const hit = map.get(date);
          const past = date < todayIso;
          const closed = !!hit;
          const cls = past
            ? 'text-[#B9AEC4]'
            : closed
              ? 'bg-[#FDF1F2] text-[#9A2D3C] border border-[#EAC1C7]'
              : 'bg-[#F3ECF9] text-[#5B3278] border border-transparent';
          return (
            <button key={date} type="button" disabled={!canEdit || past || (!!hit && !hit.manual)} onClick={() => toggle(date)} className={`h-10 rounded-lg text-xs font-bold tabular-nums ${cls} ${busy === date ? 'opacity-50' : ''} ${closed && !past ? 'line-through' : ''}`}>
              {d}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#5E4D6B]">
        <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-[#F3ECF9] border border-[#E8DCF3]" />متاح</span>
        <span className="inline-flex items-center gap-1.5"><i className="w-3 h-3 rounded bg-[#FDF1F2] border border-[#EAC1C7]" />محجوز / مش متاح</span>
      </div>
      {canEdit && <p className="text-[11px] text-[#5B3278] font-semibold">إنت صاحب الإعلان: دوس على أي يوم لتقفله أو تفتحه. الأيام المحجوزة بحجز مؤكد مش بتتفتح من هنا.</p>}
      {msg && <p className="text-xs font-semibold text-[#9A2D3C]">{msg}</p>}
    </div>
  );
};
