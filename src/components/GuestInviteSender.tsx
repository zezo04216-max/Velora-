import React, { useEffect, useState } from 'react';
import { ChevronDown, MessageCircle, Plus, Trash2, Users } from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { buildInvitationUrl } from '../utils/veloraLogic';
import { db } from '../utils/firebase';

type Guest = { id: string; name: string; phone: string; sent?: boolean };

/** Egyptian-friendly phone cleanup: 01xxxxxxxxx -> 201xxxxxxxxx, 00 prefix dropped. Returns '' if unusable. */
export function toWhatsappDigits(raw: string): string {
  let d = raw.replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0') && d.length === 11) d = `20${d.slice(1)}`;
  return d.length >= 10 && d.length <= 15 ? d : '';
}

const storeKey = (slug: string) => `velora_guests_${slug}`;

export const GuestInviteSender: React.FC<{ slug: string; groomName: string; brideName: string; premium?: boolean }> = ({ slug, groomName, brideName, premium }) => {
  const [remind, setRemind] = useState(false);
  const [open, setOpen] = useState(false);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let cancelled = false;
    // cloud list first (syncs across devices); older device-only list is migrated once
    (async () => {
      let local: Guest[] = [];
      try {
        local = JSON.parse(localStorage.getItem(storeKey(slug)) || '[]');
      } catch {
        local = [];
      }
      if (!db) return setGuests(local);
      try {
        const snap = await getDocs(collection(db, 'invitations', slug, 'guests'));
        const cloud: Guest[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Guest, 'id'>) }))
          .sort((a, b) => String((a as { createdAt?: string }).createdAt || '').localeCompare(String((b as { createdAt?: string }).createdAt || '')));
        if (cloud.length === 0 && local.length) {
          for (const g of local) await save(g);
          localStorage.removeItem(storeKey(slug));
          if (!cancelled) setGuests(local);
        } else if (!cancelled) setGuests(cloud);
      } catch {
        if (!cancelled) setGuests(local);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!db || !premium) return;
    getDoc(doc(db, 'invitations', slug, 'prefs', 'reminders'))
      .then((d) => setRemind(!!(d.exists() && (d.data() as { enabled?: boolean }).enabled)))
      .catch(() => {});
  }, [slug, premium]);

  const toggleRemind = () => {
    if (!db) return;
    const next = !remind;
    setRemind(next);
    setDoc(doc(db, 'invitations', slug, 'prefs', 'reminders'), { enabled: next, updatedAt: new Date().toISOString() }).catch(() => {
      setRemind(!next);
      setErr('تعذر حفظ الاختيار، حاول مرة أخرى.');
    });
  };

  const save = async (g: Guest) => {
    if (!db) return;
    await setDoc(doc(db, 'invitations', slug, 'guests', g.id), {
      name: g.name,
      phone: g.phone,
      sent: !!g.sent,
      createdAt: new Date().toISOString(),
    });
  };

  const persistOne = (next: Guest[], changed?: Guest, removed?: string) => {
    setGuests(next);
    if (changed) save(changed).catch(() => setErr('تعذر الحفظ على السحابة، حاول مرة أخرى.'));
    if (removed && db) deleteDoc(doc(db, 'invitations', slug, 'guests', removed)).catch(() => {});
  };

  const add = () => {
    const n = name.trim();
    if (!n) return setErr('اكتب اسم المدعو.');
    if (!toWhatsappDigits(phone)) return setErr('اكتب رقم واتساب صحيح (مثال: 01012345678).');
    setErr('');
    const g = { id: `g${Date.now()}`, name: n, phone: phone.trim() };
    persistOne([...guests, g], g);
    setName('');
    setPhone('');
  };

  const linkFor = (g: Guest) => `${buildInvitationUrl(window.location.origin, slug)}&g=${encodeURIComponent(g.name)}`;

  const waHref = (g: Guest) => {
    const text = `أهلاً ${g.name} 🤍\nيسعدنا دعوتك لحفل زفاف ${groomName} و${brideName}.\nافتح دعوتك الخاصة من هنا:\n${linkFor(g)}`;
    return `https://wa.me/${toWhatsappDigits(g.phone)}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="rounded-2xl border border-[#E8DCF3] bg-[#FAF7FD]">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-bold text-[#5B3278]">
        <span className="inline-flex items-center gap-2">
          <Users className="w-4 h-4" />
          إرسال الدعوة للمدعوين على واتساب{guests.length ? ` (${guests.length})` : ''}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 space-y-3">
          <p className="text-[11px] text-[#7A6A88] leading-relaxed">
            أضف الاسم والرقم، ثم اضغط «واتساب» لفتح محادثة جاهزة برسالة ورابط خاص بالمدعو. الإرسال بيدك، لا يتم أي إرسال تلقائي. القائمة محفوظة في حسابك وتظهر على كل أجهزتك.
          </p>
          {premium ? (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FBF1F5] border border-[#EBC9D8] cursor-pointer">
              <input type="checkbox" checked={remind} onChange={toggleRemind} className="mt-1 w-4 h-4 accent-[#6E1F45]" />
              <span className="text-xs leading-relaxed text-[#4A1230]">
                <b className="block text-sm">Velora يذكّر ضيوفك</b>
                أوافق أن يرسل فريق VÉLORA تذكيرًا لضيوفي على واتساب قبل الفرح بـ3 أيام ويوم و6 ساعات، باستخدام أرقام القائمة أدناه.
              </span>
            </label>
          ) : (
            <p className="text-[11px] text-[#8A2D5A] font-semibold">تذكير الضيوف «Velora يذكّر ضيوفك» متاح في باقة بريميوم.</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم المدعو" className="px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm focus:outline-none focus:border-[#5B3278]" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} inputMode="tel" dir="ltr" placeholder="01012345678" className="px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm text-right focus:outline-none focus:border-[#5B3278]" />
            <button type="button" onClick={add} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B3278] text-white text-sm font-bold">
              <Plus className="w-4 h-4" />
              إضافة
            </button>
          </div>
          {err && <p className="text-xs font-semibold text-[#9A2D3C]">{err}</p>}
          {!premium && <p className="text-[11px] text-[#8A2D5A] font-semibold">زر واتساب لكل ضيف برسالة جاهزة متاح في باقة بريميوم. هنا يمكنك نسخ الرابط الخاص بكل مدعو وإرساله بنفسك.</p>}
          <div className="space-y-2">
            {guests.map((g) => (
              <div key={g.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E8DCF3]">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#24172E] truncate">{g.name}</div>
                  <div className="text-[11px] text-[#8C799B] tabular-nums" dir="ltr">{g.phone}{g.sent ? ' · تم الفتح' : ''}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {premium ? (
                  <a
                    href={waHref(g)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => persistOne(guests.map((x) => (x.id === g.id ? { ...x, sent: true } : x)), { ...g, sent: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    واتساب
                  </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { void navigator.clipboard?.writeText(linkFor(g)); persistOne(guests.map((x) => (x.id === g.id ? { ...x, sent: true } : x)), { ...g, sent: true }); }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold"
                    >
                      نسخ الرابط
                    </button>
                  )}
                  <button type="button" aria-label="حذف" onClick={() => persistOne(guests.filter((x) => x.id !== g.id), undefined, g.id)} className="p-2 rounded-xl border border-[#E8DCF3] text-[#9A2D3C]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
