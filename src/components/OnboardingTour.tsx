import { VELORA_WHATSAPP } from '../config/contact';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { UserProfile } from '../types/velora';
import type { VeloraRoute } from './VeloraHeader';

type Step = {
  route?: VeloraRoute;
  sel?: string; // real element to spotlight (data-tour attribute or test id)
  title: string;
  text: React.ReactNode;
  tap?: string; // what to tap on the highlighted element ("جرّب")
  mock?: 'listing';
  last?: boolean;
};

const T = (k: string) => `[data-tour="${k}"]`;
const END: Step = { title: 'خلصنا', text: 'كده عرفت الأساسيات. لو احتجت حاجة تواصل معانا من زرار «تواصل» في أي صفحة.', last: true };

function introSteps(first: string, role: string): Step[] {
  const provider = role !== 'client' && !!role;
  return [
    { title: 'أهلاً بيك في فلورا', text: <>اتفضل، الموقع ده بيتك. اتفرّج براحتك، جرّب كل حاجة، وشوف كل خدمات الفرح في مكان واحد.<br />أهم حاجه عندنا مش الفلوس، أهم حاجه راحتك. إنت في بيتك التاني. احتجت أي مساعده، كلمنا على <a href={`https://wa.me/${VELORA_WHATSAPP}`} target="_blank" rel="noopener noreferrer" data-testid="welcome-wa" className="font-bold text-[#5B3278] underline">واتساب فلورا</a> في أي وقت.<br />يلا نبدأ.</> },
    { title: 'نورتنا', text: provider ? 'شكرًا إنك سجّلت معانا ووثقت فينا. وجودك معانا إضافة حقيقية، وأي حاجة تحتاجها احنا موجودين.' : 'شكرًا إنك سجّلت معانا واخترت فيلورا لفرحك. نورتنا، وهنفضل جنبك لحد يوم الفرح.' },
    { title: 'هنمشي خطوة خطوة', text: 'دلوقتي هشرحلك الموقع بالتفصيل، واحدة واحدة وبالترتيب، وتجرّب كل حاجة بنفسك. تقدر تقفل الشرح في أي وقت من زرار «تخطي».' },
  ];
}

function clientSteps(): Step[] {
  return [
    { route: 'home', sel: T('nav-wedding'), title: 'تجهيزات الفرح', text: 'من هنا بتوصل للقاعات والمصورين وكل خدمات فرحك.', tap: 'اضغط على «تجهيزات الفرح» دلوقتي' },
    { route: 'venues', title: 'القاعات', text: 'هنا بتتصفح القاعات. فلتر بالمدينة والسعر، واضغط على أي قاعة تشوف صورها وتفاصيلها وأسعارها.' },
    { route: 'photographers', title: 'المصورين', text: 'وهنا المصورين. شوف أعمالهم وأسعارهم واختار اللي يعجبك. الصور بتتراجع من الإدارة قبل ما تظهر.' },
    { route: 'services', title: 'باقي الخدمات', text: 'ديكور وكوش وتجهيزات وغيرها، كل خدمات الفرح بتلاقيها في مكان واحد.' },
    { route: 'venues', sel: '[data-testid="contact-velora"]', title: 'إزاي تتواصل', text: 'أي قاعة تعجبك، اضغط «تواصل». هيفتحلك واتساب فيلورا ونرتب معاك الحجز. أرقام المزوّدين مش بتظهر، كل التواصل من خلالنا.' },
    { sel: T('nav-bookings'), title: 'حجوزاتي', text: 'كل طلباتك وردود المزوّدين بتلاقيها هنا.', tap: 'اضغط على «حجوزاتي»' },
    { sel: '[data-testid="header-workspace"]', title: 'مساحة فرحنا', text: 'ميزانية فرحك وقايمة مهامك في مكان واحد.', tap: 'اضغط على «مساحة فرحنا»' },
    { route: 'packages', title: 'الباقات', text: 'هنا باقات العرسان والمزوّدين والمميزات في كل باقة. الدفع بفودافون كاش أو إنستا باي، وبترفع إثبات التحويل والإدارة بتفعّل الباقة.' },
    { sel: T('nav-profile'), title: 'الإعدادات', text: 'بياناتك وحسابك والمفضلة.', tap: 'اضغط على «الإعدادات»' },
    END,
  ];
}
const WHAT: Record<string, string> = { venue_owner: 'قاعتك', photographer: 'ملفك كمصوّر', service_provider: 'خدمتك' };
function providerSteps(role: string): Step[] {
  const what = WHAT[role] || 'منشورك';
  return [
    { route: 'home', sel: T('nav-profile'), title: 'الإعدادات', text: 'من هنا بتدير منشوراتك وبياناتك.', tap: 'اضغط على «الإعدادات»' },
    { route: 'profile', sel: T('trial-card'), title: 'الشهر المجاني', text: 'أول خطوة: اكتب رقم الواتساب واضغط «ابدأ الشهر المجاني». الإدارة بتراجع الطلب وبتفعّله وهيوصلك إشعار. الشهر بكل مميزات الموقع وبدون أي تجديد تلقائي. تقدر تكمّل الاستمارة وتبعت منشورك للمراجعة من دلوقتي.', tap: 'اكتب رقمك واضغط «ابدأ الشهر المجاني»' },
    { route: 'profile', sel: T('add-form'), title: role === 'venue_owner' ? 'استمارة إضافة القاعة' : role === 'photographer' ? 'استمارة ملف المصور' : 'استمارة إضافة الخدمة', text: `دي الاستمارة اللي بتضيف بيها ${what}. هنمشي على كل خانة بسرعة.` },
    { sel: T('add-title'), title: 'الاسم', text: 'اكتب الاسم بوضوح. ممنوع أرقام تليفون أو روابط، التواصل كله بيتم من خلال فيلورا.', tap: 'اضغط واكتب الاسم' },
    { sel: T('add-city'), title: 'المدينة', text: 'اكتب المدينة اللي بتشتغل فيها.' },
    { sel: T('add-price'), title: 'السعر', text: 'السعر بالجنيه. ده اللي العميل هيشوفه، فاكتب سعر البداية.' },
    { sel: T('add-desc'), title: 'الوصف', text: 'اكتب 20 حرف على الأقل: بتقدم إيه وإيه اللي مميّزك. الوصف الكويس بيجيبلك طلبات أكتر.' },
    { sel: T('add-cover'), title: 'صورة الغلاف', text: 'أول صورة العميل هيشوفها. اختار صورة حقيقية وواضحة.', tap: 'اضغط وارفع صورة' },
    role === 'photographer'
      ? { sel: T('add-submit'), title: 'نشر الملف', text: 'ملفك بينشر فورًا أول ما تضغط هنا. صور معرضك بتتراجع من الإدارة قبل ما تظهر للعملاء.', tap: 'اضغط بعد ما تكمّل البيانات' }
      : { sel: T('add-submit'), title: 'إرسال للاعتماد', text: 'لما تضغط هنا الإدارة بتراجع المنشور. مفيش حاجة بتظهر للناس قبل الموافقة.', tap: 'اضغط بعد ما تكمّل البيانات' },
    { sel: T('my-listings'), title: 'منشوراتي', text: 'بعد الاعتماد منشوراتك بتظهر في قسم «منشوراتي» فوق الاستمارة. كل منشور عليه: حالته (منشور أو قيد المراجعة)، وزرار «تعديل» لتغيير بياناتك (التعديل بيتراجع برضو)، و«عرض صفحتي للعملاء» تشوفها زي ما العميل بيشوفها، ومعرض الصور.' },
    { title: 'شكلها عند العملاء', text: 'ده شكل منشورك عند العميل، وجنبه الطلبات اللي بتوصلك. العميل بيضغط «تواصل»، وطلبه بيوصلك.', mock: 'listing' },
    { sel: T('nav-bookings'), title: 'الطلبات', text: 'طلبات العملاء بتلاقيها في «حجوزاتي» وفي الإشعارات. من هناك توافق أو ترفض.', tap: 'اضغط على «حجوزاتي»' },
    END,
  ];
}
function guestSteps(): Step[] {
  return [
    { route: 'home', sel: T('nav-wedding'), title: 'تجهيزات الفرح', text: 'من هنا بتتصفح القاعات والمصورين وكل خدمات الفرح. التصفح مفتوح للجميع.', tap: 'اضغط على «تجهيزات الفرح»' },
    { route: 'venues', sel: '[data-testid="contact-velora"]', title: 'التواصل والحجز', text: 'زرار «تواصل» بيفتح واتساب فيلورا. التواصل والحجز وصور المعارض محتاجين حساب مجاني، وبياخد أقل من دقيقة.' },
    { title: 'جاهز؟', text: 'أنشئ حسابك المجاني وابدأ تجهّز فرحك.', last: true },
  ];
}

const key = (uid: string) => `velora_tour_${uid}`;
/** Only brand-new accounts (created in the last 3 days) get the guide, and only once per account on this device. */
export function shouldShowTour(u: UserProfile): boolean {
  if (u.role === 'admin' || u.role === 'guest') return false;
  try {
    if (localStorage.getItem(key(u.id))) return false;
    const t = Date.parse(u.createdAt || '');
    return Number.isFinite(t) && Date.now() - t < 3 * 24 * 3600 * 1000;
  } catch { return false; }
}

const findVisible = (sel: string): HTMLElement | null => {
  const all = Array.from(document.querySelectorAll<HTMLElement>(sel));
  return all.find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || null;
};

const ListingMock: React.FC = () => (
  <div className="grid grid-cols-2 gap-2 my-2" aria-hidden="true">
    <div className="rounded-xl border border-[#E8DCF3] overflow-hidden bg-white">
      <div className="h-14 bg-gradient-to-br from-[#C9A8E4] to-[#5B3278]" />
      <div className="p-2 space-y-1">
        <p className="text-[11px] font-bold text-[#24172E]">اسم منشورك</p>
        <p className="text-[10px] text-[#6B5A78]">يبدأ من 15,000 ج.م</p>
        <span className="block text-center text-[10px] font-bold rounded-lg bg-[#25A244] text-white py-1">تواصل</span>
      </div>
    </div>
    <div className="rounded-xl border border-[#E8DCF3] bg-[#FAF7FD] p-2 space-y-1">
      <p className="text-[10px] font-bold text-[#5B3278]">طلب جديد</p>
      <p className="text-[10px] text-[#5E4D6B]">عميل مهتم بتاريخ فرحه</p>
      <div className="flex gap-1">
        <span className="flex-1 text-center text-[10px] font-bold rounded-lg bg-[#5B3278] text-white py-1">موافقة</span>
        <span className="flex-1 text-center text-[10px] font-bold rounded-lg bg-white border border-[#E8DCF3] text-[#9A2D3C] py-1">رفض</span>
      </div>
    </div>
  </div>
);

/** Interactive guide: a centered card with Skip / Continue, spotlighting the real element and letting the user tap it. */
export const GuideTour: React.FC<{
  user: UserProfile | null; // null = guest
  onClose: () => void;
  onNavigate: (r: VeloraRoute) => void;
  onSignup?: () => void;
}> = ({ user, onClose, onNavigate, onSignup }) => {
  const first = ((user?.name || '').split(' ')[0]) || '';
  const steps = user ? [...introSteps(first, user.role === 'client' || !user.role ? 'client' : user.role), ...(user.role === 'client' || !user.role ? clientSteps() : providerSteps(user.role))] : guestSteps();
  const [i, setI] = useState(user ? 0 : -1); // members start at the ordered greeting; guests get the friendly question
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const s = i >= 0 ? steps[i] : null;

  const finish = () => {
    try { if (user) localStorage.setItem(key(user.id), '1'); else sessionStorage.setItem('velora_guest_card_closed', '1'); } catch { /* ignore */ }
    onClose();
  };
  const next = () => { if (i + 1 < steps.length) setI(i + 1); else finish(); };

  // Step change: go to its page, find the real element, keep the spotlight on it.
  useEffect(() => {
    if (!s) { setRect(null); return; }
    if (s.route) onNavigate(s.route);
    setRect(null);
    if (!s.sel) return;
    let stop = false; let tries = 0; let raf = 0; let el: HTMLElement | null = null;
    const follow = () => {
      if (stop) return;
      if (el) { setRect(el.getBoundingClientRect()); raf = requestAnimationFrame(follow); return; }
      el = findVisible(s.sel!);
      if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); raf = requestAnimationFrame(follow); }
      else if (++tries < 40) setTimeout(follow, 100);
    };
    const t = setTimeout(follow, s.route ? 450 : 50);
    return () => { stop = true; clearTimeout(t); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // "Try it": tapping the highlighted element moves on to the next step.
  useEffect(() => {
    if (!s?.tap || !s.sel) return;
    const h = (e: Event) => {
      const el = findVisible(s.sel!);
      if (el && e.target instanceof Node && el.contains(e.target)) setTimeout(next, 500);
    };
    document.addEventListener('click', h, true);
    return () => document.removeEventListener('click', h, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const [cardH, setCardH] = useState(200);
  useLayoutEffect(() => { if (cardRef.current) setCardH(cardRef.current.offsetHeight); });
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  let top = vh / 2 - cardH / 2; // centered by default
  if (rect) {
    const cy = rect.top + rect.height / 2;
    top = cy < vh / 2 ? Math.max(rect.bottom + 16, vh / 2 - cardH / 2 + 40) : Math.min(rect.top - 16 - cardH, vh / 2 - cardH / 2 - 40);
    top = Math.max(8, Math.min(top, vh - cardH - 8));
  }
  const pad = 6;
  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="false" data-testid="onboarding-tour" style={{ pointerEvents: 'none' }}>
      {rect ? (
        <>
          <div
            style={{ position: 'fixed', left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, borderRadius: 14, boxShadow: '0 0 0 9999px rgba(18,8,28,.66)', border: '2px solid #E87FC0', pointerEvents: 'none', animation: 'velora-tour-pulse 1.4s ease-in-out infinite' }}
          />

        </>
      ) : (
        <div className="absolute inset-0 bg-[#120818]/65" style={{ pointerEvents: 'auto' }} />
      )}
      <style>{'@keyframes velora-tour-pulse{50%{border-color:#fff}}@keyframes velora-tour-tap{50%{transform:translateY(8px)}}'}</style>
      <div
        ref={cardRef}
        dir="rtl"
        className="fixed left-1/2 -translate-x-1/2 w-[min(92vw,22rem)] bg-white rounded-3xl p-5 space-y-3 border border-[#E8DCF3] shadow-2xl"
        style={{ top, pointerEvents: 'auto' }}
      >
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center shrink-0"><Sparkles className="w-5 h-5" /></span>
          <div className="flex-1 min-w-0">
            {s ? (
              <>
                {!s.last && <p className="text-[11px] font-semibold text-[#7A6A88]">خطوة {i + 1} من {steps.length - 1}</p>}
                <h3 className="font-display text-lg font-bold text-[#24172E]">{s.title}</h3>
                <p className="text-sm text-[#5E4D6B] leading-relaxed mt-1">{s.text}</p>
                {s.mock === 'listing' && <ListingMock />}
                {s.tap && rect && <p className="text-xs font-bold text-[#5B3278] mt-2">{s.tap}</p>}
              </>
            ) : (
              <>
                <h3 className="font-display text-lg font-bold text-[#24172E]">{user ? 'أهلاً بيك في فيلورا 💜' : 'أهلًا بيك في VÉLORA'}</h3>
                <p className="text-sm text-[#5E4D6B] leading-relaxed mt-1">
                  {user ? <>اتفضل، الموقع ده بيتك. اتفرّج براحتك، جرّب كل حاجة، وشوف كل خدمات الفرح في مكان واحد.<br />أهم حاجه عندنا مش الفلوس، أهم حاجه راحتك. إنت في بيتك التاني. احتجت أي مساعده، كلمنا على <a href={`https://wa.me/${VELORA_WHATSAPP}`} target="_blank" rel="noopener noreferrer" data-testid="welcome-wa" className="font-bold text-[#5B3278] underline">واتساب فلورا</a> في أي وقت.<br />يلا نبدأ 👇</> : 'اتفرّج براحتك. تحب نعرّفك على الموقع في دقيقة؟ وسجّل حساب مجاني عشان تتواصل وتحجز وتشوف صور المعارض.'}
                </p>
              </>
            )}
          </div>
          <button type="button" onClick={finish} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-[#FAF7FD] text-[#5B3278] flex items-center justify-center shrink-0"><X className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-2">
          {s?.last ? (
            <button type="button" onClick={() => { finish(); if (!user && onSignup) onSignup(); }} className="flex-1 py-2.5 rounded-xl bg-[#5B3278] text-white text-sm font-bold">{user ? 'تمام' : 'إنشاء حساب مجاني'}</button>
          ) : (
            <button type="button" onClick={s ? next : () => setI(0)} className="flex-1 py-2.5 rounded-xl bg-[#5B3278] text-white text-sm font-bold">{s ? 'التالي' : (user ? 'يلا نبدأ' : 'كمّل وتعلّم')}</button>
          )}
          <button type="button" onClick={finish} className="px-4 py-2.5 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-sm font-bold">تخطي</button>
        </div>
      </div>
    </div>
  );
};

/** Guests: the same guide, offered on every visit after a short delay. Skipping hides it until their next visit. */
export const GuestWelcomeCard: React.FC<{ onSignup: () => void; onNavigate: (r: VeloraRoute) => void }> = ({ onSignup, onNavigate }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (sessionStorage.getItem('velora_guest_card_closed')) return; } catch { /* ignore */ }
    const t = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return <GuideTour user={null} onClose={() => setShow(false)} onNavigate={onNavigate} onSignup={onSignup} />;
};
