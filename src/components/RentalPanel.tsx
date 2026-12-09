import React, { useEffect, useState } from 'react';
import { CalendarDays, Copy, MessageCircle, Plus, Shirt, Trash2, Upload, X } from 'lucide-react';
import { VELORA_WHATSAPP } from '../config/contact';
import { requireAccount } from '../utils/authGate';
import { uploadImageFile } from '../utils/api';
import { resolveMediaUrl } from '../utils/veloraAssets';
import type { UserProfile } from '../types/velora';
import {
  DEPOSIT_EGP, POLICY_AR, isTaken, kindWord, loadItems, removeItem, saveItem, shrinkImage, submitRental, todayIso,
  type RentalItem, type RentalKind,
} from '../utils/rentals';

const field = 'w-full px-3 py-2 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm';

const Policy: React.FC = () => (
  <div className="rounded-xl border border-[#F0D9A8] bg-[#FDF7EA] px-3 py-2.5 text-[12px] leading-relaxed text-[#D4A63A] font-semibold">⚠️ {POLICY_AR}</div>
);

const Photos: React.FC<{ photos: string[]; alt: string }> = ({ photos, alt }) => {
  const [big, setBig] = useState('');
  if (!photos.length) return <div className="h-48 rounded-2xl bg-[#F3ECF9] flex items-center justify-center text-[#9C84B3]"><Shirt className="w-8 h-8" /></div>;
  return (
    <>
      <div className="flex gap-2 overflow-x-auto snap-x pb-1">
        {photos.map((p, i) => (
          <button key={i} type="button" onClick={() => setBig(p)} className="snap-start shrink-0">
            <img loading="lazy" decoding="async" src={resolveMediaUrl(p)} alt={`${alt} ${i + 1}`} className="h-48 w-36 object-cover rounded-2xl" />
          </button>
        ))}
      </div>
      {big && (
        <div className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4" onClick={() => setBig('')}>
          <img src={resolveMediaUrl(big)} alt={alt} className="max-h-full max-w-full rounded-2xl" />
        </div>
      )}
    </>
  );
};

const RentModal: React.FC<{ item: RentalItem; date: string; providerName: string; user: UserProfile; onClose: () => void }> = ({ item, date, providerName, user, onClose }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [proof, setProof] = useState('');
  const [sender, setSender] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const w = kindWord(item.kind);
  const wa = `https://wa.me/${VELORA_WHATSAPP}?text=${encodeURIComponent(`مرحبًا VÉLORA، عايز/ة أستأجر ${w} "${item.titleAr}" بتاريخ ${date}.`)}`;
  const send = async () => {
    setErr('');
    if (!proof) { setErr('ارفع صورة إثبات التحويل الأول.'); return; }
    if (sender.replace(/\D/g, '').length < 8) { setErr('اكتب الرقم اللي حوّلت منه.'); return; }
    setBusy(true);
    try {
      const id = `rent-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await submitRental({
        id, customerId: user.id, customerName: (user.name || '').slice(0, 100), customerPhone: (user.phone || '').slice(0, 20), itemId: item.id, itemTitle: item.titleAr.slice(0, 120),
        providerName: providerName.slice(0, 120), kind: item.kind, eventDate: date, depositEgp: DEPOSIT_EGP, status: 'pending_confirm', proofImage: proof, senderNumber: sender.trim().slice(0, 20), createdAt: new Date().toISOString(),
      });
      setStep(3);
    } catch {
      setErr('تعذر الإرسال. غالبًا اليوم ده اتحجز قبل كده، جرّب يوم تاني.');
    }
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[80] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-lg font-bold text-[#24172E]">استأجر {w}</h3>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-[#FAF7FD] flex items-center justify-center text-[#5B3278]"><X className="w-4 h-4" /></button>
        </div>
        <div className="rounded-2xl bg-[#FAF7FD] p-3 text-sm text-[#24172E]">
          <p className="font-bold">{item.titleAr}</p>
          <p className="text-xs text-[#5E4D6B] mt-0.5">تاريخ الحجز: <span className="tabular-nums font-bold">{date}</span></p>
        </div>
        {step === 1 && (
          <div className="space-y-3">
            <p className="text-sm text-[#5E4D6B] leading-relaxed">الخطوة 1: كلّم VÉLORA على واتساب وتتفقوا على التفاصيل. بعدها ارجع هنا وادفع العربون.</p>
            <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl bg-[#25D366] text-white font-bold text-sm">
              <MessageCircle className="w-4 h-4" /> كلّمنا على واتساب
            </a>
            <Policy />
            <button type="button" onClick={() => setStep(2)} className="w-full py-3 rounded-2xl bg-[#5B3278] text-white font-bold text-sm">اتفقنا، كمّل للعربون</button>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-3">
            <p className="text-sm text-[#5E4D6B] leading-relaxed">الخطوة 2: حوّل عربون <span className="font-bold tabular-nums">{DEPOSIT_EGP} جنيه</span> على فودافون كاش، وارفع صورة التحويل.</p>
            <button type="button" onClick={() => { try { void navigator.clipboard.writeText(VELORA_WHATSAPP.replace(/^2/, '')); } catch { /* ignore */ } setCopied(true); window.setTimeout(() => setCopied(false), 2000); }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF7FD] border border-[#DFCEF0] text-[#5B3278] text-sm font-bold tabular-nums" dir="ltr">
              <Copy className="w-4 h-4" /> {copied ? 'تم النسخ ✓' : `${VELORA_WHATSAPP.replace(/^2/, '')} · فودافون كاش`}
            </button>
            <p className="text-[11px] text-[#6B5A78]">لو بتفضل انستاباي، قول لنا على واتساب ونبعتلك البيانات.</p>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">الرقم الذي تم التحويل منه</label>
              <input dir="ltr" inputMode="tel" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="01012345678" className={`${field} text-left tabular-nums`} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">صورة إثبات التحويل</label>
              <label className="flex items-center gap-3 px-3.5 py-2 rounded-xl border border-dashed border-[#C9B1E0] bg-[#FAF7FD] cursor-pointer text-sm text-[#5B3278] font-semibold">
                {proof ? <img src={proof} alt="إثبات التحويل" className="w-9 h-9 rounded-lg object-cover" /> : <Upload className="w-4 h-4" />}
                <span>{proof ? 'تم الرفع ✓ (اضغط للتغيير)' : 'اضغط لرفع صورة التحويل'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setProof(await shrinkImage(f)); } catch { setErr('الصورة دي مش شغالة، جرّب صورة تانية.'); } }} />
              </label>
              <p className="text-[11px] text-[#6B5A78] mt-1">الصورة خاصة: بس انت وVÉLORA يشوفوها.</p>
            </div>
            <Policy />
            {err && <p className="text-xs font-bold text-[#B4232A]">{err}</p>}
            <button type="button" disabled={busy} onClick={send} className="w-full py-3 rounded-2xl bg-[#5B3278] text-white font-bold text-sm disabled:opacity-60">{busy ? 'جاري الإرسال...' : 'أرسل الحجز'}</button>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-3 text-center">
            <div className="rounded-2xl bg-[#FDF7EA] border border-[#F0D9A8] p-4">
              <p className="font-bold text-[#D4A63A]">قيد التأكيد</p>
              <p className="text-xs text-[#D4A63A] mt-1 leading-relaxed">استلمنا طلبك. هنراجع التحويل ونأكد الحجز، وهنكلمك على واتساب.</p>
            </div>
            <Policy />
            <button type="button" onClick={onClose} className="w-full py-3 rounded-2xl bg-[#5B3278] text-white font-bold text-sm">تمام</button>
          </div>
        )}
      </div>
    </div>
  );
};

const ItemCard: React.FC<{ item: RentalItem; providerName: string; user: UserProfile | null; canEdit: boolean; onDeleted: () => void }> = ({ item, providerName, user, canEdit, onDeleted }) => {
  const [date, setDate] = useState('');
  const [taken, setTaken] = useState(false);
  const [open, setOpen] = useState(false);
  const w = kindWord(item.kind);
  useEffect(() => {
    setTaken(false);
    if (date) isTaken(item.id, date).then(setTaken).catch(() => {});
  }, [date, item.id, open]);
  return (
    <div className="rounded-2xl border border-[#E8DCF3] p-3 space-y-3">
      {item.status === 'pending' && <p className="text-[11px] font-bold text-[#8E6F2D] bg-[#FDF7EA] rounded-lg px-3 py-1.5">قيد المراجعة، مش ظاهر للزوار لحد ما VÉLORA توافق</p>}
      <Photos photos={item.photos} alt={item.titleAr} />
      <div>
        <p className="font-bold text-[#24172E] text-sm">{item.titleAr}</p>
        {item.descriptionAr && <p className="text-xs text-[#5E4D6B] leading-relaxed mt-0.5">{item.descriptionAr}</p>}
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-[#5E4D6B]">
        <CalendarDays className="w-4 h-4 text-[#5B3278]" /> تاريخ المناسبة
        <input type="date" min={todayIso()} value={date} onChange={(e) => setDate(e.target.value)} className="flex-1 px-2 py-1.5 rounded-lg border border-[#E8DCF3] bg-[#FAF7FD] text-sm tabular-nums" />
      </label>
      {taken && <p className="text-xs font-bold text-[#B4232A] bg-[#FDF1F2] rounded-lg px-3 py-2">للأسف {item.kind === 'dress' ? 'هذا الفستان' : 'هذه البدلة'} غير متاح في هذا اليوم</p>}
      <button type="button" disabled={!date || taken}
        onClick={() => { if (!user) { requireAccount(); return; } setOpen(true); }}
        className="w-full py-2.5 rounded-xl bg-[#5B3278] text-white font-bold text-sm disabled:opacity-40">
        استأجر {w}
      </button>
      {!date && <p className="text-[11px] text-[#6B5A78] -mt-1">اختار التاريخ الأول.</p>}
      {canEdit && (
        <button type="button" onClick={async () => { if (window.confirm('حذف العنصر ده؟')) { await removeItem(item.id); onDeleted(); } }} className="inline-flex items-center gap-1 text-xs text-[#B4232A] font-semibold"><Trash2 className="w-3.5 h-3.5" /> حذف</button>
      )}
      {open && user && <RentModal item={item} date={date} providerName={providerName} user={user} onClose={() => { setOpen(false); }} />}
    </div>
  );
};

const AddItem: React.FC<{ serviceId: string; kind: RentalKind; user: UserProfile; onAdded: () => void }> = ({ serviceId, kind, user, onAdded }) => {
  const [show, setShow] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!show) return <button type="button" onClick={() => setShow(true)} className="w-full py-2.5 rounded-xl border border-dashed border-[#C9B1E0] text-[#5B3278] text-sm font-bold inline-flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> أضف {kind === 'dress' ? 'فستان' : 'بدلة'} للإيجار</button>;
  return (
    <div className="rounded-2xl border border-[#E8DCF3] p-3 space-y-2">
      <input className={field} placeholder={kind === 'dress' ? 'اسم الفستان' : 'اسم البدلة'} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className={field} rows={2} placeholder="وصف قصير (المقاس، اللون...)" maxLength={1500} value={desc} onChange={(e) => setDesc(e.target.value)} />
      <div className="flex gap-2 overflow-x-auto">{photos.map((p, i) => <img key={i} src={resolveMediaUrl(p)} alt="" className="h-20 w-16 object-cover rounded-lg" />)}</div>
      <label className="flex items-center justify-center gap-2 py-2 rounded-xl bg-[#FAF7FD] border border-dashed border-[#C9B1E0] text-[#5B3278] text-sm font-semibold cursor-pointer">
        <Upload className="w-4 h-4" /> {busy ? 'جاري الرفع...' : 'ارفع صور (كذا صورة)'}
        <input type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
          const fs = Array.from(e.target.files || []).slice(0, 20 - photos.length); if (!fs.length) return;
          setBusy(true); setErr('');
          try { const out: string[] = []; for (const f of fs) out.push(await uploadImageFile(f)); setPhotos((x) => [...x, ...out]); } catch { setErr('تعذر رفع صورة، جرّب صورة أصغر.'); }
          setBusy(false);
        }} />
      </label>
      {err && <p className="text-xs font-bold text-[#B4232A]">{err}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !title.trim()} onClick={async () => {
          const id = `ri-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          try { await saveItem({ id, ownerId: user.id, serviceId, kind, titleAr: title.trim(), descriptionAr: desc.trim(), photos, status: user.role === 'admin' ? 'approved' : 'pending', createdAt: new Date().toISOString() }); setShow(false); setTitle(''); setDesc(''); setPhotos([]); onAdded(); } catch { setErr('تعذر الحفظ.'); }
        }} className="flex-1 py-2.5 rounded-xl bg-[#5B3278] text-white font-bold text-sm disabled:opacity-50">حفظ</button>
        <button type="button" onClick={() => setShow(false)} className="px-4 py-2.5 rounded-xl bg-[#FAF7FD] text-[#5B3278] font-bold text-sm">إلغاء</button>
      </div>
    </div>
  );
};

/** Rental list on a dress/suit provider's profile. Owner and admin can add items; everyone can rent. */
export const RentalPanel: React.FC<{ serviceId: string; ownerId: string; category: string; providerName: string; user: UserProfile | null }> = ({ serviceId, ownerId, category, providerName, user }) => {
  const kind: RentalKind | null = category === 'dresses' ? 'dress' : category === 'suits' ? 'suit' : null;
  const [items, setItems] = useState<RentalItem[] | null>(null);
  const canEdit = !!user && (user.id === ownerId || user.role === 'admin');
  const reload = () => { loadItems(serviceId, user ? { id: user.id, admin: user.role === 'admin', owner: user.id === ownerId } : undefined).then(setItems).catch(() => setItems([])); };
  useEffect(reload, [serviceId, user?.id]);
  if (!kind) return null;
  return (
    <div className="space-y-3" dir="rtl">
      <h4 className="font-serif font-bold text-[#24172E] flex items-center gap-2"><Shirt className="w-4 h-4 text-[#5B3278]" /> {kind === 'dress' ? 'فساتين للإيجار' : 'بدل للإيجار'}</h4>
      <Policy />
      {items === null && <p className="text-xs text-[#6B5A78]">جاري التحميل...</p>}
      {items?.length === 0 && <p className="text-xs text-[#6B5A78]">لسه مفيش {kind === 'dress' ? 'فساتين' : 'بدل'} مضافة.</p>}
      {items?.map((it) => <ItemCard key={it.id} item={it} providerName={providerName} user={user} canEdit={canEdit} onDeleted={reload} />)}
      {canEdit && user && <AddItem serviceId={serviceId} kind={kind} user={user} onAdded={reload} />}
    </div>
  );
};
