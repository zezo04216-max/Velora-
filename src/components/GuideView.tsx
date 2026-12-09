import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Users, Sparkles, Tag, X, Send } from 'lucide-react';
import { GUIDE_CATEGORIES, guideCardsFor, type GuideCard, type GuideCategory } from '../content/guideData';
import { apiFetch } from '../utils/api';
import { EGYPT_GOVERNORATES } from '../utils/veloraLogic';
import type { CustomerRequestRecord, UserProfile, UserRole } from '../types/velora';

interface GuideViewProps {
  initialCategory?: string;
  user: UserProfile | null;
  onRequireAuth: (role?: UserRole) => void;
  onRequestCreated: (req: CustomerRequestRecord) => void;
}

const CAT_FROM_PATH = (): GuideCategory => {
  if (typeof window === 'undefined') return 'hair';
  const parts = window.location.pathname.split('/').filter(Boolean);
  const hit = GUIDE_CATEGORIES.find((c) => c.id === parts[1]);
  return hit ? hit.id : 'hair';
};

export const GuideView: React.FC<GuideViewProps> = ({ initialCategory, user, onRequireAuth, onRequestCreated }) => {
  const [category, setCategory] = useState<GuideCategory>(() => {
    const hit = GUIDE_CATEGORIES.find((c) => c.id === initialCategory);
    return hit ? hit.id : CAT_FROM_PATH();
  });
  const [active, setActive] = useState<GuideCard | null>(null);
  const [eventDate, setEventDate] = useState('');
  const [city, setCity] = useState('القاهرة');
  const [guests, setGuests] = useState('');
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);

  const cards = useMemo(() => guideCardsFor(category), [category]);
  const catLabel = GUIDE_CATEGORIES.find((c) => c.id === category)?.label || '';

  useEffect(() => {
    const hit = GUIDE_CATEGORIES.find((c) => c.id === initialCategory);
    if (hit) setCategory(hit.id);
  }, [initialCategory]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const meta = GUIDE_CATEGORIES.find((c) => c.id === category);
      if (meta) window.history.replaceState(null, '', meta.route);
      document.title = `دليل ${meta?.label || ''} | VÉLORA`;
    }
  }, [category]);

  const openCard = (card: GuideCard) => {
    setActive(card);
    setMsg('');
    setDone(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active) return;
    setSubmitting(true);
    setMsg('');
    const payload = {
      requestSection: (category === 'photographers' ? 'photographer' : 'service') as 'photographer' | 'service',
      titleAr: `طلب عرض ${catLabel} — ${active.type} في ${active.area}`,
      eventDate,
      city,
      area: active.area,
      guestsCount: Number(guests) || 0,
      budgetEgp: Number(budget) || 0,
      preferredType: active.type,
      requestedServices: [active.type, active.style],
      notesAr: notes,
      guideCardId: active.id,
    };
    try {
      const res = user
        ? await apiFetch<{ request: CustomerRequestRecord }>('/api/requests', {
            method: 'POST',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ request: CustomerRequestRecord }>('/api/requests/guest', {
            method: 'POST',
            body: JSON.stringify({ ...payload, guestName, guestPhone }),
          });
      onRequestCreated(res.request);
      setDone(true);
      setMsg('تم إرسال الطلب، وفريق VÉLORA هيتواصل معاك بالعروض.');
      setEventDate('');
      setGuests('');
      setBudget('');
      setNotes('');
      setGuestName('');
      setGuestPhone('');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر إرسال الطلب.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7FD] pt-24 pb-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="text-center mb-6">
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#24172E]">دليل فيلورا</h1>
          <p className="mt-2 text-sm text-[#5E4D6B] leading-relaxed max-w-2xl mx-auto">
            كروت مختارة لكل قسم: النوع، المنطقة، الستايل، السعة، ونطاق سعر تقريبي. اختار اللي يناسبك واطلب عرض.
          </p>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-3 mb-5 -mx-1 px-1">
          {GUIDE_CATEGORIES.map((c) => {
            const on = c.id === category;
            return (
              <button
                key={c.id}
                onClick={() => setCategory(c.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold border transition-colors ${
                  on
                    ? 'bg-[#5B3278] text-white border-[#5B3278]'
                    : 'bg-white text-[#5E4D6B] border-[#E8DCF3] hover:border-[#C5A25D]'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cards.map((card) => (
            <div key={card.id} className="rounded-2xl overflow-hidden bg-white border border-[#E8DCF3] shadow-sm flex flex-col">
              <img
                src={card.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="w-full aspect-[4/3] object-cover bg-[#F3ECF9]"
              />
              <div className="p-3.5 flex flex-col gap-2 flex-1">
                <div className="text-sm font-bold text-[#24172E]">{card.type}</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-[#5E4D6B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#C5A25D]" />
                    {card.area}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#C5A25D]" />
                    {card.style}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#C5A25D]" />
                    {card.capacity}
                  </span>
                </div>
                <div className="mt-auto pt-1 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#24172E]">
                    <Tag className="w-3.5 h-3.5 text-[#C5A25D]" />
                    {card.price}
                  </span>
                  <button
                    onClick={() => openCard(card)}
                    className="rounded-xl bg-[#5B3278] hover:bg-[#24172E] text-white text-[11px] font-bold px-3 py-2 transition-colors"
                  >
                    اطلب عرض
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {active && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <div className="text-base font-bold text-[#24172E]">اطلب عرض</div>
                <div className="text-[11px] text-[#5E4D6B] mt-1">
                  {active.type} · {active.area} · {active.style}
                </div>
              </div>
              <button onClick={() => setActive(null)} aria-label="إغلاق" className="text-[#5E4D6B] hover:text-[#24172E]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              {!user && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">الاسم</label>
                    <input
                      required
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="اسمك بالكامل"
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">رقم الموبايل</label>
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      pattern="01[0-9]{9}"
                      maxLength={11}
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value.replace(/[^0-9]/g, ''))}
                      placeholder="01xxxxxxxxx"
                      className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm tabular-nums"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">تاريخ المناسبة</label>
                <input
                  required
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">المحافظة</label>
                <select
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm font-semibold"
                >
                  {EGYPT_GOVERNORATES.map((gov) => (
                    <option key={gov} value={gov}>{gov}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">عدد الضيوف</label>
                  <input
                    type="number"
                    min={1}
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">الميزانية (ج.م)</label>
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5E4D6B] mb-1">ملاحظات</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="أي تفاصيل تحب تضيفها"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm resize-none"
                />
              </div>
              {msg && (
                <div className={`p-3 rounded-xl text-xs font-semibold ${done ? 'bg-[#F3ECF9] border border-[#C5A25D]/40 text-[#24172E]' : 'bg-[#FDECEC] border border-[#E5B4B4] text-[#8A2B2B]'}`}>
                  {msg}
                </div>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#5B3278] hover:bg-[#24172E] disabled:opacity-60 text-white text-sm font-bold py-3 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'بيتبعت...' : 'ابعت الطلب'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
