import React from 'react';
import { ArrowLeft, MapPin, Sparkles, Users, Tag } from 'lucide-react';
import { GUIDE_CATEGORIES, guideCardsFor, type GuideCategory } from '../content/guideData';

/** Service categories that have no approved providers yet fall back to their guide cards. */
export const GUIDE_FOR_SERVICE_CATEGORY: Partial<Record<string, GuideCategory>> = {
  kosha: 'kosha',
  makeup: 'makeup',
  hair: 'hair',
  cars: 'cars',
};

export const guideCategoryFor = (key: string): GuideCategory | null => GUIDE_FOR_SERVICE_CATEGORY[key] || null;

/** In-app navigation to a guide page (no full reload, keeps the SPA route in sync). */
export const openGuide = (category: GuideCategory) => {
  if (typeof window === 'undefined') return;
  const meta = GUIDE_CATEGORIES.find((c) => c.id === category);
  window.history.pushState(null, '', meta ? meta.route : '/guide');
  window.dispatchEvent(new PopStateEvent('popstate'));
};

interface GuideTeaserProps {
  category: GuideCategory;
  variant: 'grid' | 'link' | 'home';
  count?: number;
}

export const GuideTeaser: React.FC<GuideTeaserProps> = ({ category, variant, count = 8 }) => {
  const label = GUIDE_CATEGORIES.find((c) => c.id === category)?.label || '';
  const cards = guideCardsFor(category).slice(0, variant === 'home' ? 4 : count);

  if (variant === 'link') {
    return (
      <button
        type="button"
        onClick={() => openGuide(category)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3278] hover:underline"
      >
        <span>شوف دليل {label} كامل</span>
        <ArrowLeft className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#24172E]">دليل {label}</h3>
          <p className="text-xs text-[#5E4D6B] mt-1 leading-relaxed">
            {variant === 'home'
              ? 'كروت مختارة لكل قسم: النوع، المنطقة، الستايل، السعة، ونطاق سعر تقريبي.'
              : 'لسه مفيش مقدمي خدمة معتمدين في القسم ده. دي كروت من الدليل: النوع، المنطقة، الستايل، السعة، ونطاق سعر تقريبي.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openGuide(category)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B3278] hover:bg-[#24172E] text-white text-xs font-bold px-4 py-2.5 transition-colors"
        >
          <span>شوف دليل {label} كله</span>
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div key={card.id} className="velora-card rounded-2xl overflow-hidden flex flex-col">
            <img
              src={card.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="w-full aspect-[4/3] object-cover bg-[#F3ECF9]"
            />
            <div className="p-3.5 flex flex-col gap-1.5 flex-1">
              <div className="text-sm font-bold text-[#24172E]">{card.type}</div>
              <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[11px] text-[#5E4D6B]">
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
              <span className="mt-auto pt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#24172E]">
                <Tag className="w-3.5 h-3.5 text-[#C5A25D]" />
                {card.price}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
