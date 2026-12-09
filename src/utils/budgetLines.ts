import type { BookingRecord, CouplePrepItem, CoupleChecklistCategory, ServiceCategoryKey, ServiceRecord } from '../types/velora';
import { COUPLE_PREP_CATEGORIES } from './veloraLogic';

const SERVICE_TO_PREP: Record<ServiceCategoryKey, CoupleChecklistCategory> = {
  decor: 'decor',
  planning: 'other',
  flowers: 'flowers',
  kosha: 'kosha',
  dresses: 'dress',
  makeup: 'makeup_hair',
  suits: 'other',
  barber: 'other',
  session_location: 'other',
  hair: 'makeup_hair',
  cars: 'other',
  music: 'music',
  catering: 'catering',
  extras: 'other',
  other: 'other',
};

export function bookingCategory(b: BookingRecord, services: ServiceRecord[]): CoupleChecklistCategory {
  if (b.targetType === 'venue') return 'venue';
  if (b.targetType === 'photographer') return 'photographer';
  const s = services.find((x) => x.id === b.targetId);
  return s ? SERVICE_TO_PREP[s.category] || 'other' : 'other';
}

export interface BudgetLine {
  category: CoupleChecklistCategory;
  label: string;
  item?: CouplePrepItem;
  included: boolean;
  booked: BookingRecord[];
  bookedTotal: number;
  amount: number;
}

export function buildBudgetLines(
  prepItems: CouplePrepItem[],
  bookings: BookingRecord[],
  services: ServiceRecord[],
  userId: string | undefined
): BudgetLine[] {
  const mine = bookings.filter(
    (b) => !!userId && b.clientId === userId && b.status !== 'rejected' && b.status !== 'cancelled'
  );
  const cats = COUPLE_PREP_CATEGORIES.map((c) => ({ category: c.category, label: c.labelAr }));
  if (!cats.some((c) => c.category === 'other')) cats.push({ category: 'other', label: 'مصاريف أخرى' });
  return cats.map(({ category, label }) => {
    const item = prepItems.find((p) => p.category === category);
    const booked = mine.filter((b) => bookingCategory(b, services) === category);
    const bookedTotal = booked.reduce((s, b) => s + Math.max(0, Number(b.estimatedTotalEgp) || 0), 0);
    const included = booked.length > 0 || (item ? item.included ?? item.allocatedEgp > 0 : false);
    const amount = booked.length > 0 ? bookedTotal : included ? Math.max(0, Number(item?.allocatedEgp) || 0) : 0;
    return { category, label, item, included, booked, bookedTotal, amount };
  });
}
