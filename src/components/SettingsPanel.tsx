import React, { useState } from 'react';
import { Bell, ChevronDown, FileText, Info, LogOut, MessageCircle, Settings, ShieldCheck } from 'lucide-react';
import { enablePush, pushPermission } from '../utils/push';
import { VELORA_WHATSAPP } from '../config/contact';

const SECTIONS: Array<{ id: string; title: string; icon: React.ComponentType<{ className?: string }>; body: string[] }> = [
  {
    id: 'about',
    title: 'من نحن',
    icon: Info,
    body: [
      'VÉLORA منصة مصرية لتنظيم الأفراح والخطوبة: قاعات، مصورون، خدمات وتجهيزات ودعوات إلكترونية في مكان واحد.',
      'بنوصلك بمقدمي الخدمات المعتمدين ونرتب الحجز معاك خطوة بخطوة، وكل التواصل بيتم من خلال فريق VÉLORA.',
    ],
  },
  {
    id: 'terms',
    title: 'الشروط والأحكام',
    icon: FileText,
    body: [
      'استخدامك لـVÉLORA يعني موافقتك على هذه الشروط.',
      'طلبات الحجز على المنصة هي طلبات حتى يؤكدها مقدم الخدمة ويتم الاتفاق النهائي عبر فريق VÉLORA.',
      'أنت مسؤول عن صحة البيانات التي تدخلها، ويحق للمنصة إيقاف أي حساب يسيء استخدام الخدمة.',
      'الأسعار والتوافر تحددها الجهة مقدمة الخدمة وقد تتغير، والتأكيد النهائي يكون بعد التواصل مع الفريق.',
      'مزايا الاشتراك تظهر في صفحة الباقات وتسري خلال مدة الاشتراك فقط.',
    ],
  },
  {
    id: 'privacy',
    title: 'سياسة الخصوصية',
    icon: ShieldCheck,
    body: [
      'نجمع فقط البيانات اللازمة لتشغيل حسابك وحجوزاتك: الاسم، البريد أو الهاتف، المدينة، وتفاصيل الطلبات.',
      'لا نبيع بياناتك. بياناتك تظهر فقط لك ولفريق VÉLORA وللجهة التي تحجز معها بالقدر اللازم للحجز.',
      'أرقام هواتف مقدمي الخدمات لا تُعرض، والتواصل يتم عبر رقم VÉLORA.',
      'إشعارات الهاتف اختيارية ويمكنك إيقافها من إعدادات المتصفح في أي وقت.',
      'لحذف حسابك أو بياناتك تواصل معنا على واتساب.',
    ],
  },
];

export const SettingsPanel: React.FC<{ onLogout: () => void }> = ({ onLogout }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [pp, setPp] = useState(pushPermission());
  const [msg, setMsg] = useState('');
  return (
    <div className="velora-card rounded-3xl p-5 space-y-3" data-testid="settings-panel" dir="rtl">
      <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="w-full flex items-center justify-between gap-2 text-[#5B3278]">
        <span className="flex items-center gap-2"><Settings className="w-5 h-5" /><span className="font-display text-xl font-bold">الإعدادات</span></span>
        <ChevronDown className={'w-4 h-4 transition-transform ' + (all ? 'rotate-180' : '')} />
      </button>
      {all && (<>

      {pp !== 'unsupported' && (
        <div className="rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] p-3 flex items-center justify-between gap-3 text-xs">
          <span className="flex items-center gap-2 font-bold"><Bell className="w-4 h-4" /> إشعارات الهاتف {pp === 'granted' ? '(مفعّلة)' : ''}</span>
          {pp !== 'granted' && (
            <button type="button" className="px-3 py-1.5 rounded-lg bg-[#5B3278] text-white font-bold"
              onClick={async () => { const r = await enablePush(); setPp(pushPermission()); setMsg(r === 'ok' ? 'تم التفعيل' : r === 'denied' ? 'الإذن مرفوض من المتصفح' : 'تعذر التفعيل'); }}>
              تفعيل
            </button>
          )}
          {msg && <span>{msg}</span>}
        </div>
      )}

      {SECTIONS.map((s) => (
        <div key={s.id} className="rounded-xl border border-[#E8DCF3] bg-[#FAF7FD]">
          <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)} className="w-full flex items-center justify-between gap-2 p-3 text-sm font-bold">
            <span className="flex items-center gap-2"><s.icon className="w-4 h-4" /> {s.title}</span>
            <ChevronDown className={'w-4 h-4 transition-transform ' + (open === s.id ? 'rotate-180' : '')} />
          </button>
          {open === s.id && (
            <div className="px-3 pb-3 space-y-2 text-xs leading-relaxed text-[#5E4D6B]">
              {s.body.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          )}
        </div>
      ))}

      <a href={`https://wa.me/${VELORA_WHATSAPP}`} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-between gap-2 p-3 rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] text-sm font-bold">
        <span className="flex items-center gap-2"><MessageCircle className="w-4 h-4" /> تواصل معنا على واتساب</span>
      </a>

      <button type="button" onClick={onLogout} className="w-full flex items-center gap-2 p-3 rounded-xl border border-[#E8DCF3] text-sm font-bold text-[#B3122A]">
        <LogOut className="w-4 h-4" /> تسجيل الخروج
      </button>
      </>)}
    </div>
  );
};
