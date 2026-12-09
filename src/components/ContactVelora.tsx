import React from 'react';
import { MessageCircle } from 'lucide-react';
import { requireAccount } from '../utils/authGate';
import { VELORA_WHATSAPP } from '../config/contact';
import { normalizeEgyptWhatsAppPhone } from '../utils/veloraLogic';
import { countContactClick } from '../utils/contactClicks';

const KIND_AR: Record<string, string> = { venue: 'القاعة', photographer: 'المصور', service: 'الخدمة' };

/** "تواصل": opens WhatsApp to Velora's own number with a prefilled message. Provider numbers are never shown. */
export const ContactVelora: React.FC<{
  kind: 'venue' | 'photographer' | 'service';
  title: string;
  date?: string;
  className?: string;
  compact?: boolean;
  /** Listing id and owner, for the click counter (a number only, no user data). */
  targetId?: string;
  ownerId?: string;
  /** When set and valid, WhatsApp opens straight to the provider instead of Velora. */
  directPhone?: string;
}> = ({ kind, title, date, className = '', compact, targetId, ownerId, directPhone }) => {
  const direct = directPhone ? normalizeEgyptWhatsAppPhone(directPhone) : null;
  const text = `مرحبًا VÉLORA، عايز أستفسر عن ${KIND_AR[kind]}: ${title}${date ? ` بتاريخ ${date}` : ''}`;
  const href = direct
    ? `https://wa.me/${direct}?text=${encodeURIComponent(`مرحبًا، تواصلت معك من منصة VÉLORA بخصوص: ${title}${date ? ` بتاريخ ${date}` : ''}`)}`
    : `https://wa.me/${VELORA_WHATSAPP}?text=${encodeURIComponent(text)}`;
  return (
    <a
      data-testid="contact-velora"
      href={href}
      onClick={(e) => { if (!requireAccount()) { e.preventDefault(); return; } if (targetId) void countContactClick(kind, targetId, ownerId || '', title); }}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25A244] hover:bg-[#1E8A39] text-white font-bold transition-colors ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs'} ${className}`}
    >
      <MessageCircle className="w-4 h-4" />
      <span>تواصل</span>
    </a>
  );
};
