import React from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import type { VeloraRoute } from './VeloraHeader';
import { setOccasion, type Occasion } from '../utils/occasion';

interface Props {
  onNavigate: (route: VeloraRoute) => void;
  light?: boolean;
  mode?: Occasion;
}

// Row height and node positions (percent of width) drive both the SVG path and the cards.
const ROW = 160;
interface Step { n: string; title: string; hint: string; img: string; route: VeloraRoute; x: number; cat?: string }
const HALL: Omit<Step, 'n' | 'x'> = { title: 'اختر القاعة', hint: 'قاعات بصور وأسعار وسعة واضحة', img: '/demo/t/g-h1-1.jpg', route: 'venues' };
const PHOTOG: Omit<Step, 'n' | 'x'> = { title: 'اختر المصور', hint: 'استوديوهات وألبومات أعمال', img: '/demo/photo-08.jpg', route: 'photographers' };
const SESSION: Omit<Step, 'n' | 'x'> = { title: 'لوكيشنات التصوير', hint: 'احجز المكان المناسب لجلسة التصوير', img: '/demo/photo-09.jpg', route: 'services', cat: 'session_location' };
const CAR: Omit<Step, 'n' | 'x'> = { title: 'إيجار عربية', hint: 'سيارات مع سائق خاص للمناسبة', img: '/demo/serv-05.jpg', route: 'services', cat: 'cars' };
const MAKEUP: Omit<Step, 'n' | 'x'> = { title: 'ميك آب أرتيست', hint: 'خبيرات تجميل لإطلالة العروسة', img: '/demo/g-p2.jpg', route: 'services', cat: 'makeup' };
// DRESS/SUIT steps hidden by request
const DRESS: Omit<Step, 'n' | 'x'> = { title: 'حجز فستان العروسة', hint: 'فساتين زفاف وخطوبة من دور الأزياء', img: '/demo/g-p19.jpg', route: 'services', cat: 'dresses' };
const SUIT: Omit<Step, 'n' | 'x'> = { title: 'حجز البدلة', hint: 'بدلة العريس لليوم الكبير', img: '/demo/g-p10.jpg', route: 'services', cat: 'suits' };
const INVITE: Omit<Step, 'n' | 'x'> = { title: 'كرت الدعوة', hint: 'صمم دعوتك وابعتها لضيوفك', img: '/demo/g-p15.jpg', route: 'invitations' };
const KOSHA: Omit<Step, 'n' | 'x'> = { title: 'تجهيز كوشة', hint: 'كوشة وتنسيق للخطوبة', img: '/demo/t/serv-01.jpg', route: 'services', cat: 'kosha' };
const DJ: Omit<Step, 'n' | 'x'> = { title: 'DJ وموسيقى', hint: 'دي جي وفرق لحفلة الخطوبة', img: '/demo/serv-03.jpg', route: 'services', cat: 'music' };
const EXTRAS: Omit<Step, 'n' | 'x'> = { title: 'خدمات إضافية', hint: 'ريزن وهدايا وخدمات تكمّل فرحتك', img: '/demo/t/serv-02.jpg', route: 'services', cat: 'extras' };
const JOURNEY = [HALL, MAKEUP, PHOTOG, SESSION, CAR, INVITE, EXTRAS];
const JOURNEY_ENGAGEMENT = [KOSHA, MAKEUP, PHOTOG, CAR, SESSION, DJ, EXTRAS];
const AR_NUM = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠'];
const buildSteps = (list: Array<Omit<Step, 'n' | 'x'>>): Step[] =>
  list.map((st, i) => ({ ...st, n: AR_NUM[i], x: i % 2 === 0 ? 26 : 74 }));

function pathD(STEPS: Step[], k = 1): string {
  const pts = STEPS.map((s, i) => [s.x * k, ROW * i + ROW / 2] as const);
  let d = `M ${50 * k} 0 C ${50 * k} ${pts[0][1] / 2}, ${pts[0][0]} ${pts[0][1] / 2}, ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const m = (y1 + y2) / 2;
    d += ` C ${x1} ${m}, ${x2} ${m}, ${x2} ${y2}`;
  }
  const [lx, ly] = pts[pts.length - 1];
  d += ` C ${lx} ${ly + ROW / 3}, ${50 * k} ${ly + ROW / 3}, ${50 * k} ${ROW * STEPS.length}`;
  return d;
}

const RUN_SECONDS = 16;

/** Small groom and bride running down the path. Transform/offset only, runs only while on screen. */
const Runners: React.FC<{ stage: React.RefObject<HTMLDivElement | null>; steps: Step[] }> = ({ stage, steps }) => {
  const [w, setW] = React.useState(0);
  const [fr, setFr] = React.useState<number[]>([]);
  React.useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(([e]) => el.setAttribute('data-run', e.isIntersecting ? '1' : '0'), { threshold: 0.05 });
      io.observe(el);
    }
    return () => { ro.disconnect(); io?.disconnect(); };
  }, [stage]);
  const d = React.useMemo(() => (w ? pathD(steps, w / 100) : ''), [w, steps]);
  React.useEffect(() => {
    if (!d) return;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    const total = p.getTotalLength();
    setFr(steps.map((_, i) => {
      const y = ROW * i + ROW / 2;
      let lo = 0, hi = total;
      for (let n = 0; n < 18; n++) {
        const mid = (lo + hi) / 2;
        if (p.getPointAtLength(mid).y < y) lo = mid; else hi = mid;
      }
      return lo / total;
    }));
  }, [d, steps]);
  if (!d) return null;
  const st = { offsetPath: `path("${d}")`, ['--vj-dur' as string]: `${RUN_SECONDS}s` } as React.CSSProperties;
  return (
    <div className="vj-runners" aria-hidden="true">
      <div className="vj-runner vj-pair" style={st}>
        <svg viewBox="0 0 120 124" width="92" height="95" className="vj-bob">
          <defs>
            <linearGradient id="vjg-suit" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8A5CC0" /><stop offset=".55" stopColor="#4B2A78" /><stop offset="1" stopColor="#24103D" /></linearGradient>
            <linearGradient id="vjg-gown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset=".6" stopColor="#F6E9FA" /><stop offset="1" stopColor="#D9B8EE" /></linearGradient>
            <linearGradient id="vjg-veil" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" stopOpacity=".85" /><stop offset="1" stopColor="#F4B6DB" stopOpacity=".25" /></linearGradient>
          </defs>
          <ellipse cx="60" cy="120" rx="48" ry="3" fill="#000" opacity=".22" />
          {/* groom */}
          <g className="vj-sway-a">
            <g className="vj-limb vj-leg-a"><path d="M27 62 L34 62 L33 118 L26 118 Z" fill="#1B0B30" /><path d="M24 117 L35 117 L36 120 L23 120 Z" fill="#0C0518" /></g>
            <g className="vj-limb vj-leg-b"><path d="M35 62 L42 62 L43 118 L36 118 Z" fill="#2A1450" /><path d="M35 117 L46 117 L46 120 L34 120 Z" fill="#0C0518" /></g>
            <path d="M23 24 C27 21 41 21 45 24 L47 36 L44 66 L24 66 L21 36 Z" fill="url(#vjg-suit)" />
            <path d="M34 22 L29 38 L34 58 L39 38 Z" fill="#F4ECFA" opacity=".92" />
            <path d="M28 23 L34 42 L24 34 Z M40 23 L34 42 L44 34 Z" fill="#C9A7F5" opacity=".28" />
            <path d="M31.5 25 L34 27 L31.5 29 Z M36.5 25 L34 27 L36.5 29 Z" fill="#EC74BC" />
            <path d="M22 28 C19 40 19 52 22 64 L25 64 C24 52 24 40 26 30 Z" fill="#3B1F63" />
            <rect x="31" y="15" width="6" height="8" rx="2" fill="#E9C7B0" />
            <ellipse cx="34" cy="10" rx="5.6" ry="6.6" fill="#E9C7B0" />
            <path d="M28.2 9 C28 2 40 1.6 40 9 C38 6 32 6 30 8.5 Z" fill="#1D0F33" />
          </g>
          {/* bride */}
          <g className="vj-sway-b">
            <path className="vj-veil" d="M86 8 C112 14 118 62 112 118 C104 92 98 52 84 28 Z" fill="url(#vjg-veil)" />
            <path className="vj-skirt" d="M80 44 C70 66 56 96 50 119 L112 119 C106 96 92 66 82 44 Z" fill="url(#vjg-gown)" />
            <path d="M66 112 C72 80 76 62 80 46 M96 112 C92 82 88 62 82 46 M81 118 C80 90 80 66 81 48" stroke="#C9A7F5" strokeWidth=".9" opacity=".55" fill="none" />
            <path d="M75 28 C74 34 76 40 77 46 L87 46 C88 40 90 34 89 28 C86 26 78 26 75 28 Z" fill="url(#vjg-gown)" />
            <path d="M77 45 L87 45" stroke="#EC74BC" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="79" y="17" width="5" height="9" rx="2" fill="#F1D3BE" />
            <ellipse cx="81.5" cy="11" rx="5.4" ry="6.4" fill="#F1D3BE" />
            <path d="M75.4 10 C75 2 88 1 88 10 C86 6 80 5.6 77 9 Z" fill="#3A1F57" />
            <circle cx="83" cy="3.2" r="3.4" fill="#3A1F57" />
            <path d="M76 5 C80 1 86 1 89 5" stroke="#E8C36A" strokeWidth="1.1" fill="none" strokeLinecap="round" />
            <g className="vj-limb vj-arm-b"><path d="M76 28 C70 36 64 46 60 53" stroke="#F1D3BE" strokeWidth="3.4" strokeLinecap="round" fill="none" /></g>
            <path d="M91 30 C93 40 94 46 93 50" stroke="#F1D3BE" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <circle cx="93" cy="52" r="4" fill="#F4B6DB" /><circle cx="91.6" cy="50.4" r="2.4" fill="#EC74BC" /><circle cx="95" cy="50.6" r="2.2" fill="#C9A7F5" />
          </g>
          {/* hands joined */}
          <path d="M44 34 C50 42 56 48 60 53" stroke="#E9C7B0" strokeWidth="3.4" strokeLinecap="round" fill="none" />
          <circle cx="60.5" cy="53.5" r="2.6" fill="#E9C7B0" />
        </svg>
      </div>
      {fr.map((f, i) => (
        <span
          key={i}
          className="vj-heart"
          style={{ left: `${steps[i].x}%`, top: ROW * i + ROW / 2 - 26, animationDelay: `${(f * RUN_SECONDS).toFixed(2)}s`, ['--vj-dur' as string]: `${RUN_SECONDS}s` } as React.CSSProperties}
        >
          ♥
        </span>
      ))}
    </div>
  );
};

export const JourneyHero: React.FC<Props> = ({ onNavigate, light, mode }) => {
  const STEPS = buildSteps(mode === 'engagement' ? JOURNEY_ENGAGEMENT : JOURNEY);
  const H = ROW * STEPS.length;
  const d = pathD(STEPS);
  const stage = React.useRef<HTMLDivElement | null>(null);
  const go = (st: Step) => {
    if (mode) { setOccasion(mode); try { sessionStorage.setItem('velora_occ_hold', '1'); } catch { /* ignore */ } }
    if (st.cat) { try { sessionStorage.setItem('velora_services_cat', st.cat); } catch { /* ignore */ } }
    onNavigate(st.route);
  };
  return (
    <section className={'velora-journey relative overflow-hidden ' + (light ? 'velora-journey-light' : 'velora-journey-dark')} data-w="journey-hero">
      <div className="velora-journey-bg" aria-hidden="true" />
      <div className="relative max-w-6xl mx-auto px-5 sm:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        {(light || mode) && (
          <div className="lg:col-span-2 text-center space-y-2">
            <span className="velora-journey-pill">{mode === 'engagement' ? 'تجهيزات الخطوبة' : 'رحلتك لفرح مثالي'}</span>
            <h2 className="text-2xl sm:text-4xl font-extrabold velora-journey-title">{mode === 'engagement' ? 'دي رحلتك لخطوبة مميزة' : 'دي رحلتك الكاملة لفرح العمر'}</h2>
            <p className="text-sm velora-journey-text mx-auto max-w-md">{mode === 'engagement' ? 'من الكوشة لحد الدي جي، كل خطوة في مكان واحد.' : 'من القاعة لحد كرت الدعوة، كل خطوة في مكان واحد.'}</p>
          </div>
        )}
        {!light && !mode && (<div className="space-y-6 text-right">
          <span className="velora-journey-pill">رحلتك لفرح مثالي تبدأ من هنا</span>
          <h1 className="velora-journey-title">
            <span className="block text-[2.6rem] sm:text-6xl font-light tracking-wide velora-journey-brand">VÉLORA</span>
            <span className="block text-3xl sm:text-5xl font-extrabold mt-2">مش مجرد موقع</span>
            <span className="block text-xl sm:text-3xl font-light mt-2 velora-journey-sub">دي رحلتك الكاملة لفرح العمر</span>
          </h1>
          <p className="text-sm sm:text-base velora-journey-text max-w-md">
            قاعات ومصورين وخدمات تجهيز الفرح في مكان واحد. قارن الأسعار، اطلب عرض سعر، واحجز موعدك من الموبايل.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => onNavigate('venues')} className="velora-journey-cta">
              <span>ابدأ رحلتك الآن</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => onNavigate('packages')} className="velora-journey-ghost">
              شوف الباقات
            </button>
          </div>
        </div>)}

        <div className={'w-full max-w-md mx-auto' + (light || mode ? ' lg:col-span-2' : '')}>
        <div ref={stage} data-run="0" className="relative w-full vj-stage" dir="ltr" style={{ height: H }}>
          <svg className="absolute inset-0 w-full h-full" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="vj-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#F9A8D4" />
                <stop offset="0.5" stopColor="#E066B0" />
                <stop offset="1" stopColor="#9B6BE3" />
              </linearGradient>
            </defs>
            <path d={d} fill="none" stroke="url(#vj-grad)" strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity="0.22" className="velora-journey-glow" />
            <path d={d} fill="none" stroke="url(#vj-grad)" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeDasharray="2 7" className="velora-journey-flow" />
          </svg>
          {STEPS.map((s, i) => {
            const top = ROW * i + ROW / 2;
            const nodeLeft = s.x;
            const cardRight = s.x < 50;
            return (
              <React.Fragment key={s.n}>
                <span className="velora-journey-node" style={{ left: `${nodeLeft}%`, top }} aria-hidden="true">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => go(s)}
                  dir="rtl"
                  className="velora-journey-card"
                  style={cardRight ? { right: 0, width: '62%', top: top - 54 } : { left: 0, width: '62%', top: top - 54 }}
                >
                  <img src={s.img} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                  <span className="flex-1 text-right min-w-0">
                    <span className="block text-sm font-bold velora-journey-card-title">
                      <span className="velora-journey-num">{s.n}</span> {s.title}
                    </span>
                    <span className="block text-[11px] mt-0.5 velora-journey-card-hint">{s.hint}</span>
                  </span>
                </button>
              </React.Fragment>
            );
          })}
          {/* couple animation off: waiting for the user's own file (silhouette staged at tag couple-v3-staged) */}
        </div>
        </div>
      </div>
    </section>
  );
};

/** Home entry: two big cards that open the wedding and engagement tabs. */
export const OccasionChooser: React.FC<{ onNavigate: (route: VeloraRoute) => void; light?: boolean }> = ({ onNavigate, light }) => (
  <section className={'velora-journey relative overflow-hidden ' + (light ? 'velora-journey-light' : 'velora-journey-dark')} data-w="occasion-chooser">
    <div className="velora-journey-bg" aria-hidden="true" />
    <div className="relative max-w-3xl mx-auto px-5 py-10 space-y-5">
      <div className="text-center space-y-2">
        <span className="velora-journey-pill">ابدأ من هنا</span>
        <h2 className="text-2xl sm:text-4xl font-extrabold velora-journey-title">إنت بتجهز لإيه؟</h2>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {([
          { r: 'wedding' as VeloraRoute, t: 'تجهيزات الفرح', h: 'قاعة، مصور، ميك آب، عربية، سيشن وكرت دعوة', img: '/demo/t/g-h1-1.jpg' },
          { r: 'engagement' as VeloraRoute, t: 'تجهيزات الخطوبة', h: 'كوشة، مصور، عربية، سيشن وDJ', img: '/demo/t/serv-01.jpg' },
          { r: 'services' as VeloraRoute, t: 'خدمات إضافية لفرحك', h: 'ريزن، هدايا وتذكارات وخدمات تكمّل فرحتك', img: '/demo/t/serv-02.jpg', cat: 'extras' },
        ] as Array<{ r: VeloraRoute; t: string; h: string; img: string; cat?: string }>).map((c) => (
          <button key={c.t} type="button" onClick={() => { if (c.cat) { try { sessionStorage.setItem('velora_services_cat', c.cat); } catch { /* ignore */ } } onNavigate(c.r); }} dir="rtl" className="velora-journey-card" style={{ width: '100%', position: 'relative', padding: 10 }}>
            <img src={c.img} alt="" loading="lazy" className="w-20 h-20 rounded-xl object-cover shrink-0" />
            <span className="flex-1 text-right min-w-0">
              <span className="block text-base font-bold velora-journey-card-title">{c.t}</span>
              <span className="block text-[11px] mt-1 velora-journey-card-hint">{c.h}</span>
            </span>
            <ArrowLeft className="w-4 h-4 shrink-0" />
          </button>
        ))}
      </div>
    </div>
  </section>
);

/** Page body of the wedding and engagement tabs. */
export const OccasionHub: React.FC<{ mode: Occasion; onNavigate: (route: VeloraRoute) => void }> = ({ mode, onNavigate }) => {
  const night = () => document.documentElement.getAttribute('data-theme') === 'night';
  const [isNight, setIsNight] = React.useState(night);
  React.useEffect(() => {
    const mo = new MutationObserver(() => setIsNight(night()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return (
    <div className="pb-10">
      <JourneyHero mode={mode} light={!isNight} onNavigate={onNavigate} />
    </div>
  );
};
