import React from 'react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../utils/api';
import type { BookingRecord, TargetEntityType, UserProfile } from '../types/velora';

/** Id of the user's confirmed booking with this listing, or null. Only such users may leave a review. */
export function useReviewBooking(user: UserProfile | null, targetType: TargetEntityType, targetId: string): string | null {
  const [bookingId, setBookingId] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    setBookingId(null);
    if (!user || !targetId) return;
    apiFetch<{ bookings: BookingRecord[] }>('/api/bookings')
      .then((res) => {
        const hit = (res.bookings || []).find(
          (b) => b.status === 'confirmed' && b.targetType === targetType && b.targetId === targetId && b.clientId === user.id
        );
        if (!off) setBookingId(hit ? hit.id : null);
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [user, targetType, targetId]);
  return bookingId;
}

export const VerifiedBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 rounded-full bg-[#F3ECF9] px-2 py-0.5 text-[10px] font-bold text-[#5B3278]">✓ حجز مؤكد</span>
);

export const REVIEW_LOCKED_TEXT = 'التقييم متاح لمن أكد حجزه مع هذا المقدم فقط، عشان كل التقييمات تكون حقيقية.';
