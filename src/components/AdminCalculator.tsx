import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Loader2, Plus, Search, Trash2, XCircle } from 'lucide-react';

/**
 * الحاسبة (admin only): split a money pool into real site costs first,
 * then ads/reserve/profit by editable percentages.
 * Cost lines are structured: pick the service and quantity only; the price is
 * computed from verified official unit prices (source + date on each line).
 * Everything is saved in this browser only (localStorage) — no database writes.
 * The domain line also checks availability for free over public RDAP (no API key).
 */

const PRICES_UPDATED = '2 ديسمبر 2026';
const LS_KEY = 'velora_admin_calc_v2';

// --- verified unit prices (2 ديسمبر 2026) ---
// Cloudflare Registrar at-cost, per TLDmon's daily tracking of cloudflare.com (updated 2 Dec 2026).
// Note: .com rose from $10.46 to $11.17 on 5 Nov 2026. Cloudflare shows exact prices in-account at checkout.
const DOMAIN_PRICES: Record<string, { reg: number; ren: number; rdap: string; src: string }> = {
  com: { reg: 11.17, ren: 11.17, rdap: 'https://rdap.verisign.com/com/v1/domain/', src: 'TLDmon ← cloudflare.com، 2 ديسمبر 2026' },
  net: { reg: 11.86, ren: 11.86, rdap: 'https://rdap.verisign.com/net/v1/domain/', src: 'TLDmon ← cloudflare.com، 2 ديسمبر 2026' },
  org: { reg: 8.5, ren: 11.2, rdap: 'https://rdap.publicinterestregistry.org/rdap/domain/', src: 'TLDmon ← cloudflare.com، 1 ديسمبر 2026' },
};
const R2_PER_GB = 0.015; // $/GB/month above the free 10GB — developers.cloudflare.com/r2/pricing (2 Dec 2026)
const R2_FREE_GB = 10;
const FSU = {
  readPer100k: 0.03, writePer100k: 0.09, gibMonth: 0.15,
  freeReadsDay: 50000, freeWritesDay: 20000, freeGiB: 1,
}; // firebase.google.com/docs/firestore/standard-edition (updated 18 Nov 2026)
const WORKERS_PAID = 5; // $/month — developers.cloudflare.com/workers/platform/pricing (2 Dec 2026)

type CustomLine = { id: string; name: string; amount: number };
type CalcState = {
  usdEgp: number;
  domainName: string;
  domainExt: string;
  r2GB: number;
  fsReadsDay: number;
  fsWritesDay: number;
  fsGiB: number;
  workersPaid: boolean;
  custom: CustomLine[];
  adsPct: number;
  reservePct: number;
};

const DEFAULTS: CalcState = {
  usdEgp: 54.1, // البنك المركزي المصري، بيع، 1 ديسمبر 2026 (53.96 شراء / 54.06 بيع)
  domainName: '',
  domainExt: 'com',
  r2GB: 10,
  fsReadsDay: 50000,
  fsWritesDay: 20000,
  fsGiB: 1,
  workersPaid: false,
  custom: [],
  // نسب مبدئية قابلة للتعديل — بانتظار نسب محمد النهائية
  adsPct: 40,
  reservePct: 20,
};

function load(): CalcState {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const x = JSON.parse(raw);
      if (x && typeof x === 'object') return { ...DEFAULTS, ...x };
    }
  } catch { /* ignore */ }
  return DEFAULTS;
}

const egp = (n: number) => `${Math.round(n).toLocaleString('en-US')} ج`;
const usd2 = (n: number) => `$${n.toFixed(2)}`;
const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9.]/g, '')) || 0);

type Avail = 'idle' | 'checking' | 'available' | 'taken' | 'unknown';

export const AdminCalculator: React.FC = () => {
  const [state, setState] = useState<CalcState>(load);
  const [total, setTotal] = useState<string>('');
  const [avail, setAvail] = useState<Avail>('idle');

  useEffect(() => {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }, [state]);

  const set = (patch: Partial<CalcState>) => setState((s) => ({ ...s, ...patch }));
  const rate = state.usdEgp || 54.1;

  const dp = DOMAIN_PRICES[state.domainExt] || DOMAIN_PRICES.com;
  const domainUSDyr = dp.reg;
  const r2USD = Math.max(0, state.r2GB - R2_FREE_GB) * R2_PER_GB;
  const fsUSD =
    (Math.max(0, state.fsReadsDay - FSU.freeReadsDay) * 30 * FSU.readPer100k) / 100000 +
    (Math.max(0, state.fsWritesDay - FSU.freeWritesDay) * 30 * FSU.writePer100k) / 100000 +
    Math.max(0, state.fsGiB - FSU.freeGiB) * FSU.gibMonth;
  const workersUSD = state.workersPaid ? WORKERS_PAID : 0;

  const serviceLines = useMemo(() => ([
    {
      id: 'domain',
      name: `الدومين .${state.domainExt}${state.domainName.trim() ? ` (${state.domainName.trim()}.${state.domainExt})` : ''}`,
      hint: `${usd2(domainUSDyr)}/سنة — ${dp.src}`,
      egpMonth: (domainUSDyr * rate) / 12,
    },
    {
      id: 'r2',
      name: 'تخزين R2',
      hint: `أول ${R2_FREE_GB} جيجا مجانًا، بعدها ${usd2(R2_PER_GB)}/جيجا/شهر — Cloudflare R2 pricing، 2 ديسمبر 2026`,
      egpMonth: r2USD * rate,
    },
    {
      id: 'firestore',
      name: 'قاعدة البيانات Firestore',
      hint: `مجانًا يوميًا: 50 ألف قراءة + 20 ألف كتابة + 1 جيجا. بعدها ${usd2(FSU.readPer100k)}/100 ألف قراءة، ${usd2(FSU.writePer100k)}/100 ألف كتابة، ${usd2(FSU.gibMonth)}/جيجا/شهر — Google Firestore pricing، 18 نوفمبر 2026`,
      egpMonth: fsUSD * rate,
    },
    {
      id: 'workers',
      name: 'Cloudflare Workers',
      hint: state.workersPaid
        ? `الخطة المدفوعة ${usd2(WORKERS_PAID)}/شهر — Cloudflare Workers pricing، 2 ديسمبر 2026`
        : 'الخطة المجانية (100 ألف طلب/يوم) — $0 — Cloudflare Workers pricing، 2 ديسمبر 2026',
      egpMonth: workersUSD * rate,
    },
  ]), [state.domainExt, state.domainName, domainUSDyr, dp.src, r2USD, fsUSD, workersUSD, rate]);

  const customSum = state.custom.reduce((a, c) => a + (c.amount || 0), 0);
  const costsSum = serviceLines.reduce((a, l) => a + l.egpMonth, 0) + customSum;

  const pool = Math.max(0, Number(total.replace(/[^0-9.]/g, '')) || 0);
  const remaining = Math.max(0, pool - costsSum);
  const ads = (remaining * state.adsPct) / 100;
  const reserve = (remaining * state.reservePct) / 100;
  const profit = remaining - ads - reserve;

  const checkDomain = async () => {
    const name = state.domainName.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '');
    if (!name) return;
    setAvail('checking');
    try {
      const r = await fetch(`${dp.rdap}${encodeURIComponent(name)}.${state.domainExt}`);
      if (r.status === 404) setAvail('available');
      else if (r.ok) setAvail('taken');
      else setAvail('unknown');
    } catch {
      setAvail('unknown');
    }
  };

  const inputCls = 'w-full px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm font-bold text-[#24172E] text-center focus:outline-none focus:border-[#5B3278]';
  const labelCls = 'text-[11px] font-bold text-[#5B3278] mb-1 block';
  const boxCls = 'rounded-2xl border border-[#E8DCF3] bg-white p-3 space-y-2';

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex items-center gap-2">
        <Calculator className="w-5 h-5 text-[#5B3278]" />
        <h2 className="text-base font-black text-[#24172E]">حاسبة توزيع المبلغ</h2>
      </div>

      <div>
        <label className={labelCls}>المبلغ الإجمالي (ج)</label>
        <input
          inputMode="numeric"
          value={total}
          onChange={(e) => setTotal(e.target.value)}
          placeholder="مثال: 50000"
          className="w-full px-4 py-3 rounded-2xl border-2 border-[#5B3278] bg-white text-xl font-black text-[#24172E] text-center focus:outline-none"
        />
      </div>

      {/* الدومين */}
      <div className={boxCls}>
        <label className={labelCls}>الدومين — اكتب الاسم واختار الامتداد</label>
        <div className="flex items-center gap-2">
          <input
            dir="ltr"
            value={state.domainName}
            onChange={(e) => { set({ domainName: e.target.value }); setAvail('idle'); }}
            placeholder="velora"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm font-bold text-[#24172E] focus:outline-none focus:border-[#5B3278]"
          />
          <select
            value={state.domainExt}
            onChange={(e) => { set({ domainExt: e.target.value }); setAvail('idle'); }}
            className="px-2 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm font-bold text-[#24172E] focus:outline-none"
          >
            <option value="com">.com</option>
            <option value="net">.net</option>
            <option value="org">.org</option>
          </select>
          <button
            type="button"
            onClick={checkDomain}
            disabled={!state.domainName.trim() || avail === 'checking'}
            className="p-2.5 rounded-xl bg-[#5B3278] text-white disabled:opacity-40"
            aria-label="تحقق من التوفر"
          >
            {avail === 'checking' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>
        </div>
        <p className="text-[11px] text-[#7A6A88]">
          {usd2(dp.reg)}/سنة{dp.ren !== dp.reg ? ` (التجديد ${usd2(dp.ren)}/سنة)` : ''} ≈ {egp(domainUSDyr * rate)}/سنة ≈ {egp((domainUSDyr * rate) / 12)}/شهر — Cloudflare Registrar بسعر التكلفة، {dp.src}
        </p>
        {avail === 'available' && (
          <p className="flex items-center gap-1 text-[12px] font-bold text-[#1F7A45]"><CheckCircle2 className="w-4 h-4" /> متاح — الاسم مش مسجل (RDAP الرسمي). ممكن يكون فيه رسوم إضافية للأسماء المميزة.</p>
        )}
        {avail === 'taken' && (
          <p className="flex items-center gap-1 text-[12px] font-bold text-[#9A2D3C]"><XCircle className="w-4 h-4" /> مش متاح — الاسم مسجل بالفعل.</p>
        )}
        {avail === 'unknown' && (
          <p className="text-[12px] font-bold text-[#8A6D1F]">مش متأكدين من التوفر — جرب تاني أو اتأكد من موقع Cloudflare نفسه.</p>
        )}
      </div>

      {/* R2 */}
      <div className={boxCls}>
        <label className={labelCls}>تخزين R2 — المساحة بالجيجا</label>
        <div className="flex items-center gap-2">
          <input inputMode="numeric" value={String(state.r2GB)} onChange={(e) => set({ r2GB: num(e.target.value) })} className={`${inputCls} w-28`} />
          <span className="text-[11px] text-[#7A6A88]">جيجا</span>
          <span className="mr-auto text-sm font-black text-[#24172E]">{egp(r2USD * rate)}<span className="text-[10px] font-normal text-[#7A6A88]">/شهر</span></span>
        </div>
        <p className="text-[11px] text-[#7A6A88]">أول {R2_FREE_GB} جيجا مجانًا، بعدها {usd2(R2_PER_GB)}/جيجا/شهر{state.r2GB > R2_FREE_GB ? ` → ${usd2(r2USD)}/شهر` : ''} — Cloudflare R2 pricing، 2 ديسمبر 2026</p>
      </div>

      {/* Firestore */}
      <div className={boxCls}>
        <label className={labelCls}>Firestore — الاستخدام اليومي المتوقع</label>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="text-[10px] text-[#7A6A88] block mb-0.5">قراءة/يوم</span>
            <input inputMode="numeric" value={String(state.fsReadsDay)} onChange={(e) => set({ fsReadsDay: num(e.target.value) })} className={inputCls} />
          </div>
          <div>
            <span className="text-[10px] text-[#7A6A88] block mb-0.5">كتابة/يوم</span>
            <input inputMode="numeric" value={String(state.fsWritesDay)} onChange={(e) => set({ fsWritesDay: num(e.target.value) })} className={inputCls} />
          </div>
          <div>
            <span className="text-[10px] text-[#7A6A88] block mb-0.5">تخزين (جيجا)</span>
            <input inputMode="numeric" value={String(state.fsGiB)} onChange={(e) => set({ fsGiB: num(e.target.value) })} className={inputCls} />
          </div>
        </div>
        <p className="text-[11px] text-[#7A6A88]">
          مجانًا يوميًا: 50 ألف قراءة + 20 ألف كتابة + 1 جيجا تخزين. بعدها {usd2(FSU.readPer100k)}/100 ألف قراءة و{usd2(FSU.writePer100k)}/100 ألف كتابة و{usd2(FSU.gibMonth)}/جيجا/شهر{fsUSD > 0 ? ` → ${usd2(fsUSD)}/شهر` : ''} — Google Firestore pricing، 18 نوفمبر 2026
        </p>
        <p className="text-left text-sm font-black text-[#24172E]">{egp(fsUSD * rate)}<span className="text-[10px] font-normal text-[#7A6A88]">/شهر</span></p>
      </div>

      {/* Workers */}
      <div className={boxCls}>
        <label className={labelCls}>Cloudflare Workers — الخطة</label>
        <div className="flex items-center gap-2">
          <select
            value={state.workersPaid ? 'paid' : 'free'}
            onChange={(e) => set({ workersPaid: e.target.value === 'paid' })}
            className="flex-1 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-sm font-bold text-[#24172E] focus:outline-none"
          >
            <option value="free">المجانية ($0 — 100 ألف طلب/يوم)</option>
            <option value="paid">المدفوعة ($5/شهر)</option>
          </select>
          <span className="text-sm font-black text-[#24172E]">{egp(workersUSD * rate)}<span className="text-[10px] font-normal text-[#7A6A88]">/شهر</span></span>
        </div>
        <p className="text-[11px] text-[#7A6A88]">Cloudflare Workers pricing، 2 ديسمبر 2026</p>
      </div>

      {/* بنود إضافية حرة */}
      <div className="space-y-2">
        {state.custom.map((c) => (
          <div key={c.id} className="flex items-center gap-2">
            <input
              value={c.name}
              onChange={(e) => set({ custom: state.custom.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)) })}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E8DCF3] bg-white text-xs text-[#24172E] focus:outline-none focus:border-[#5B3278]"
            />
            <div className="relative w-24 shrink-0">
              <input
                inputMode="numeric"
                value={String(c.amount)}
                onChange={(e) => set({ custom: state.custom.map((x) => (x.id === c.id ? { ...x, amount: num(e.target.value) } : x)) })}
                className="w-full px-3 py-2 pl-11 rounded-xl border border-[#E8DCF3] bg-white text-sm font-bold text-[#24172E] text-center focus:outline-none focus:border-[#5B3278]"
              />
              <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] text-[#7A6A88] pointer-events-none">ج/شهر</span>
            </div>
            <button
              type="button"
              aria-label="حذف البند"
              onClick={() => set({ custom: state.custom.filter((x) => x.id !== c.id) })}
              className="p-2 rounded-lg bg-white border border-[#E8DCF3] text-[#9A2D3C]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ custom: [...state.custom, { id: `c${Date.now()}`, name: 'بند جديد', amount: 0 }] })}
          className="flex items-center gap-1 text-[11px] font-bold text-[#5B3278]"
        >
          <Plus className="w-3.5 h-3.5" /> بند آخر
        </button>
      </div>

      {/* سعر الصرف */}
      <div className="flex items-center gap-2">
        <label className="text-[11px] font-bold text-[#5B3278]">سعر الدولار المستخدم في التحويل:</label>
        <div className="relative w-24">
          <input inputMode="decimal" value={String(state.usdEgp)} onChange={(e) => set({ usdEgp: num(e.target.value) })} className={inputCls} />
        </div>
        <span className="text-[11px] text-[#7A6A88]">ج/$</span>
      </div>

      <p className="text-[10px] text-[#7A6A88] leading-relaxed">
        آخر تحديث للأسعار: {PRICES_UPDATED} — المصادر: Cloudflare (R2 وWorkers)، TLDmon متابعة يومية لأسعار الدومينات على cloudflare.com، Google Cloud (Firestore)، البنك المركزي المصري (سعر الصرف). التخزين في متصفحك فقط.
      </p>

      {/* النتيجة */}
      <div className="rounded-2xl bg-[#24172E] text-white p-4 space-y-2">
        <div className="flex justify-between text-sm"><span className="font-bold">المبلغ الإجمالي</span><span className="font-black">{egp(pool)}</span></div>
        <div className="flex justify-between text-sm text-[#F3C6D0]"><span className="font-bold">تكاليف الموقع</span><span className="font-black">- {egp(costsSum)}</span></div>
        <div className="border-t border-white/15 pt-2 flex justify-between text-sm"><span className="font-bold">المتبقي للتوزيع</span><span className="font-black">{egp(remaining)}</span></div>
        <div className="flex items-center gap-3 pt-1">
          <label className="text-[11px] font-bold">إعلانات %</label>
          <input inputMode="numeric" value={String(state.adsPct)} onChange={(e) => set({ adsPct: Math.min(100, num(e.target.value)) })} className="w-16 px-2 py-1 rounded-lg bg-white/10 text-center text-sm font-bold focus:outline-none" />
          <label className="text-[11px] font-bold">احتياطي %</label>
          <input inputMode="numeric" value={String(state.reservePct)} onChange={(e) => set({ reservePct: Math.min(100, num(e.target.value)) })} className="w-16 px-2 py-1 rounded-lg bg-white/10 text-center text-sm font-bold focus:outline-none" />
        </div>
        <div className="flex justify-between text-sm"><span>إعلانات ({state.adsPct}%)</span><span className="font-black">{egp(ads)}</span></div>
        <div className="flex justify-between text-sm"><span>احتياطي ({state.reservePct}%)</span><span className="font-black">{egp(reserve)}</span></div>
        <div className="border-t border-white/15 pt-2 flex justify-between"><span className="font-black text-[#F3C6D0]">ربحك</span><span className="font-black text-lg text-[#F3C6D0]">{egp(profit)}</span></div>
        <p className="text-[10px] text-white/60">النسب الحالية مبدئية وقابلة للتعديل لحد ما تحدد نسبك النهائية.</p>
      </div>
    </div>
  );
};
