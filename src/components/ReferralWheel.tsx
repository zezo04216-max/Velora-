import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Gift, Loader2, Users } from 'lucide-react';
import { refSpin, refStatus, type ReferralState } from '../utils/referral';

/**
 * بطاقة الإحالة + عجلة الخصم (profile).
 * The server decides the spin result; the wheel just animates to it.
 * Odds are never shown anywhere.
 */

const SEGS = [5, 7, 10, 12, 15, 20, 25];
const COLORS = ['#7A4BA6', '#3B2455', '#9F6BC8', '#251740', '#7A4BA6', '#3B2455', '#C8559F'];

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}
function segPath(i: number, n: number, r: number) {
  const a0 = (360 / n) * i, a1 = (360 / n) * (i + 1);
  const [x0, y0] = polar(100, 100, r, a0);
  const [x1, y1] = polar(100, 100, r, a1);
  return `M100,100 L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z`;
}

export const ReferralWheel: React.FC = () => {
  const [st, setSt] = useState<ReferralState | null | undefined>(undefined);
  const [spinning, setSpinning] = useState(false);
  const [rot, setRot] = useState(0);
  const [result, setResult] = useState<{ pct: number; scope: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState('');
  const rotRef = useRef(0);

  const load = () => {
    refStatus().then((r) => setSt(r.state)).catch(() => setSt(null));
  };
  useEffect(load, []);

  const segOf = (pct: number) => Math.max(0, SEGS.indexOf(pct));

  const spin = async () => {
    if (spinning || !st?.canSpin) return;
    setSpinning(true);
    setErr('');
    setResult(null);
    try {
      const r = await refSpin();
      if (r.need != null) { setErr(`محتاج ${r.need} دعوة كمان قبل اللف`); setSpinning(false); return; }
      if (r.frozen) { setErr('اللف متوقف مؤقتًا طول ما باقتك الحالية شغالة'); setSpinning(false); return; }
      const target = 360 * 6 - (segOf(r.pct) + 0.5) * (360 / SEGS.length);
      const next = rotRef.current + (target - (rotRef.current % 360));
      rotRef.current = next;
      setRot(next);
      window.setTimeout(() => {
        setResult({ pct: r.pct, scope: r.scope, expiresAt: r.expiresAt });
        setSpinning(false);
        load();
      }, 4300);
    } catch (e) {
      setErr(String((e as Error).message) === 'spun' ? 'لفيت بالفعل الشهر ده' : 'حصل خطأ — جرب تاني');
      setSpinning(false);
    }
  };

  const copy = async () => {
    if (!st?.code) return;
    try { await navigator.clipboard.writeText(st.code); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const expiresAr = useMemo(() => {
    const d = result?.expiresAt || st?.discount?.expiresAt;
    if (!d) return '';
    try { return new Date(d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }); } catch { return ''; }
  }, [result, st]);

  if (st === undefined) return null;
  if (st === null) return null;

  const progress = Math.min(1, st.invites / st.invitesPerSpin);
  const activeDiscount = result || st.discount;

  return (
    <div dir="rtl" className="velora-card rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Gift className="w-5 h-5 text-[#5B3278]" />
        <h3 className="text-base font-black text-[#24172E]">ادعُ صحابك واكسب خصم</h3>
      </div>

      <p className="text-xs text-[#7A6A88] leading-relaxed">
        شارك كودك الشخصي — أول ما توصل {st.invitesPerSpin} دعوات حقيقية في الشهر، بتفتح لك لفة على عجلة الخصم: خصم من 5% لحد 25% على باقات معينة.
      </p>

      <div className="flex items-center gap-2">
        <div dir="ltr" className="flex-1 px-4 py-2.5 rounded-xl bg-[#F3ECF9] border border-[#E8DCF3] text-center font-black text-[#5B3278] tracking-wider">
          {st.code}
        </div>
        <button type="button" onClick={copy} className="flex items-center gap-1 px-3 py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold">
          <Copy className="w-3.5 h-3.5" /> {copied ? 'اتنسخ!' : 'نسخ'}
        </button>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-bold text-[#7A6A88]">
          <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> دعواتك الشهر ده</span>
          <span dir="ltr">{st.invites} / {st.invitesPerSpin}</span>
        </div>
        <div className="h-2 rounded-full bg-[#F3ECF9] overflow-hidden">
          <div className="h-full rounded-full bg-[#5B3278] transition-all" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      {st.frozenUntil && (
        <p className="text-[11px] font-bold text-[#8A6D1F]">الدعوات واللف متوقفين مؤقتًا طول ما باقتك الحالية شغالة، وبيرجعوا يتجددوا بعدها.</p>
      )}

      <div className="relative mx-auto w-52 h-52">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-10 w-0 h-0 border-x-[10px] border-x-transparent border-t-[16px] border-t-[#C5A25D]" />
        <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-lg" style={{ transform: `rotate(${rot}deg)`, transition: spinning ? 'transform 4.2s cubic-bezier(0.12,0.8,0.08,1)' : 'none' }}>
          {SEGS.map((pct, i) => (
            <g key={pct}>
              <path d={segPath(i, SEGS.length, 98)} fill={COLORS[i]} stroke="#F6EFFB" strokeWidth="1" />
              <text
                x={polar(100, 100, 68, (360 / SEGS.length) * (i + 0.5))[0]}
                y={polar(100, 100, 68, (360 / SEGS.length) * (i + 0.5))[1]}
                fill="#fff" fontSize="13" fontWeight="900" textAnchor="middle" dominantBaseline="middle"
              >
                {pct}%
              </text>
            </g>
          ))}
          <circle cx="100" cy="100" r="18" fill="#C5A25D" />
        </svg>
      </div>

      {spinning && <p className="flex items-center justify-center gap-1 text-xs font-bold text-[#5B3278]"><Loader2 className="w-4 h-4 animate-spin" /> بتلعب...</p>}

      {activeDiscount && (
        <div className="rounded-xl bg-[#F3ECF9] border border-[#E8DCF3] p-3 text-center">
          <p className="text-sm font-black text-[#5B3278]">مبروك! خصم {activeDiscount.pct}% على {activeDiscount.scope}</p>
          {expiresAr && <p className="text-[11px] text-[#7A6A88] mt-0.5">صالح لحد {expiresAr} — هيتطبق على اشتراكك بعد ما الإدارة تفعّله.</p>}
        </div>
      )}

      {err && <p className="text-[11px] font-bold text-center text-[#9A2D3C]">{err}</p>}

      {!result && (
        <button
          type="button"
          onClick={spin}
          disabled={!st.canSpin || spinning}
          className="w-full py-3 rounded-xl bg-[#5B3278] text-white text-sm font-black disabled:opacity-40"
        >
          {st.spunThisCycle ? 'لفيت الشهر ده — الشهر الجاي إن شاء الله' : st.canSpin ? 'يلف العجلة' : `متبقي ${st.invitesPerSpin - st.invites} دعوات`}
        </button>
      )}
    </div>
  );
};
