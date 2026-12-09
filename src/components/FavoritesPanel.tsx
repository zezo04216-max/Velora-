import React, { useMemo, useState } from 'react';
import { Heart, Star } from 'lucide-react';
import type { FavoriteRecord, PhotographerRecord, ServiceRecord, TargetEntityType, VenueRecord } from '../types/velora';
import { resolveMediaUrl } from '../utils/veloraAssets';
import { formatEgp } from '../utils/veloraLogic';

interface Props {
  favorites: FavoriteRecord[];
  venues: VenueRecord[];
  photographers: PhotographerRecord[];
  services: ServiceRecord[];
  onToggleFavorite: (type: TargetEntityType, id: string) => void;
  onOpenVenue: (id: string) => void;
  onOpenPhotographer: (id: string) => void;
  onOpenServices: () => void;
}

type Item = {
  key: string;
  type: TargetEntityType;
  id: string;
  title: string;
  city: string;
  cover: string;
  price: number;
  discount: number;
  rating: number;
  reviews: number;
  extra: string;
};

const TYPE_LABEL: Record<TargetEntityType, string> = { venue: 'قاعات', photographer: 'مصورين', service: 'خدمات' };

export const FavoritesPanel: React.FC<Props> = ({ favorites, venues, photographers, services, onToggleFavorite, onOpenVenue, onOpenPhotographer, onOpenServices }) => {
  const [picked, setPicked] = useState<string[]>([]);
  const items = useMemo<Item[]>(() => {
    const has = (t: TargetEntityType, id: string) => favorites.some((f) => f.targetType === t && f.targetId === id);
    return [
      ...venues.filter((v) => has('venue', v.id)).map((v): Item => ({ key: `venue:${v.id}`, type: 'venue', id: v.id, title: v.titleAr, city: v.city, cover: v.coverImage, price: v.pricePerEvent, discount: v.discountPercent, rating: v.avgRating, reviews: v.reviewsCount, extra: `${v.capacityMin}-${v.capacityMax} فرد` })),
      ...photographers.filter((p) => has('photographer', p.id)).map((p): Item => ({ key: `photographer:${p.id}`, type: 'photographer', id: p.id, title: p.displayName, city: p.city, cover: p.coverImage, price: p.startingPrice, discount: p.discountPercent, rating: p.avgRating, reviews: p.reviewsCount, extra: `${p.yearsExperience} سنة خبرة` })),
      ...services.filter((s) => has('service', s.id)).map((s): Item => ({ key: `service:${s.id}`, type: 'service', id: s.id, title: s.titleAr, city: s.city, cover: s.coverImage, price: s.startingPrice, discount: s.discountPercent, rating: s.avgRating, reviews: s.reviewsCount, extra: s.providerName })),
    ];
  }, [favorites, venues, photographers, services]);

  const pickedItems = picked.map((k) => items.find((i) => i.key === k)).filter(Boolean) as Item[];
  const pickedType = pickedItems[0]?.type;
  const net = (i: Item) => Math.round(i.price * (1 - (i.discount || 0) / 100));
  const cheapest = pickedItems.length > 1 ? Math.min(...pickedItems.map(net)) : -1;

  const togglePick = (it: Item) => {
    setPicked((cur) => {
      if (cur.includes(it.key)) return cur.filter((k) => k !== it.key);
      const sameType = cur.filter((k) => k.startsWith(it.type + ':'));
      return [...sameType, it.key].slice(-3);
    });
  };
  const open = (it: Item) => (it.type === 'venue' ? onOpenVenue(it.id) : it.type === 'photographer' ? onOpenPhotographer(it.id) : onOpenServices());

  if (items.length === 0) {
    return (
      <div className="velora-card rounded-3xl p-10 text-center space-y-2">
        <Heart className="w-8 h-8 text-[#5B3278] mx-auto" />
        <p className="text-base font-bold text-[#24172E]">مفيش حاجة في مفضلتك لسه</p>
        <p className="text-xs text-[#5E4D6B]">دوس على القلب في أي قاعة أو مصور أو خدمة عشان تحفظها هنا وتقارن بينهم.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-[#5E4D6B]">اختار من 2 لـ 3 من نفس النوع (قاعات أو مصورين أو خدمات) وهتظهرلك مقارنة جنب بعض.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((it) => {
          const on = picked.includes(it.key);
          return (
            <div key={it.key} className={`velora-card rounded-2xl overflow-hidden border ${on ? 'border-[#5B3278]' : 'border-transparent'}`}>
              <button type="button" onClick={() => open(it)} className="block w-full text-right">
                <img src={resolveMediaUrl(it.cover)} alt={it.title} loading="lazy" className="w-full h-36 object-cover" />
              </button>
              <div className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold text-[#5B3278]">{TYPE_LABEL[it.type]}</p>
                    <h3 className="text-sm font-bold text-[#24172E]">{it.title}</h3>
                    <p className="text-xs text-[#5E4D6B]">{it.city}</p>
                  </div>
                  <button type="button" aria-label="شيل من المفضلة" onClick={() => { onToggleFavorite(it.type, it.id); setPicked((c) => c.filter((k) => k !== it.key)); }} className="p-2 rounded-full bg-[#F3ECF9]">
                    <Heart className="w-4 h-4 text-[#5B3278] fill-[#5B3278]" />
                  </button>
                </div>
                <p className="text-xs font-bold text-[#5B3278] tabular-nums">يبدأ من {formatEgp(net(it))}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => open(it)} className="flex-1 py-2 rounded-xl border border-[#E8DCF3] text-xs font-bold text-[#24172E]">عرض</button>
                  <button type="button" onClick={() => togglePick(it)} className={`flex-1 py-2 rounded-xl text-xs font-bold ${on ? 'bg-[#5B3278] text-white' : 'bg-[#F3ECF9] text-[#5B3278]'}`}>{on ? 'تم الاختيار' : 'قارن'}</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pickedItems.length >= 2 && (
        <div className="velora-card rounded-3xl p-5 space-y-3 overflow-x-auto">
          <h2 className="font-display text-lg font-bold text-[#24172E]">المقارنة ({TYPE_LABEL[pickedType!]})</h2>
          <table className="w-full text-xs text-right min-w-[320px]">
            <thead>
              <tr className="text-[#5E4D6B]">
                <th className="py-2 pl-2 font-semibold"></th>
                {pickedItems.map((i) => (
                  <th key={i.key} className="py-2 px-2 font-bold text-[#24172E]">{i.title}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-[#24172E]">
              <tr className="border-t border-[#F0E7F8]">
                <td className="py-2 pl-2 text-[#5E4D6B]">السعر بعد الخصم</td>
                {pickedItems.map((i) => (
                  <td key={i.key} className={`py-2 px-2 font-bold tabular-nums ${net(i) === cheapest ? 'text-[#2F7D4F]' : ''}`}>{formatEgp(net(i))}{net(i) === cheapest ? ' ✓ الأرخص' : ''}</td>
                ))}
              </tr>
              <tr className="border-t border-[#F0E7F8]">
                <td className="py-2 pl-2 text-[#5E4D6B]">الخصم</td>
                {pickedItems.map((i) => (<td key={i.key} className="py-2 px-2 tabular-nums">{i.discount ? `${i.discount}%` : 'لا يوجد'}</td>))}
              </tr>
              <tr className="border-t border-[#F0E7F8]">
                <td className="py-2 pl-2 text-[#5E4D6B]">المكان</td>
                {pickedItems.map((i) => (<td key={i.key} className="py-2 px-2">{i.city}</td>))}
              </tr>
              <tr className="border-t border-[#F0E7F8]">
                <td className="py-2 pl-2 text-[#5E4D6B]">{pickedType === 'venue' ? 'السعة' : pickedType === 'photographer' ? 'الخبرة' : 'المقدم'}</td>
                {pickedItems.map((i) => (<td key={i.key} className="py-2 px-2">{i.extra}</td>))}
              </tr>
              <tr className="border-t border-[#F0E7F8]">
                <td className="py-2 pl-2 text-[#5E4D6B]">التقييم</td>
                {pickedItems.map((i) => (
                  <td key={i.key} className="py-2 px-2 tabular-nums"><span className="inline-flex items-center gap-1"><Star className="w-3 h-3 text-[#C5A25D] fill-[#C5A25D]" />{i.reviews > 0 ? `${i.rating.toFixed(1)} (${i.reviews})` : 'جديد'}</span></td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
