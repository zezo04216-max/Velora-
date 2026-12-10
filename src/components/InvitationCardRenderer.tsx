import { safeHttpUrl } from '../utils/safeUrl';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { ElectronicInvitationRecord, InvitationDesignId } from '../types/velora';
import { resolveMediaUrl } from '../utils/veloraAssets';
import { INVITATION_DESIGNS, computeCountdown } from '../utils/veloraLogic';
import { VeloraBrandMark } from './VeloraBrandMark';

type InvitationData = Pick<
  ElectronicInvitationRecord,
  | 'designId'
  | 'designPriceEgp'
  | 'groomName'
  | 'brideName'
  | 'weddingDate'
  | 'weddingTime'
  | 'venueName'
  | 'mapUrl'
  | 'invitationText'
  | 'couplePhoto'
>;

interface InvitationCardRendererProps {
  invitation: InvitationData;
  /** freeze the countdown (used for miniatures) */
  frozen?: boolean;
  /** play the cinematic open + word-by-word reveal */
  animate?: boolean;
}

/* floating particles per design (sparkles, petals, lines) - CSS only */
const PARTICLES: Record<string, { color: string; kind: 'spark' | 'petal' | 'line' | 'none' | 'rose' }> = {
  royal: { color: '#E6C77F', kind: 'spark' },
  romantic: { color: '#F2A9BA', kind: 'petal' },
  classic: { color: '#D8B46A', kind: 'spark' },
  floral: { color: '#8FB2DB', kind: 'petal' },
  luxury: { color: '#B8913F', kind: 'spark' },
  modern: { color: '#7B3FA8', kind: 'line' },
  minimal: { color: '#5B3278', kind: 'none' },
  lavender: { color: '#9B7CC4', kind: 'petal' },
  roses: { color: '#B9B2A0', kind: 'petal' },
  arches: { color: '#A3AE8C', kind: 'none' },
  sage: { color: '#A3AE8C', kind: 'petal' },
  noirgold: { color: '#D4AF5F', kind: 'rose' },
  sagewreath: { color: '#A3AE8C', kind: 'rose' },
  redroses: { color: '#8E1B33', kind: 'rose' },
  bluegold: { color: '#C9A961', kind: 'rose' },
  lilacbloom: { color: '#B79BDB', kind: 'rose' },
  blushpeony: { color: '#E3B7BC', kind: 'rose' },
};

const ROSE_PETALS: Record<string, { n: number; tones: string[]; edge: string }> = {
  redroses: { n: 28, tones: ['#7A1128', '#8E1B33', '#A32040', '#6B0F22'], edge: '#4A0A18' },
  blushpeony: { n: 22, tones: ['#E8B4BC', '#D98FA0', '#F2CDD3', '#B5546B'], edge: '#A8586B' },
  sagewreath: { n: 20, tones: ['#A9B79A', '#8FA382', '#E9E6D8', '#F1D3D8'], edge: '#6F8266' },
  bluegold: { n: 20, tones: ['#3F6FB5', '#2F5E9E', '#8FB0DD', '#C9A961'], edge: '#1F3A66' },
  lilacbloom: { n: 22, tones: ['#B79BDB', '#9B7CC4', '#D7C6EE', '#8466B0'], edge: '#6A4F94' },
  noirgold: { n: 20, tones: ['#E6C77F', '#D4AF5F', '#B8913F', '#F3DCA0'], edge: '#7A5A1A' },
};

const Scene: React.FC<{ id: string }> = ({ id }) => {
  const cfg = PARTICLES[id];
  if (!cfg || cfg.kind === 'none') return null;
  if (cfg.kind === 'rose') {
    const pc = ROSE_PETALS[id] || ROSE_PETALS.redroses;
    return (
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
        {Array.from({ length: pc.n }).map((_, i) => {
          const size = 10 + ((i * 5) % 9);
          return (
            <span
              key={i}
              className="vp-rose"
              style={{
                left: `${(i * 37 + 8) % 94}%`,
                width: size,
                height: size * 1.25,
                background: `radial-gradient(ellipse at 30% 25%, ${pc.tones[(i + 1) % pc.tones.length]} 0%, ${pc.tones[i % pc.tones.length]} 70%, ${pc.edge} 100%)`,
                animationDelay: `${(i % 9) * 0.7}s`,
                animationDuration: `${8 + (i % 5) * 1.2}s`,
                ['--sway' as any]: `${(i % 2 ? 1 : -1) * (16 + (i % 4) * 8)}px`,
              }}
            />
          );
        })}
      </div>
    );
  }
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
      {Array.from({ length: 14 }).map((_, i) => {
        const left = (i * 53 + 11) % 100;
        const size = cfg.kind === 'line' ? 2 : 4 + ((i * 7) % 6);
        return (
          <span
            key={i}
            className={`vp vp-${cfg.kind}`}
            style={{
              left: `${left}%`,
              width: cfg.kind === 'line' ? 2 : size,
              height: cfg.kind === 'line' ? 40 + ((i * 13) % 50) : cfg.kind === 'petal' ? size * 1.6 : size,
              background: cfg.color,
              animationDelay: `${0.6 + (i % 7) * 0.45}s`,
              animationDuration: `${6 + (i % 5)}s`,
            }}
          />
        );
      })}
    </div>
  );
};

const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ARABIC_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

function formatArabicDateParts(weddingDate: string, weddingTime: string) {
  const parsed = Date.parse(`${(weddingDate || '').trim()}T12:00:00`);
  let dayName = 'يوم الفرح';
  let dayNum = '—';
  let month = '';
  let year = '';
  let monthYear = weddingDate || 'يُحدد لاحقًا';
  if (Number.isFinite(parsed)) {
    const d = new Date(parsed);
    dayName = ARABIC_DAYS[d.getDay()] || dayName;
    dayNum = String(d.getDate());
    month = ARABIC_MONTHS[d.getMonth()];
    year = String(d.getFullYear());
    monthYear = `${month} ${year}`;
  }
  let formattedTime = weddingTime || '20:00';
  const m = /^(\d{1,2}):(\d{2})/.exec(formattedTime.trim());
  if (m) {
    let hour = Number(m[1]);
    const suffix = hour >= 12 ? 'م' : 'ص';
    if (hour > 12) hour -= 12;
    if (hour === 0) hour = 12;
    formattedTime = `${hour}:${m[2]} ${suffix}`;
  }
  return { dayName, dayNum, month, year, monthYear, formattedTime };
}

/* ───────────── ornaments (pure SVG, no external images) ───────────── */

const Leaf: React.FC<{ fill: string; r?: number; x?: number; y?: number; s?: number }> = ({ fill, r = 0, x = 0, y = 0, s = 1 }) => (
  <path
    d="M0 0 C 9 -10 9 -28 0 -42 C -9 -28 -9 -10 0 0Z"
    fill={fill}
    transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}
  />
);

const Bloom: React.FC<{ x: number; y: number; s?: number; c1: string; c2: string; c3: string; petals?: number }> = ({ x, y, s = 1, c1, c2, c3, petals = 6 }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {Array.from({ length: petals }).map((_, i) => (
      <ellipse key={`a${i}`} cx="0" cy="-20" rx="12" ry="22" fill={c1} stroke={c3} strokeOpacity=".25" strokeWidth=".8" transform={`rotate(${(i * 360) / petals})`} />
    ))}
    {Array.from({ length: petals }).map((_, i) => (
      <ellipse key={`b${i}`} cx="0" cy="-12" rx="8.5" ry="14" fill={c2} stroke={c3} strokeOpacity=".3" strokeWidth=".7" transform={`rotate(${(i * 360) / petals + 180 / petals})`} />
    ))}
    <circle r="6.5" fill={c3} />
    <circle r="2.6" fill={c1} fillOpacity=".8" />
  </g>
);

/** a floral cluster for the top-right corner; mirror with CSS for other corners */
const FloralCorner: React.FC<{ leaf: string; leaf2: string; c1: string; c2: string; c3: string; size?: number; petals?: number }> = ({ leaf, leaf2, c1, c2, c3, size = 190, petals = 6 }) => (
  <svg viewBox="0 0 200 200" width={size} height={size} aria-hidden="true">
    <path d="M200 20 C 150 30 100 70 70 150" stroke={leaf} strokeWidth="2" fill="none" />
    <path d="M180 0 C 160 50 120 90 40 120" stroke={leaf2} strokeWidth="1.6" fill="none" />
    <Leaf fill={leaf} x={150} y={36} r={-70} s={0.9} />
    <Leaf fill={leaf2} x={120} y={58} r={20} s={0.9} />
    <Leaf fill={leaf} x={96} y={92} r={-60} s={0.8} />
    <Leaf fill={leaf2} x={80} y={124} r={25} s={0.8} />
    <Leaf fill={leaf} x={140} y={92} r={110} s={0.9} />
    <Leaf fill={leaf2} x={170} y={70} r={140} s={0.8} />
    <Leaf fill={leaf2} x={62} y={146} r={-20} s={0.7} />
    <Bloom x={160} y={40} s={1.15} c1={c1} c2={c2} c3={c3} petals={petals} />
    <Bloom x={102} y={86} s={0.8} c1={c1} c2={c2} c3={c3} petals={petals} />
    <Bloom x={176} y={112} s={0.55} c1={c1} c2={c2} c3={c3} petals={petals} />
    <Bloom x={52} y={132} s={0.45} c1={c1} c2={c2} c3={c3} petals={petals} />
  </svg>
);

const CornerFlourish: React.FC<{ color: string; size?: number; bare?: boolean }> = ({ color, size = 64, bare }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} fill="none" stroke={color} aria-hidden="true">
    {!bare && <path d="M2 62 V14 C2 7 7 2 14 2 H62" strokeWidth="1.6" />}
    {!bare && <path d="M10 62 V18 C10 13 13 10 18 10 H62" strokeWidth=".8" />}
    <circle cx="14" cy="14" r="3" fill={color} stroke="none" />
    <path d="M20 20 C 28 20 28 28 36 28 M20 20 C 20 28 28 28 28 36" strokeWidth="1" />
  </svg>
);

const Diamond: React.FC<{ color: string; size?: number }> = ({ color, size = 8 }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true">
    <path d="M5 0 L10 5 L5 10 L0 5Z" fill={color} />
  </svg>
);

const OrnamentDivider: React.FC<{ color: string; width?: string }> = ({ color, width = '70%' }) => (
  <div className="flex items-center justify-center gap-2 mx-auto" style={{ width }} aria-hidden="true">
    <span className="h-px flex-1" style={{ background: `linear-gradient(to left, ${color}, transparent)` }} />
    <Diamond color={color} />
    <Diamond color={color} size={5} />
    <Diamond color={color} />
    <span className="h-px flex-1" style={{ background: `linear-gradient(to right, ${color}, transparent)` }} />
  </div>
);

const Crown: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 60 36" width="44" height="26" fill="none" stroke={color} strokeWidth="1.5" aria-hidden="true">
    <path d="M6 30 L4 10 L18 20 L30 4 L42 20 L56 10 L54 30Z" fill={color} fillOpacity=".15" />
    <path d="M6 34 H54" />
    <circle cx="30" cy="4" r="2" fill={color} />
    <circle cx="4" cy="10" r="2" fill={color} />
    <circle cx="56" cy="10" r="2" fill={color} />
  </svg>
);

const DecoFan: React.FC<{ color: string }> = ({ color }) => (
  <svg viewBox="0 0 120 50" width="120" height="50" fill="none" stroke={color} strokeWidth="1" aria-hidden="true">
    {[0, 1, 2, 3, 4].map((i) => (
      <path key={i} d={`M60 50 m-${12 + i * 10} 0 a${12 + i * 10} ${12 + i * 10} 0 0 1 ${24 + i * 20} 0`} />
    ))}
    {[-60, -40, -20, 0, 20, 40, 60].map((a) => (
      <line key={a} x1="60" y1="50" x2={60 + Math.sin((a * Math.PI) / 180) * 50} y2={50 - Math.cos((a * Math.PI) / 180) * 50} />
    ))}
  </svg>
);


const DAMASK = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60"><g fill="none" stroke="#E8C877" stroke-opacity=".16" stroke-width="1"><path d="M30 5C39 16 39 24 30 30 21 24 21 16 30 5Z"/><path d="M30 55C39 44 39 36 30 30 21 36 21 44 30 55Z"/><path d="M5 30C16 21 24 21 30 30 24 39 16 39 5 30Z"/><path d="M55 30C44 21 36 21 30 30 36 39 44 39 55 30Z"/><circle cx="30" cy="30" r="3"/><circle cx="0" cy="0" r="4"/><circle cx="60" cy="0" r="4"/><circle cx="0" cy="60" r="4"/><circle cx="60" cy="60" r="4"/></g></svg>'
)}")`;

const PAPER = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .48  0 0 0 0 .4  0 0 0 .22 0"/></filter><rect width="200" height="200" filter="url(#n)"/></svg>'
)}")`;

const LineSprig: React.FC<{ color: string; small?: boolean }> = ({ color, small }) => (
  <svg viewBox="0 0 160 60" width={small ? 110 : 150} height={small ? 41 : 56} fill="none" stroke={color} strokeWidth="1" strokeLinecap="round" aria-hidden="true">
    <path d="M10 30 H64 M96 30 H150" strokeOpacity=".5" />
    <path d="M80 54 C80 40 80 30 80 12" />
    {[[80,44,-1],[80,36,1],[80,28,-1],[80,20,1]].map(([x,y,d],i)=>(
      <path key={i} d={`M${x} ${y} C ${x+d*14} ${y-2} ${x+d*18} ${y-12} ${x+d*16} ${y-16} C ${x+d*6} ${y-14} ${x+d*2} ${y-8} ${x} ${y}`} />
    ))}
    <circle cx="80" cy="8" r="3" />
  </svg>
);

/* ───────────── theme table ───────────── */

interface Theme {
  bg: string;
  head: string;
  body: string;
  accent: string;
  line: string;
  panel: string;
  panelBorder: string;
  nameFont: string;
  nameWeight: number;
  nameSize: string;
  nameGradient?: string;
  radius: string;
  photo: 'circle' | 'arch';
  date: 'strip' | 'stack' | 'big' | 'plain';
  cd: 'boxes' | 'inline' | 'rings';
  eyebrow: string;
  intro: string;
  dark: boolean;
  watermarkBg: string;
  watermarkText: string;
  env?: { bg: string; head: string; accent: string; dark: boolean };
}

const AMIRI = '"Amiri", "Cormorant Garamond", serif';
const THEMES: Record<InvitationDesignId, Theme> = {
  royal: {
    bg: '#3d1549',
    head: '#FFFFFF', body: '#EDE3F6', accent: '#E6C77F', line: 'rgba(230,199,127,.55)',
    panel: 'rgba(255,255,255,.07)', panelBorder: 'rgba(230,199,127,.4)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.7rem',
    nameGradient: 'linear-gradient(180deg,#FFF3CF 0%,#E6C77F 55%,#B98F3E 100%)',
    radius: '30px', photo: 'arch', date: 'strip', cd: 'boxes',
    eyebrow: 'THE ROYAL WEDDING', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: true,
    watermarkBg: 'rgba(255,255,255,.95)', watermarkText: '#5B3278',
  },
  romantic: {
    bg: '#fdefe8',
    head: '#6B2D45', body: '#8A5368', accent: '#C0566E', line: 'rgba(192,86,110,.4)',
    panel: 'rgba(255,255,255,.65)', panelBorder: 'rgba(192,86,110,.28)',
    nameFont: '"Aref Ruqaa", "Amiri", serif', nameWeight: 700, nameSize: '2.6rem',
    radius: '30px', photo: 'arch', date: 'stack', cd: 'rings',
    eyebrow: 'WITH LOVE', intro: 'بقلوب ملؤها الحب ندعوكم لمشاركتنا فرحتنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#6B2D45',
  },
  classic: {
    bg: '#11213e',
    head: '#FFFFFF', body: '#D7DFEF', accent: '#D8B46A', line: 'rgba(216,180,106,.6)',
    panel: 'rgba(255,255,255,.05)', panelBorder: 'rgba(216,180,106,.35)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '6px', photo: 'circle', date: 'stack', cd: 'inline',
    eyebrow: 'WEDDING INVITATION', intro: 'يسعدنا دعوتكم لحضور حفل زفافنا', dark: true,
    watermarkBg: '#FFFFFF', watermarkText: '#1B2A4A',
  },
  floral: {
    bg: '#f3f7fb',
    head: '#1E3A66', body: '#46618A', accent: '#2F5E9E', line: 'rgba(47,94,158,.35)',
    panel: 'rgba(255,255,255,.75)', panelBorder: 'rgba(47,94,158,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '28px', photo: 'circle', date: 'strip', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#1E3A66',
  },
  luxury: {
    bg: '#034032',
    head: '#FFFFFF', body: '#D3E8DF', accent: '#E8C877', line: 'rgba(232,200,119,.6)',
    panel: 'rgba(255,255,255,.06)', panelBorder: 'rgba(232,200,119,.45)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.7rem',
    nameGradient: 'linear-gradient(180deg,#FFF5D2 0%,#E8C877 55%,#B8913F 100%)',
    radius: '22px', photo: 'arch', date: 'strip', cd: 'boxes',
    eyebrow: 'A LUXURY CELEBRATION', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: true,
    watermarkBg: '#FFFFFF', watermarkText: '#0B4235',
  },
  modern: {
    bg: '#e7e9e8',
    head: '#2E1A47', body: '#5A4A6E', accent: '#6B3A8C', line: 'rgba(107,58,140,.35)',
    panel: 'rgba(107,58,140,.06)', panelBorder: 'rgba(107,58,140,.28)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.5rem',
    radius: '14px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'WE ARE GETTING MARRIED', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#4B2A78',
    env: { bg: '#4b3a72', head: '#FFFFFF', accent: '#E9D5FF', dark: true },
  },
  minimal: {
    bg: '#fbf7ed',
    head: '#2B1B36', body: '#7A6A82', accent: '#6B3A8C', line: 'rgba(107,58,140,.35)',
    panel: 'transparent', panelBorder: 'rgba(107,58,140,.25)',
    nameFont: AMIRI, nameWeight: 400, nameSize: '2.7rem',
    radius: '2px', photo: 'circle', date: 'plain', cd: 'inline',
    eyebrow: 'WEDDING', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#6B3A8C',
  },
  lavender: {
    bg: '#f1f1f1',
    head: '#43286B', body: '#5E4D7A', accent: '#7A5CA0', line: 'rgba(120,110,130,.35)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,110,130,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#43286B',
  },
  roses: {
    bg: '#e5e5e5',
    head: '#3F3D38', body: '#5F5C54', accent: '#8A7F63', line: 'rgba(120,110,130,.35)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,110,130,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'WEDDING INVITATION', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#3F3D38',
  },
  arches: {
    bg: '#f3f3f0',
    head: '#3E4A3A', body: '#5B6656', accent: '#8A8A5A', line: 'rgba(120,110,130,.35)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,110,130,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'WE ARE GETTING MARRIED', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#3E4A3A',
  },
  sage: {
    bg: '#ffffff',
    head: '#3E4A3A', body: '#5B6656', accent: '#7D8F78', line: 'rgba(120,110,130,.35)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,110,130,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#3E4A3A',
  },
  noirgold: {
    bg: '#000000',
    head: '#E6C77F', body: '#D9C79A', accent: '#D4AF5F', line: 'rgba(212,175,95,.5)',
    panel: 'rgba(212,175,95,.06)', panelBorder: 'rgba(212,175,95,.4)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'THE WEDDING', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: true,
    watermarkBg: 'rgba(255,255,255,.95)', watermarkText: '#3a2a08',
  },
  sagewreath: {
    bg: '#ffffff',
    head: '#3E4A3A', body: '#5B6656', accent: '#7D8F78', line: 'rgba(120,140,110,.4)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,140,110,.28)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'يتشرفان بدعوتكم لحضور حفل زفافهما', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#3E4A3A',
  },
  redroses: {
    bg: '#eae2d7',
    head: '#4A1420', body: '#6B4A4F', accent: '#8E1B33', line: 'rgba(142,27,51,.35)',
    panel: 'rgba(255,255,255,.4)', panelBorder: 'rgba(142,27,51,.25)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'WEDDING INVITATION', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#4A1420',
  },
  bluegold: {
    bg: '#eeeeee',
    head: '#1F3A66', body: '#4A5A74', accent: '#2F5E9E', line: 'rgba(184,150,80,.5)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(184,150,80,.35)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#1F3A66',
  },
  lilacbloom: {
    bg: '#ffffff',
    head: '#43286B', body: '#5E4D7A', accent: '#7A5CA0', line: 'rgba(120,110,130,.35)',
    panel: 'rgba(255,255,255,.55)', panelBorder: 'rgba(120,110,130,.22)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'WE ARE GETTING MARRIED', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#43286B',
  },
  blushpeony: {
    bg: '#fbf6f0',
    head: '#5A2A3A', body: '#7A5A62', accent: '#B8935A', line: 'rgba(184,147,90,.45)',
    panel: 'rgba(255,255,255,.5)', panelBorder: 'rgba(184,147,90,.3)',
    nameFont: AMIRI, nameWeight: 700, nameSize: '2.6rem',
    radius: '22px', photo: 'circle', date: 'plain', cd: 'boxes',
    eyebrow: 'SAVE THE DATE', intro: 'نتشرف بدعوتكم لحضور حفل زفافنا', dark: false,
    watermarkBg: '#FFFFFF', watermarkText: '#5A2A3A',
  },
};

/** colours/art info for other screens (guest envelope etc.) so they match the card */
export const getDesignLook = (designId: string) => {
  const id = (THEMES[designId as InvitationDesignId] ? designId : 'royal') as InvitationDesignId;
  const t0 = THEMES[id];
  const t = { ...t0, ...((t0 as any).env || {}) };
  return { id, bg: t.bg, head: t.head, body: t0.body, accent: t.accent, dark: t.dark, top: `/cards/${id}-top.webp`, bottom: `/cards/${id}-bottom.webp`, eyebrow: t.eyebrow };
};

/* background decoration per design, covering the WHOLE card */
/** the 4 plan-only cards use larger text so it fills the card better */
const FILL_IDS = ['noirgold', 'sagewreath', 'redroses', 'bluegold', 'lilacbloom', 'blushpeony'];
const BIG_TEXT_IDS = ['lavender', 'roses', 'arches', 'sage', 'noirgold', 'sagewreath', 'redroses', 'bluegold', 'lilacbloom', 'blushpeony'];
const ART_IDS = ['royal', 'romantic', 'classic', 'floral', 'luxury', 'modern', 'minimal', 'lavender', 'roses', 'arches', 'sage', 'noirgold', 'sagewreath', 'redroses', 'bluegold', 'lilacbloom', 'blushpeony'];
const artLayer = (id: string, part: 'top' | 'bottom'): React.CSSProperties => ({
  aspectRatio: part === 'bottom' ? '800 / 830' : '800 / 750',
  backgroundImage: `url(/cards/${id}-${part}.webp)`,
  backgroundSize: part === 'bottom' ? 'auto 100%' : 'auto 100%',
  backgroundPosition: part === 'bottom' ? 'center bottom' : 'center top',
  backgroundRepeat: 'no-repeat',
  WebkitMaskImage: `linear-gradient(${part === 'top' ? '180deg' : '0deg'}, #000 70%, transparent 100%)`,
  maskImage: `linear-gradient(${part === 'top' ? '180deg' : '0deg'}, #000 70%, transparent 100%)`,
});

const Decor: React.FC<{ id: InvitationDesignId }> = ({ id }) => {
  const abs = 'absolute pointer-events-none select-none';
  if (id === 'modern')
    return (
      <>
        <div className="absolute pointer-events-none" style={{ left: '10%', right: '10%', top: 0, bottom: 0, background: '#e7e9e8' }} />
        <div className="absolute inset-x-0 top-0 pointer-events-none select-none" style={{ ...artLayer(id, 'top'), aspectRatio: '804 / 900', WebkitMaskImage: 'linear-gradient(180deg,#000 92%,transparent 100%)', maskImage: 'linear-gradient(180deg,#000 92%,transparent 100%)' }} />
        <div className="absolute inset-x-0 bottom-0 pointer-events-none select-none" style={{ ...artLayer(id, 'bottom'), aspectRatio: '804 / 650', WebkitMaskImage: 'linear-gradient(0deg,#000 88%,transparent 100%)', maskImage: 'linear-gradient(0deg,#000 88%,transparent 100%)' }} />
      </>
    );
  if (ART_IDS.includes(id))
    return (
      <>
        {id === 'noirgold' && <div className="absolute inset-x-0 pointer-events-none select-none" style={{ top: '50%', transform: 'translateY(-50%)', aspectRatio: '800 / 679', backgroundImage: 'url(/cards/noirgold-mid.webp)', backgroundSize: '100% 100%' }} />}
        <div className="absolute inset-x-0 top-0 pointer-events-none select-none" style={artLayer(id, 'top')} />
        <div className="absolute inset-x-0 bottom-0 pointer-events-none select-none" style={artLayer(id, 'bottom')} />
      </>
    );
  if (id === 'royal')
    return (
      <>
        <div className="absolute inset-2.5 pointer-events-none" style={{ border: '1.5px solid #E6C77F', borderRadius: 24 }} />
        <div className="absolute inset-4 pointer-events-none" style={{ border: '1px solid rgba(230,199,127,.45)', borderRadius: 18 }} />
        <div className={`${abs} top-2 right-2`}><CornerFlourish color="#E6C77F" bare size={56} /></div>
        <div className={`${abs} top-2 left-2`} style={{ transform: 'scaleX(-1)' }}><CornerFlourish color="#E6C77F" bare size={56} /></div>
        <div className={`${abs} bottom-2 right-2`} style={{ transform: 'scaleY(-1)' }}><CornerFlourish color="#E6C77F" bare size={56} /></div>
        <div className={`${abs} bottom-2 left-2`} style={{ transform: 'scale(-1,-1)' }}><CornerFlourish color="#E6C77F" bare size={56} /></div>
      </>
    );
  if (id === 'romantic')
    return (
      <>
        <div className="absolute inset-3 pointer-events-none" style={{ border: '1px solid rgba(192,86,110,.35)', borderRadius: 26 }} />
        <div className={`${abs} top-0 right-0`}><FloralCorner leaf="#7C9A7E" leaf2="#9DB59B" c1="#FFFFFF" c2="#F7C6D0" c3="#D9748C" size={125} petals={7} /></div>
        <div className={`${abs} top-0 left-0`} style={{ transform: 'scaleX(-1)' }}><FloralCorner leaf="#7C9A7E" leaf2="#9DB59B" c1="#FFFFFF" c2="#F7C6D0" c3="#D9748C" size={125} petals={7} /></div>
        <div className={`${abs} bottom-0 right-0`} style={{ transform: 'scaleY(-1)' }}><FloralCorner leaf="#7C9A7E" leaf2="#9DB59B" c1="#FFFFFF" c2="#F7C6D0" c3="#D9748C" size={120} petals={7} /></div>
        <div className={`${abs} bottom-0 left-0`} style={{ transform: 'scale(-1,-1)' }}><FloralCorner leaf="#7C9A7E" leaf2="#9DB59B" c1="#FFFFFF" c2="#F7C6D0" c3="#D9748C" size={120} petals={7} /></div>
      </>
    );
  if (id === 'classic')
    return (
      <>
        <div className="absolute inset-3 pointer-events-none" style={{ border: '2px solid #D8B46A' }} />
        <div className="absolute inset-[18px] pointer-events-none" style={{ border: '1px solid rgba(216,180,106,.6)' }} />
        <div className="absolute inset-[26px] pointer-events-none" style={{ border: '1px dashed rgba(216,180,106,.3)' }} />
        {[['top-1.5 right-1.5', 'none'], ['top-1.5 left-1.5', 'scaleX(-1)'], ['bottom-1.5 right-1.5', 'scaleY(-1)'], ['bottom-1.5 left-1.5', 'scale(-1,-1)']].map(([pos, t]) => (
          <div key={pos} className={`${abs} ${pos}`} style={{ transform: t }}><CornerFlourish color="#D8B46A" size={46} bare /></div>
        ))}
      </>
    );
  if (id === 'floral')
    return (
      <>
        <div className="absolute inset-3 pointer-events-none" style={{ border: '1px solid rgba(47,94,158,.28)', borderRadius: 22 }} />
        <div className={`${abs} top-0 right-0`}><FloralCorner leaf="#6F93BE" leaf2="#9DB9D9" c1="#FFFFFF" c2="#BCD3EC" c3="#3F73B3" size={130} /></div>
        <div className={`${abs} top-0 left-0`} style={{ transform: 'scaleX(-1)' }}><FloralCorner leaf="#6F93BE" leaf2="#9DB9D9" c1="#FFFFFF" c2="#BCD3EC" c3="#3F73B3" size={130} /></div>
        <div className={`${abs} bottom-0 right-0`} style={{ transform: 'scaleY(-1)' }}><FloralCorner leaf="#6F93BE" leaf2="#9DB9D9" c1="#FFFFFF" c2="#BCD3EC" c3="#3F73B3" size={125} /></div>
        <div className={`${abs} bottom-0 left-0`} style={{ transform: 'scale(-1,-1)' }}><FloralCorner leaf="#6F93BE" leaf2="#9DB9D9" c1="#FFFFFF" c2="#BCD3EC" c3="#3F73B3" size={125} /></div>
      </>
    );
  if (id === 'luxury')
    return (
      <>
        <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: DAMASK, backgroundSize: '60px 60px', opacity: 0.9 }} />
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(70% 50% at 50% 45%, rgba(6,38,31,.85) 0%, rgba(6,38,31,0) 100%)' }} />
        <div className="absolute inset-3 pointer-events-none" style={{ border: '2px solid #E8C877', borderRadius: '150px 150px 20px 20px' }} />
        <div className="absolute inset-[18px] pointer-events-none" style={{ border: '1px solid rgba(232,200,119,.55)', borderRadius: '138px 138px 14px 14px' }} />
        <div className={`${abs} top-[34px] inset-x-0 flex justify-center`}><DecoFan color="#E8C877" /></div>
        <div className={`${abs} bottom-[26px] inset-x-0 flex justify-center`} style={{ transform: 'scaleY(-1)' }}><DecoFan color="#E8C877" /></div>
      </>
    );
  if ((id as string) === 'modern')
    return (
      <>
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(70% 38% at 10% 6%, rgba(255,92,170,.85) 0%, transparent 70%), radial-gradient(75% 45% at 100% 30%, rgba(123,63,224,.9) 0%, transparent 70%), radial-gradient(90% 50% at 0% 95%, rgba(58,28,140,1) 0%, transparent 72%), radial-gradient(60% 30% at 90% 100%, rgba(255,92,170,.45) 0%, transparent 70%)' }} />
        <div className="absolute pointer-events-none rounded-full" style={{ width: 300, height: 300, top: -120, left: -110, border: '1.5px solid rgba(255,255,255,.45)' }} />
        <div className="absolute pointer-events-none rounded-full" style={{ width: 210, height: 210, top: -70, left: -60, border: '1.5px solid rgba(255,255,255,.3)' }} />
        <div className="absolute pointer-events-none rounded-full" style={{ width: 150, height: 150, bottom: 70, right: -60, background: 'linear-gradient(135deg,#FFB3D9,#7B3FE0)', opacity: 0.85 }} />
        <div className="absolute pointer-events-none" style={{ width: 120, height: 120, bottom: 150, left: -40, border: '1.5px solid rgba(255,255,255,.4)', transform: 'rotate(45deg)' }} />
        <div className="absolute pointer-events-none" style={{ inset: 0, backgroundImage: 'radial-gradient(rgba(255,255,255,.18) 1px, transparent 1.4px)', backgroundSize: '22px 22px', WebkitMaskImage: 'linear-gradient(180deg, transparent 40%, #000 100%)', maskImage: 'linear-gradient(180deg, transparent 40%, #000 100%)' }} />
        <div className="absolute pointer-events-none top-8 bottom-8 right-5 w-px bg-white/35" />
      </>
    );
  return (
    <>
      <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: PAPER, opacity: 0.55, mixBlendMode: 'multiply' }} />
      <div className="absolute inset-4 pointer-events-none" style={{ border: '1px solid rgba(107,58,140,.28)' }} />
      <div className="absolute inset-[22px] pointer-events-none" style={{ border: '1px solid rgba(107,58,140,.12)' }} />
      <div className={`${abs} top-[34px] inset-x-0 flex justify-center`}><LineSprig color="#6B3A8C" /></div>
      <div className={`${abs} bottom-[30px] inset-x-0 flex justify-center`} style={{ transform: 'scaleY(-1)' }}><LineSprig color="#6B3A8C" small /></div>
    </>
  );
};

/* ───────────── main renderer ───────────── */

if (typeof document !== 'undefined' && !document.getElementById('vl-aref')) {
  const l = document.createElement('link');
  l.id = 'vl-aref';
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Aref+Ruqaa:wght@400;700&family=Amiri:ital,wght@1,400&display=swap';
  document.head.appendChild(l);
}

const InvitationCardRendererInner: React.FC<InvitationCardRendererProps> = ({ invitation, frozen, animate }) => {
  const id = (INVITATION_DESIGNS[invitation.designId] ? invitation.designId : 'royal') as InvitationDesignId;
  // Every card has the same fixed height. Long text shrinks slightly (never clips, never grows the card).
  const CARD_H = 1070;
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const [wTick, setWTick] = useState(0);
  const fitKey = JSON.stringify(invitation, (_k, v) => (typeof v === 'string' && v.length > 300 ? v.length : v)) + id;
  useLayoutEffect(() => { setFit(1); }, [fitKey, wTick]);
  useLayoutEffect(() => {
    const o = outerRef.current; const el = innerRef.current;
    if (!o || !el || !o.offsetWidth) return;
    const scale = o.getBoundingClientRect().width / o.offsetWidth || 1;
    const h = el.getBoundingClientRect().height / scale;
    if (h > CARD_H + 0.5 && fit > 0.6) setFit((f) => Math.max(0.6, f * 0.97));
  }, [fit, fitKey, wTick]);
  useEffect(() => {
    const o = outerRef.current;
    if (!o || typeof ResizeObserver === 'undefined') return undefined;
    let w = o.offsetWidth;
    const ro = new ResizeObserver(() => { if (o.offsetWidth !== w) { w = o.offsetWidth; setWTick((t) => t + 1); } });
    ro.observe(o);
    return () => ro.disconnect();
  }, []);
  const spec = INVITATION_DESIGNS[id];
  const t = THEMES[id];
  const effectivePrice = invitation.designPriceEgp !== undefined ? Number(invitation.designPriceEgp) : spec.priceEgp;
  const isFreeCard = effectivePrice <= 0;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (frozen) return;
    const tid = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tid);
  }, [frozen]);

  const countdown = computeCountdown(invitation.weddingDate, invitation.weddingTime, nowMs);
  const dp = formatArabicDateParts(invitation.weddingDate, invitation.weddingTime);
  const cells = [
    { ar: 'يوم', en: 'DAYS', val: countdown.days },
    { ar: 'ساعة', en: 'HOURS', val: countdown.hours },
    { ar: 'دقيقة', en: 'MIN', val: countdown.minutes },
    { ar: 'ثانية', en: 'SEC', val: countdown.seconds },
  ];
  const isModern = false;
  let wDelay = 0.95;
  /** whole-word reveal: Arabic words are never split, so joining stays intact */
  const W = (text: string, step = 0.09, wordStyle?: React.CSSProperties): React.ReactNode => {
    if (!animate) return wordStyle ? <span style={wordStyle}>{text}</span> : text;
    const words = String(text ?? '').split(' ').filter(Boolean);
    return words.map((w, i) => {
      const d = wDelay;
      wDelay += step;
      return (
        <React.Fragment key={`${w}-${i}`}>
          <span className="vw" style={{ animationDelay: `${d.toFixed(2)}s`, ...wordStyle }}>{w}</span>
          {i < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      );
    });
  };
  const F = (extra = 0.18): React.CSSProperties | undefined => {
    if (!animate) return undefined;
    wDelay += extra;
    return { animationDelay: `${wDelay.toFixed(2)}s` };
  };
  const fadeCls = animate ? 'vfade' : '';
  const nameStyle: React.CSSProperties = {
    fontFamily: t.nameFont,
    fontWeight: t.nameWeight,
    fontSize: t.nameSize,
    lineHeight: 1.25,
    color: t.head,
  };
  const gradWord: React.CSSProperties | undefined = t.nameGradient
    ? { backgroundImage: t.nameGradient, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent', display: 'inline-block' }
    : undefined;
  const amp = (
    <span className="block font-editorial italic text-2xl leading-none my-0.5" style={{ color: t.accent }}>
      {animate ? <span className="vw" style={{ animationDelay: `${(wDelay += 0.2).toFixed(2)}s` }}>&amp;</span> : <>&amp;</>}
    </span>
  );

  const label = (txt: string) => (
    <span className="text-[11px] block" style={{ color: t.accent }}>{txt}</span>
  );

  const dateBlock = () => {
    if (t.date === 'strip')
      return (
        <div className="grid grid-cols-3 items-center py-4 px-1 text-center" style={{ background: t.panel, border: `1px solid ${t.panelBorder}`, borderRadius: t.radius }}>
          <div className="px-1">{label('اليوم')}<span className="text-sm font-bold block">{dp.dayName}</span></div>
          <div className="px-1" style={{ borderInline: `1px solid ${t.line}` }}>
            <span className="font-display text-3xl font-bold block leading-none tabular-nums" style={{ color: t.accent }}>{dp.dayNum}</span>
            <span className="text-[11px] block mt-1" style={{ color: t.body }}>{dp.monthYear}</span>
          </div>
          <div className="px-1">{label('الساعة')}<span className="text-sm font-bold block tabular-nums">{dp.formattedTime}</span></div>
        </div>
      );
    if (t.date === 'stack')
      return (
        <div className="text-center space-y-1.5 py-2">
          <div className="flex items-center justify-center gap-3">
            <span className="h-px w-10" style={{ background: t.line }} />
            <span className="text-base font-bold">{dp.dayName}</span>
            <span className="h-px w-10" style={{ background: t.line }} />
          </div>
          <div className="flex items-end justify-center gap-3 leading-none">
            <span className="text-lg font-bold" style={{ color: t.body }}>{dp.month}</span>
            <span className="font-display text-6xl font-bold tabular-nums" style={{ color: t.accent }}>{dp.dayNum}</span>
            <span className="text-lg font-bold tabular-nums" style={{ color: t.body }}>{dp.year}</span>
          </div>
          <div className="text-sm font-semibold tabular-nums" style={{ color: t.body }}>الساعة {dp.formattedTime}</div>
        </div>
      );
    if (t.date === 'big')
      return (
        <div className="flex items-stretch gap-4" style={{ direction: 'rtl' }}>
          <div className="font-bold tabular-nums leading-none" style={{ fontFamily: t.nameFont, fontSize: '5.6rem', color: '#FFFFFF' }}>{dp.dayNum}</div>
          <div className="flex flex-col justify-center gap-1 border-r-2 pr-4" style={{ borderColor: t.accent }}>
            <span className="text-lg font-bold">{dp.month} {dp.year}</span>
            <span className="text-sm" style={{ color: t.body }}>{dp.dayName}</span>
            <span className="text-sm font-bold tabular-nums" style={{ color: t.accent }}>{dp.formattedTime}</span>
          </div>
        </div>
      );
    return (
      <div className="text-center space-y-2 py-1">
        <span className="font-display text-4xl block tabular-nums" style={{ fontWeight: 300 }}>{dp.dayNum}</span>
        <span className="text-xs tracking-wide block" style={{ color: t.body }}>{dp.dayName} · {dp.monthYear} · {dp.formattedTime}</span>
      </div>
    );
  };

  const countdownBlock = () => {
    if (countdown.state !== 'future') return null;
    if (t.cd === 'inline')
      return (
        <div className="flex items-start justify-center gap-0 tabular-nums" style={{ direction: 'ltr' }}>
          {cells.map((c, i) => (
            <React.Fragment key={c.en}>
              {i > 0 && <span className="px-1.5 text-xl opacity-50" style={{ color: t.accent }}>:</span>}
              <div className="text-center min-w-[3.1rem]">
                <div className="font-display text-3xl leading-none" style={{ fontWeight: isModern || id === 'minimal' ? 300 : 700, color: t.head, textShadow: t.dark ? '0 1px 6px rgba(0,0,0,.6)' : '0 1px 4px rgba(255,255,255,.7)' }}>{String(c.val).padStart(2, '0')}</div>
                <div className="text-[10px] mt-1" style={{ color: t.body }}>{c.ar}</div>
              </div>
            </React.Fragment>
          ))}
        </div>
      );
    if (t.cd === 'rings')
      return (
        <div className="grid grid-cols-4 gap-2" style={{ direction: 'ltr' }}>
          {cells.map((c) => (
            <div key={c.en} className="mx-auto w-[3.9rem] h-[3.9rem] rounded-full flex flex-col items-center justify-center" style={{ border: `1.5px solid ${t.accent}`, background: 'rgba(255,252,247,.94)', boxShadow: '0 2px 10px rgba(60,20,40,.18)' }}>
              <span className="font-display text-xl font-bold leading-none tabular-nums" style={{ color: t.head }}>{String(c.val).padStart(2, '0')}</span>
              <span className="text-[10px] mt-0.5 font-semibold" style={{ color: t.body }}>{c.ar}</span>
            </div>
          ))}
        </div>
      );
    return (
      <div className="grid grid-cols-4 gap-2" style={{ direction: 'ltr' }}>
        {cells.map((c) => (
          <div
            key={c.en}
            className="py-2.5 text-center"
            style={{
              background: t.dark ? 'rgba(18,6,28,.62)' : 'rgba(255,255,255,.92)',
              border: `1px solid ${t.panelBorder}`,
              backdropFilter: t.dark ? 'blur(6px)' : undefined,
              borderRadius: isModern ? 0 : 14,
            }}
          >
            <div className="font-display text-2xl font-bold tabular-nums leading-none" style={{ color: t.head }}>{String(c.val).padStart(2, '0')}</div>
            <div className="text-[10px] mt-1 font-semibold" style={{ color: t.body }}>{c.ar}</div>
          </div>
        ))}
      </div>
    );
  };

  const photoEl = invitation.couplePhoto ? (
    <div
      className={`mx-auto overflow-hidden shadow-md ${t.photo === 'arch' ? 'w-28 h-36 rounded-t-full rounded-b-2xl' : 'w-28 h-28 rounded-full'}`}
      style={{ border: `3px solid ${t.accent}` }}
    >
      <img src={resolveMediaUrl(invitation.couplePhoto)} alt={`${invitation.groomName} و ${invitation.brideName}`} className="w-full h-full object-cover" />
    </div>
  ) : null;

  const alignLeft = isModern;

  return (
    <div
      className={`relative overflow-hidden shadow-2xl ${animate ? 'vcard-open' : ''}`}
      data-anim={animate ? id : undefined}
      style={{ maxHeight: CARD_H, background: id === 'modern' ? '#4b3a72' : t.bg, color: t.head, borderRadius: isModern ? 8 : id === 'classic' ? 10 : id === 'minimal' ? 6 : 28 }}
      data-design={id}
      ref={outerRef}
    >
      <Decor id={id} />
      {animate && <Scene id={id} />}
      <div
        className={`relative z-10 mx-auto max-w-xl flex flex-col justify-center min-h-[1070px] ${id === 'modern' ? 'px-[54px]' : 'px-8'} ${id === 'modern' ? 'pt-[250px] pb-[215px]' : ART_IDS.includes(id) ? 'pt-[225px] pb-[215px]' : 'pt-14 pb-14'} ${FILL_IDS.includes(id) ? 'space-y-1.5' : BIG_TEXT_IDS.includes(id) ? 'space-y-1' : 'space-y-3.5'} ${alignLeft ? 'text-right' : 'text-center'}`}
        ref={innerRef}
        style={(() => {
          const base: React.CSSProperties | undefined = isModern ? { paddingInlineEnd: '2.5rem' } : FILL_IDS.includes(id) ? { zoom: 1.45, minHeight: 737.9, paddingTop: 58, paddingBottom: 96, paddingInline: 12 } : BIG_TEXT_IDS.includes(id) ? { zoom: 1.32, minHeight: 810.6, paddingTop: 92, paddingBottom: 140, paddingInline: 14 } : undefined;
          if (fit >= 1) return base;
          const z0 = FILL_IDS.includes(id) ? 1.45 : BIG_TEXT_IDS.includes(id) ? 1.32 : 1;
          const pt = FILL_IDS.includes(id) ? 58 : BIG_TEXT_IDS.includes(id) ? 92 : ART_IDS.includes(id) ? 225 : 56;
          const pb = FILL_IDS.includes(id) ? 96 : BIG_TEXT_IDS.includes(id) ? 140 : ART_IDS.includes(id) ? 215 : 56;
          return { ...base, zoom: z0 * fit, minHeight: CARD_H / (z0 * fit), paddingTop: pt / fit, paddingBottom: pb / fit };
        })()}
      >
        {/* header */}
        <div className="space-y-3">
          
          <p dir="ltr" className="font-editorial text-[11px] font-semibold tracking-[0.3em] uppercase" style={{ color: t.accent, textAlign: alignLeft ? 'right' : 'center' }}>
            {W(t.eyebrow, 0.14)}
          </p>
          <p className="text-sm font-medium" style={{ color: t.body }}>{W(t.intro, 0.12)}</p>
          <h2 style={nameStyle} className="pt-1">
            <span className="block">{W(invitation.groomName, 0.4, gradWord)}</span>
            {isModern ? (
              <span className="block text-base font-normal tracking-[0.4em] my-1" style={{ color: t.accent }}>&mdash; و &mdash;</span>
            ) : amp}
            <span className="block">{W(invitation.brideName, 0.4, gradWord)}</span>
          </h2>
          {(id === 'royal' || id === 'classic' || id === 'luxury') && <OrnamentDivider color={t.accent} />}
        </div>

        {photoEl && <div className={fadeCls} style={F(0.1)}>{photoEl}</div>}

        <p className="text-[15px] leading-loose max-w-sm mx-auto" style={{ color: t.body, marginInline: alignLeft ? 0 : 'auto' }}>
          {W(invitation.invitationText, 0.07)}
        </p>

        <div className={fadeCls} style={F(0.3)}>{dateBlock()}</div>

        {/* venue */}
        <div className={`space-y-2.5 ${fadeCls}`} style={F(0.3)}>
          <div className={`inline-flex items-center gap-1.5 text-base font-bold ${alignLeft ? '' : 'justify-center'}`}>
            <MapPin className="w-4 h-4 shrink-0" style={{ color: t.accent }} />
            <span>{invitation.venueName || 'القاعة'}</span>
          </div>
          {safeHttpUrl(invitation.mapUrl) && (
            <div>
              <a
                href={safeHttpUrl(invitation.mapUrl) || undefined}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold border transition-opacity hover:opacity-85"
                style={{
                  borderColor: t.dark ? 'rgba(255,255,255,.4)' : t.accent,
                  color: t.dark ? '#FFFFFF' : t.accent,
                  background: isModern ? 'rgba(255,255,255,.14)' : 'transparent',
                  borderRadius: isModern ? 0 : 999,
                }}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>الموقع على الخريطة</span>
              </a>
            </div>
          )}
        </div>

        {/* countdown */}
        <div className={`space-y-3 pt-1 ${fadeCls}`} style={F(0.3)}>
          <p className="font-display text-lg font-bold">
            {countdown.state === 'future' ? 'باقي على أجمل يوم' : countdown.statusMessageAr}
          </p>
          {countdownBlock()}
        </div>

        {/* watermark (free cards) / signature (paid cards) */}
        {BIG_TEXT_IDS.includes(id) ? null : isFreeCard ? (
          <div className={`flex pt-1 ${ART_IDS.includes(id) ? 'mt-1' : ''} ${alignLeft ? 'justify-start' : 'justify-center'}`}>
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border" style={{ background: t.watermarkBg, color: t.watermarkText, borderColor: 'rgba(91,50,120,.25)' }}>
              <VeloraBrandMark size="sm" />
            </span>
          </div>
        ) : (
          <p className="font-editorial text-[10px] tracking-[0.3em] uppercase" style={{ color: t.accent }}>
            A day to remember
          </p>
        )}
      </div>
      {BIG_TEXT_IDS.includes(id) && (
        <div className="absolute inset-x-0 bottom-0 z-20 pointer-events-none select-none" data-testid="velora-name-line-wrap">
          <div className="h-16" style={{ background: t.dark ? 'linear-gradient(0deg, rgba(0,0,0,.88) 0%, rgba(0,0,0,.55) 55%, rgba(0,0,0,0) 100%)' : 'linear-gradient(0deg, rgba(255,255,255,.88) 0%, rgba(255,255,255,.55) 55%, rgba(255,255,255,0) 100%)' }} />
          <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3" dir="ltr" data-testid="velora-name-line">
            <span className="h-px w-10" style={{ background: t.accent }} />
            <span className="font-editorial text-[18px] font-bold uppercase" style={{ color: t.head, letterSpacing: '0.5em', paddingLeft: '0.5em' }}>VÉLORA</span>
            <span className="h-px w-10" style={{ background: t.accent }} />
          </div>
        </div>
      )}
    </div>
  );
};

/* ───────────── miniature (design picker / lists) ───────────── */

const THUMB_SAMPLE: Omit<InvitationData, 'designId' | 'designPriceEgp'> = {
  groomName: 'اسم العريس',
  brideName: 'اسم العروسة',
  weddingDate: '2027-06-18',
  weddingTime: '20:00',
  venueName: 'اسم القاعة',
  mapUrl: '',
  invitationText: 'يسعدنا حضوركم ومشاركتكم أجمل لحظاتنا',
  couplePhoto: '',
};

/** True miniature: the real renderer, scaled down and frozen. */
export const InvitationCardThumb: React.FC<{
  designId: InvitationDesignId;
  priceEgp?: number;
  width?: number;
  height?: number;
}> = ({ designId, priceEgp, width = 120, height = 150 }) => {
  const FULL = 340;
  const scale = width / FULL;
  const boxRef = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen) return;
    const el = boxRef.current;
    if (!el) return;
    let t: any;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); t = setTimeout(() => setSeen(true), 1800); } }, { rootMargin: '250px' });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(t); };
  }, [seen]);
  return (
    <div ref={boxRef} className="relative overflow-hidden rounded-lg border border-[#E8DCF3] shrink-0" style={{ width, height, background: seen ? undefined : 'linear-gradient(160deg,#F6F0FB,#EFE6F7)' }} aria-hidden="true">
      {seen && (
      <div style={{ width: FULL, transform: `scale(${scale})`, transformOrigin: 'top right', position: 'absolute', top: 0, right: 0 }} dir="rtl">
        <InvitationCardRenderer invitation={{ ...THUMB_SAMPLE, designId, designPriceEgp: priceEgp }} frozen />
      </div>
      )}
    </div>
  );
};

/** Best-effort copy protection: no context menu, no drag, no long-press save, no selection or copy. Screenshots cannot be blocked. */
const protectStyle: React.CSSProperties = { WebkitTouchCallout: 'none', WebkitUserSelect: 'none', userSelect: 'none' };
const stop = (e: React.SyntheticEvent) => e.preventDefault();
const PreviewBadge: React.FC<{ at: string }> = ({ at }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: at, display: 'flex', justifyContent: 'center' }}>
    <span
      style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 999, background: 'rgba(255,255,255,.72)', border: '1px solid rgba(91,50,120,.35)', color: '#5B3278', whiteSpace: 'nowrap', boxShadow: '0 2px 10px rgba(91,50,120,.18)' }}
    >
      <img src="/velora-mark.png" alt="" draggable={false} style={{ height: 22, width: 'auto' }} />
      <span style={{ fontWeight: 800, fontSize: 13, letterSpacing: '.14em' }}>VÉLORA</span>
      <span style={{ width: 1, height: 14, background: 'rgba(91,50,120,.35)' }} />
      <span style={{ fontWeight: 700, fontSize: 12 }}>كرت تجربة مجاني</span>
    </span>
  </div>
);
const PreviewMark: React.FC = () => (
  <div className="absolute inset-0 pointer-events-none select-none z-[60]" aria-hidden="true" data-testid="card-preview-watermark">
    <PreviewBadge at="12%" />
    <PreviewBadge at="86%" />
  </div>
);

export const InvitationCardRenderer: React.FC<InvitationCardRendererProps & { preview?: boolean }> = ({ preview, ...props }) => (
  <div
    data-card-protect="1"
    style={{ ...protectStyle, position: 'relative' }}
    onContextMenu={stop}
    onDragStart={stop}
    onCopy={stop}
    onCut={stop}
  >
    <style>{'[data-card-protect] img{-webkit-user-drag:none;user-drag:none;pointer-events:none;-webkit-touch-callout:none}'}</style>
    <InvitationCardRendererInner {...props} />
    {preview && <PreviewMark />}
  </div>
);
