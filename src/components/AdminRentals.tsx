import React, { useEffect, useState } from 'react';
import { approveItem, kindWord, loadAllRentals, loadPendingItems, removeItem, setRentalStatus, type RentalBooking, type RentalItem } from '../utils/rentals';

const ST: Record<string, { t: string; c: string }> = {
  pending_confirm: { t: 'قيد التأكيد', c: 'bg-[#FDF7EA] text-[#8E6F2D]' },
  confirmed: { t: 'مؤكد', c: 'bg-[#EEF8F1] text-[#2F7A4B]' },
  cancelled: { t: 'ملغي', c: 'bg-[#FDF1F2] text-[#9A2D3C]' },
};

/** Admin list of dress/suit rental deposits: view the proof, confirm, or cancel (cancel frees the day). */
export const AdminRentals: React.FC = () => {
  const [rows, setRows] = useState<RentalBooking[] | null>(null);
  const [big, setBig] = useState('');
  const [pend, setPend] = useState<RentalItem[]>([]);
  const load = () => { loadAllRentals().then(setRows).catch(() => setRows([])); loadPendingItems().then(setPend).catch(() => {}); };
  useEffect(load, []);
  if (!rows || (!rows.length && !pend.length)) return null;
  return (
    <div className="rounded-3xl border border-[#E8DCF3] bg-white p-4 space-y-3 mb-6" dir="rtl">
      <h3 className="font-serif font-bold text-[#24172E]">الإيجار (فساتين وبدل)</h3>
      {pend.map((it) => (
        <div key={it.id} className="rounded-2xl border border-[#F0D9A8] p-3 space-y-2">
          <p className="text-sm font-bold text-[#24172E]">عنصر جديد للمراجعة: {it.titleAr} ({kindWord(it.kind)})</p>
          <div className="flex gap-2 overflow-x-auto">{it.photos.map((p, i) => <img key={i} src={p} alt="" className="h-24 w-20 object-cover rounded-lg" />)}</div>
          <div className="flex gap-2">
            <button type="button" onClick={async () => { await approveItem(it.id); load(); }} className="px-3 py-1.5 rounded-lg bg-[#2F7A4B] text-white text-xs font-bold">موافقة</button>
            <button type="button" onClick={async () => { if (window.confirm('حذف العنصر؟')) { await removeItem(it.id); load(); } }} className="px-3 py-1.5 rounded-lg bg-[#9A2D3C] text-white text-xs font-bold">رفض وحذف</button>
          </div>
        </div>
      ))}
      {rows.map((r) => (
        <div key={r.id} className="rounded-2xl border border-[#E8DCF3] p-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setBig(r.proofImage)}><img src={r.proofImage} alt="إثبات" className="w-14 h-14 rounded-xl object-cover" /></button>
          <div className="flex-1 min-w-[180px] text-xs text-[#24172E] space-y-0.5">
            <p className="font-bold text-sm">{kindWord(r.kind)}: {r.itemTitle}</p>
            <p>المزوّد: {r.providerName} · التاريخ: <span className="tabular-nums">{r.eventDate}</span></p>
            <p>العميل: {r.customerName} · <span className="tabular-nums" dir="ltr">{r.customerPhone || '-'}</span></p>
            <p>حوّل من: <span className="tabular-nums" dir="ltr">{r.senderNumber}</span> · {r.depositEgp} جنيه</p>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${ST[r.status]?.c}`}>{ST[r.status]?.t}</span>
          {r.status === 'pending_confirm' && (
            <div className="flex gap-2">
              <button type="button" onClick={async () => { await setRentalStatus(r, 'confirmed'); load(); }} className="px-3 py-1.5 rounded-lg bg-[#2F7A4B] text-white text-xs font-bold">تأكيد</button>
              <button type="button" onClick={async () => { if (window.confirm('إلغاء الحجز وفتح اليوم تاني؟')) { await setRentalStatus(r, 'cancelled'); load(); } }} className="px-3 py-1.5 rounded-lg bg-[#9A2D3C] text-white text-xs font-bold">إلغاء</button>
            </div>
          )}
          {r.status === 'confirmed' && <button type="button" onClick={async () => { if (window.confirm('إلغاء الحجز وفتح اليوم تاني؟')) { await setRentalStatus(r, 'cancelled'); load(); } }} className="px-3 py-1.5 rounded-lg bg-[#FDF1F2] text-[#9A2D3C] text-xs font-bold">إلغاء</button>}
        </div>
      ))}
      {big && <div className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4" onClick={() => setBig('')}><img src={big} alt="" className="max-h-full max-w-full rounded-2xl" /></div>}
    </div>
  );
};
