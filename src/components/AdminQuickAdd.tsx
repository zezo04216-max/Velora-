import React, { useCallback, useEffect, useState } from 'react';
import { collection, doc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { Camera, Plus } from 'lucide-react';
import { apiFetch, uploadImageFile } from '../utils/api';
import { db } from '../utils/firebase';
import { canAddAs } from '../utils/veloraLogic';
import type { UserProfile } from '../types/velora';

type Kind = 'venue' | 'photographer' | 'service';
const VILLAGES = ['الباجور', 'كتامية', 'بير شمس', 'بهناي'];
const COL: Record<Kind, 'venues' | 'photographers' | 'services'> = { venue: 'venues', photographer: 'photographers', service: 'services' };
const ROLE: Record<Kind, string> = { venue: 'venue_owner', photographer: 'photographer', service: 'service_provider' };
const KIND_AR: Record<Kind, string> = { venue: 'قاعة', photographer: 'مصور', service: 'خدمة' };

interface Lead {
  id: string;
  kind: Kind;
  listingId: string;
  title: string;
  providerName: string;
  phone: string;
  village: string;
  publicPhone: boolean;
  createdAt: string;
  claimedBy?: string;
}

/** Admin only: add a listing for a provider in about two minutes from a phone, then hand it to the owner later. */
export const AdminQuickAdd: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [kind, setKind] = useState<Kind>('venue');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [village, setVillage] = useState(VILLAGES[0]);
  const [price, setPrice] = useState('');
  const [phone, setPhone] = useState('');
  const [publicPhone, setPublicPhone] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [emails, setEmails] = useState<Record<string, string>>({});

  const loadLeads = useCallback(async () => {
    if (!db) return;
    const s = await getDocs(collection(db, 'providerLeads'));
    setLeads(s.docs.map((x) => x.data() as Lead).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, []);
  useEffect(() => {
    void loadLeads().catch(() => {});
  }, [loadLeads]);

  const save = async () => {
    if (!db) return;
    if (!title.trim() || !provider.trim()) return setMsg('اكتب اسم الإعلان واسم صاحب الخدمة.');
    setBusy(true);
    setMsg('');
    try {
      const urls: string[] = [];
      for (const f of files.slice(0, 4)) urls.push(await uploadImageFile(f));
      const p = Number(price) || undefined;
      const common = { city: village, coverImage: urls[0], contactPhone: publicPhone ? phone.trim() : '' };
      let listingId = '';
      if (kind === 'venue') {
        const r = await apiFetch<{ venue: { id: string } }>('/api/venues', { method: 'POST', body: JSON.stringify({ ...common, titleAr: title.trim(), area: village, pricePerEvent: p, galleryImages: urls.length ? urls : undefined }) });
        listingId = r.venue.id;
        await updateDoc(doc(db, 'venues', listingId), { ownerName: provider.trim() });
      } else if (kind === 'photographer') {
        const r = await apiFetch<{ photographer: { id: string } }>('/api/photographers', { method: 'POST', body: JSON.stringify({ ...common, displayName: title.trim(), studioLocation: village, startingPrice: p, avatarUrl: urls[0], albumPhotos: urls.length ? urls : undefined }) });
        listingId = r.photographer.id;
      } else {
        const r = await apiFetch<{ service: { id: string } }>('/api/services', { method: 'POST', body: JSON.stringify({ ...common, titleAr: title.trim(), area: village, startingPrice: p, galleryImages: urls.length ? urls : undefined }) });
        listingId = r.service.id;
        await updateDoc(doc(db, 'services', listingId), { providerName: provider.trim() });
      }
      const lead: Lead = { id: listingId, kind, listingId, title: title.trim(), providerName: provider.trim(), phone: phone.trim(), village, publicPhone, createdAt: new Date().toISOString() };
      await setDoc(doc(db, 'providerLeads', listingId), lead);
      setMsg(`تمت إضافة ${KIND_AR[kind]} «${title.trim()}» ونشرها.`);
      setTitle('');
      setProvider('');
      setPrice('');
      setPhone('');
      setPublicPhone(false);
      setFiles([]);
      await loadLeads();
      onDone();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذرت الإضافة.');
    } finally {
      setBusy(false);
    }
  };

  const transfer = async (l: Lead) => {
    if (!db) return;
    const email = (emails[l.id] || '').trim().toLowerCase();
    if (!email) return setMsg('اكتب بريد حساب المالك.');
    try {
      const s = await getDocs(query(collection(db, 'users'), where('email', '==', email)));
      if (s.empty) return setMsg('لا يوجد حساب بهذا البريد. اطلب منه التسجيل أولًا.');
      const owner = s.docs[0].data() as UserProfile;
      if (!canAddAs(owner, ROLE[l.kind])) {
        return setMsg(`نوع الحساب لا يسمح بإضافة ${KIND_AR[l.kind]} (نوع الحساب: ${owner.role}). المسار مقفول على النوع.`);
      }
      const patch: Record<string, unknown> = { ownerId: owner.id };
      if (l.kind === 'venue') patch.ownerName = owner.name;
      if (l.kind === 'service') patch.providerName = owner.name;
      await updateDoc(doc(db, COL[l.kind], l.listingId), patch);
      await updateDoc(doc(db, 'providerLeads', l.id), { claimedBy: owner.id });
      setMsg(`تم نقل «${l.title}» إلى ${owner.name}.`);
      await loadLeads();
      onDone();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذر النقل.');
    }
  };

  const inp = 'mt-1 w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] text-sm bg-white';
  return (
    <div className="space-y-4" data-testid="quick-add">
      <div className="velora-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#24172E]"><Plus className="w-4 h-4 text-[#5B3278]" />إضافة سريعة لمقدم خدمة</div>
        <div className="flex gap-2">
          {(['venue', 'photographer', 'service'] as Kind[]).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`flex-1 py-2 rounded-xl text-xs font-bold border ${kind === k ? 'bg-[#5B3278] text-white border-[#5B3278]' : 'border-[#E8DCF3] text-[#5B3278]'}`}>{KIND_AR[k]}</button>
          ))}
        </div>
        <label className="block text-xs font-bold text-[#24172E]">{kind === 'photographer' ? 'اسم المصور أو الاستوديو' : kind === 'venue' ? 'اسم القاعة' : 'عنوان الخدمة'}<input className={inp} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="block text-xs font-bold text-[#24172E]">اسم صاحب الخدمة<input className={inp} value={provider} onChange={(e) => setProvider(e.target.value)} /></label>
        <label className="block text-xs font-bold text-[#24172E]">القرية
          <select className={inp} value={village} onChange={(e) => setVillage(e.target.value)}>{VILLAGES.map((v) => <option key={v}>{v}</option>)}</select>
        </label>
        <label className="block text-xs font-bold text-[#24172E]">{kind === 'venue' ? 'سعر الفرح (ج.م)' : 'السعر يبدأ من (ج.م)'}<input className={inp} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="block text-xs font-bold text-[#24172E]">رقم التليفون (خاص بالإدارة)<input className={inp} dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-xs font-semibold text-[#5E4D6B]"><input type="checkbox" checked={publicPhone} onChange={(e) => setPublicPhone(e.target.checked)} />صاحب الخدمة وافق على إظهار رقمه للعملاء (غير ذلك يبقى الرقم خاصًا)</label>
        <label className="flex items-center gap-2 text-xs font-bold text-[#5B3278] border border-dashed border-[#CDB8E3] rounded-xl p-3 cursor-pointer"><Camera className="w-4 h-4" />{files.length ? `${files.length} صورة مختارة` : 'اختر حتى 4 صور'}
          <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 4))} />
        </label>
        {msg && <p className="text-xs font-semibold text-[#5B3278] bg-[#FAF7FD] border border-[#E8DCF3] rounded-xl p-2.5">{msg}</p>}
        <button type="button" disabled={busy} onClick={save} className="w-full py-3 rounded-xl bg-[#5B3278] text-white text-sm font-bold disabled:opacity-50">{busy ? 'جاري الحفظ...' : 'حفظ ونشر'}</button>
      </div>
      <div className="velora-card rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#24172E]">إضافاتي السريعة ونقلها للمالك</h3>
        {leads.length === 0 && <p className="text-xs text-[#7A6A88]">لا توجد إضافات بعد.</p>}
        {leads.map((l) => (
          <div key={l.id} className="p-3 rounded-xl bg-[#FAF7FD] border border-[#E8DCF3] space-y-2">
            <div className="text-sm font-bold text-[#24172E]">{KIND_AR[l.kind]}: {l.title}</div>
            <div className="text-[11px] text-[#6B5A78]">{l.providerName} · {l.village}{l.phone ? <> · <span dir="ltr">{l.phone}</span></> : ''}{l.publicPhone ? ' · الرقم ظاهر للعملاء' : ' · الرقم خاص'}</div>
            {l.claimedBy ? <div className="text-[11px] font-bold text-[#2F7A4B]">تم النقل لحساب المالك</div> : (
              <div className="flex gap-2">
                <input dir="ltr" placeholder="بريد حساب المالك" className="flex-1 px-3 py-2 rounded-xl border border-[#E8DCF3] text-xs" value={emails[l.id] || ''} onChange={(e) => setEmails((x) => ({ ...x, [l.id]: e.target.value }))} />
                <button type="button" onClick={() => transfer(l)} className="px-3 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold">نقل</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
