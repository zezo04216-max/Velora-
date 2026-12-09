import React, { useEffect, useState } from 'react';
import { collection, deleteField, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { Pencil, Upload, ExternalLink } from 'lucide-react';
import { db } from '../utils/firebase';
import { uploadImageFile } from '../utils/api';
import { contactLeak } from '../utils/quotes';
import { resolveMediaUrl } from '../utils/veloraAssets';
import { loadMyClicks } from '../utils/contactClicks';
import { ListingGallery } from './ListingGallery';
import { isProviderTrialLive } from '../config/trial';
import type { UserProfile } from '../types/velora';

type Col = 'venues' | 'photographers' | 'services';
type Row = { id: string; col: Col; data: Record<string, unknown> };
const NAME: Record<Col, string> = { venues: 'titleAr', photographers: 'displayName', services: 'titleAr' };
const DESC: Record<Col, string> = { venues: 'descriptionAr', photographers: 'bioAr', services: 'descriptionAr' };
const PRICE: Record<Col, string> = { venues: 'pricePerEvent', photographers: 'startingPrice', services: 'startingPrice' };
const AREA: Record<Col, string> = { venues: 'area', photographers: 'studioLocation', services: 'area' };
const KIND: Record<Col, string> = { venues: 'قاعة', photographers: 'مصور', services: 'خدمة' };
const STATUS: Record<string, { t: string; c: string }> = {
  approved: { t: 'منشور', c: 'bg-[#EEF8F1] text-[#2F7A4B]' },
  pending: { t: 'قيد المراجعة', c: 'bg-[#FDF7EA] text-[#8E6F2D]' },
  rejected: { t: 'مرفوض', c: 'bg-[#FDF1F2] text-[#9A2D3C]' },
};
const field = 'w-full px-3 py-2 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm';

/** The provider's own listings: status, public page link, and an editor (text, price, cover, extra photos). */
export const MyListings: React.FC<{ user: UserProfile }> = ({ user }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [openId, setOpenId] = useState('');
  const [f, setF] = useState({ name: '', desc: '', price: '', city: '', area: '', hours: '', cover: '', gender: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [clicks, setClicks] = useState<Record<string, number>>({});
  useEffect(() => { loadMyClicks(user.id).then(setClicks).catch(() => {}); }, [user.id]);

  const load = async () => {
    if (!db) return setRows([]);
    const out: Row[] = [];
    for (const col of ['venues', 'photographers', 'services'] as Col[]) {
      try {
        const s = await getDocs(query(collection(db, col), where('ownerId', '==', user.id)));
        s.docs.forEach((d) => out.push({ id: d.id, col, data: d.data() as Record<string, unknown> }));
      } catch { /* role without this collection */ }
    }
    setRows(out);
  };
  useEffect(() => { void load(); }, [user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows || rows.length === 0) return null;

  const open = (r: Row) => {
    if (openId === r.id) return setOpenId('');
    setMsg('');
    setOpenId(r.id);
    const v = { ...r.data, ...((r.data.pendingEdit as Record<string, unknown>) || {}) };
    setF({
      name: String(v[NAME[r.col]] || ''), desc: String(v[DESC[r.col]] || ''), price: String(v[PRICE[r.col]] ?? ''),
      city: String(v.city || ''), area: String(v[AREA[r.col]] || ''), hours: String(v.workingHours || ''), cover: String(v.coverImage || ''),
      gender: String(v.gender || ''),
    });
  };

  const save = async (r: Row) => {
    setMsg('');
    const price = Number(f.price);
    if (f.name.trim().length < 3) return setMsg('اكتب اسمًا واضحًا (3 حروف على الأقل).');
    if (!Number.isFinite(price) || price <= 0) return setMsg('اكتب سعرًا صحيحًا أكبر من صفر.');
    if (f.desc.trim().length < 20) return setMsg('اكتب وصفًا لا يقل عن 20 حرفًا.');
    const leak = contactLeak(`${f.name} ${f.desc} ${f.area} ${f.hours}`);
    if (leak) return setMsg(leak);
    setBusy(true);
    try {
      const patch: Record<string, unknown> = {
        [NAME[r.col]]: f.name.trim().slice(0, 150), [DESC[r.col]]: f.desc.trim().slice(0, 3000), [PRICE[r.col]]: price,
        city: f.city.trim().slice(0, 60), [AREA[r.col]]: f.area.trim().slice(0, 120), workingHours: f.hours.trim().slice(0, 120),
        coverImage: f.cover,
      };
      if (r.col === 'photographers' && (f.gender === 'male' || f.gender === 'female')) patch.gender = f.gender;
      await updateDoc(doc(db!, r.col, r.id), { pendingEdit: patch, updatedAt: new Date().toISOString() });
      setMsg('تم إرسال التعديلات للمراجعة. تبقى الصفحة العامة كما هي حتى يعتمدها الأدمن.');
      await load();
    } catch {
      setMsg('تعذر الحفظ، حاول مرة أخرى.');
    }
    setBusy(false);
  };

  return (
    <div className="velora-card rounded-3xl p-6 space-y-4" data-testid="my-listings" data-tour="my-listings">
      <h2 className="font-display text-xl font-bold text-[#24172E]">منشوراتي</h2>
      {rows.map((r) => {
        const st = STATUS[String(r.data.status)] || STATUS.pending;
        const page = r.col === 'venues' ? `/venues/${r.id}` : r.col === 'photographers' ? `/photographers/${r.id}` : '';
        return (
          <div key={r.col + r.id} className="rounded-2xl border border-[#E8DCF3] p-3 space-y-3">
            <div className="flex items-center gap-3">
              {!!r.data.coverImage && <img src={resolveMediaUrl(String(r.data.coverImage))} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover shrink-0" />}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm text-[#24172E] truncate">{String(r.data[NAME[r.col]] || '')}</p>
                <p className="text-[11px] text-[#6B5A78]">{KIND[r.col]} · <span className={`px-2 py-0.5 rounded-full font-bold ${st.c}`}>{st.t}</span></p>
                <p className="text-[11px] text-[#5E4D6B] mt-0.5">ضغطوا على تواصل: <span className="font-bold tabular-nums">{clicks[r.id] || 0}</span> مرة</p>
                {!!r.data.pendingEdit && <p className="text-[11px] font-bold text-[#8E6F2D] mt-1" data-testid="edit-pending">قيد المراجعة: تعديلاتك بانتظار اعتماد الأدمن</p>}
              </div>
              <button type="button" onClick={() => open(r)} className="px-3 py-2 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-xs font-bold inline-flex items-center gap-1.5"><Pencil className="w-3.5 h-3.5" />تعديل</button>
            </div>
            {openId === r.id && (
              <div className="space-y-3 pt-2 border-t border-[#F0E7F8]">
                <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={150} placeholder="الاسم" className={field} />
                <textarea rows={4} value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} maxLength={3000} placeholder="الوصف" className={field} />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" inputMode="numeric" min={1} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="السعر (ج.م)" className={field} />
                  <input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="المدينة" className={field} />
                  <input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="المنطقة" className={field} />
                  <input value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} placeholder="مواعيد العمل" className={field} />
                </div>
                {r.col === 'photographers' && (
                  <select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value })} className={field} aria-label="نوع المصور" data-testid="editor-gender">
                    <option value="">النوع: غير محدد</option>
                    <option value="male">مصور</option>
                    <option value="female">مصورة</option>
                  </select>
                )}
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3278] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /><span>تغيير صورة الغلاف</span>
                  <input type="file" accept="image/*" className="hidden" onChange={async (ev) => {
                    const file = ev.target.files?.[0]; if (!file) return;
                    try { setF({ ...f, cover: await uploadImageFile(file) }); } catch { setMsg('تعذر رفع الصورة.'); }
                  }} />
                </label>
                {f.cover && <img src={resolveMediaUrl(f.cover)} alt="" className="w-full h-32 object-cover rounded-xl" />}
                <p className="text-[11px] text-[#6B5A78]">لا تكتب أرقام هاتف أو روابط. التواصل يتم عبر فيلورا.</p>
                {msg && <p className="text-xs font-semibold text-[#5B3278]">{msg}</p>}
                <div className="flex items-center gap-2">
                  <button type="button" disabled={busy} onClick={() => save(r)} className="px-5 py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-60">حفظ التعديلات</button>
                  {!!r.data.pendingEdit && (
                    <button type="button" disabled={busy} onClick={async () => { setBusy(true); try { await updateDoc(doc(db!, r.col, r.id), { pendingEdit: deleteField(), updatedAt: new Date().toISOString() }); setOpenId(''); await load(); } catch { setMsg('تعذر الإلغاء.'); } setBusy(false); }} className="px-3 py-2.5 rounded-xl border border-[#E8DCF3] text-xs font-bold">إلغاء التعديل المعلّق</button>
                  )}
                  {page && <a href={page} className="inline-flex items-center gap-1 text-xs font-bold text-[#5B3278] underline"><ExternalLink className="w-3.5 h-3.5" />عرض صفحتي للعملاء</a>}
                </div>
                <ListingGallery col={r.col} id={r.id} ownerId={user.id} canEdit isAdmin={false} trial={isProviderTrialLive(user.trialStartMs)} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
