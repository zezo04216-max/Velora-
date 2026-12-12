import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarCheck2,
  Camera,
  CheckCircle2,
  Compass,
  Crown,
  Heart,
  Mail,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { Compass as ToolCompass, Gift as ToolGift, Heart as ToolHeart, Mail as ToolMail } from 'lucide-react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import type {
  PhotographerRecord,
  ServiceRecord,
  VenueRecord,
} from '../types/velora';
import { apiFetch } from '../utils/api';
import { resolveMediaUrl } from '../utils/veloraAssets';
import { SERVICE_CATEGORIES, formatEgp, getAllEgyptGovernoratesWithExtras } from '../utils/veloraLogic';
import {
  CinematicSection,
  CinematicStaggerGrid,
  CinematicStaggerItem,
  VELORA_EASE,
} from './CinematicMotion';
const InvitationCardRenderer = lazy(() => import('./InvitationCardRenderer').then((m) => ({ default: m.InvitationCardRenderer })));
import type { VeloraRoute } from './VeloraHeader';
import { VeloraBrandMark } from './VeloraBrandMark';
import { OccasionChooser } from './JourneyHero';
import WeddingTipsCorner from './WeddingTipsCorner';
import { ProviderCoverPlaceholder, isGenericVenueCover } from './ProviderCoverPlaceholder';

/** Mounts children only when close to the screen, so heavy below-the-fold parts do not load on first paint. */
const WhenNear: React.FC<{ minHeight: number; children: React.ReactNode }> = ({ minHeight, children }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '500px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} style={near ? undefined : { minHeight }}>{near ? children : null}</div>;
};

interface HomeViewProps {
  venues: VenueRecord[];
  photographers: PhotographerRecord[];
  services: ServiceRecord[];
  onNavigate: (route: VeloraRoute) => void;
  onSelectVenue: (id: string) => void;
  onSelectPhotographer: (id: string) => void;
  onOpenSampleInvitation: () => void;
}

import { GUIDE_CATEGORIES, guideCardsFor } from '../content/guideData';
import { openGuide } from './GuideTeaser';

export const HomeView: React.FC<HomeViewProps> = ({
  venues,
  photographers,
  services,
  onNavigate,
  onSelectVenue,
  onSelectPhotographer,
  onOpenSampleInvitation,
}) => {
  const providerTotal =
    venues.length + photographers.length + new Set(services.map((s) => s.ownerId)).size;
  // Global Site-Wide Filter State
  const [filterSection, setFilterSection] = useState<'all' | 'venue' | 'photographer' | 'service'>('all');
  const [filterQuery, setFilterQuery] = useState('');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [filterCity, setFilterCity] = useState('');
  const [filterMaxBudget, setFilterMaxBudget] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [onlyAvailableOnDate, setOnlyAvailableOnDate] = useState(false);
  const [reservedVenueIds, setReservedVenueIds] = useState<string[]>([]);
  const [reservedPhotoIds, setReservedPhotoIds] = useState<string[]>([]);

  const heroRef = useRef<HTMLElement | null>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress: rawHeroScroll } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroScrollProgress = useSpring(rawHeroScroll, {
    stiffness: 170,
    damping: 30,
    mass: 0.35,
  });

  // Bidirectional hero disintegrate on scroll down & reassemble on scroll up
  const heroTextOpacity = useTransform(heroScrollProgress, [0, 0.25, 0.9], [1, 1, 0.06]);
  const heroTextY = useTransform(heroScrollProgress, [0, 0.25, 0.9], [0, 0, -40]);
  const heroTextX = useTransform(heroScrollProgress, [0, 0.25, 0.9], [0, 0, 28]);
  const heroTextScale = useTransform(heroScrollProgress, [0, 0.25, 0.9], [1, 1, 0.93]);
  const heroTextFilter = useTransform(heroScrollProgress, [0, 0.25, 0.9], ['blur(0px)', 'blur(0px)', 'blur(5px)']);

  const heroImagesOpacity = useTransform(heroScrollProgress, [0, 0.22, 0.92], [1, 1, 0.06]);
  const heroPrimaryY = useTransform(heroScrollProgress, [0, 1], [0, -56]);
  const heroPrimaryX = useTransform(heroScrollProgress, [0, 1], [0, -34]);
  const heroPrimaryRotate = useTransform(heroScrollProgress, [0, 1], [0, -3.5]);
  const heroSecondaryY = useTransform(heroScrollProgress, [0, 1], [0, 32]);
  const heroSecondaryX = useTransform(heroScrollProgress, [0, 1], [0, -44]);
  const heroSecondaryRotate = useTransform(heroScrollProgress, [0, 1], [0, 4]);

  useEffect(() => {
    if (!filterDate) {
      setReservedVenueIds([]);
      setReservedPhotoIds([]);
      return;
    }
    let cancelled = false;
    apiFetch<{ reservedVenueIds: string[]; reservedPhotographerIds: string[] }>(
      `/api/availability?date=${encodeURIComponent(filterDate)}`
    )
      .then((res) => {
        if (!cancelled) {
          setReservedVenueIds(res.reservedVenueIds || []);
          setReservedPhotoIds(res.reservedPhotographerIds || []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReservedVenueIds([]);
          setReservedPhotoIds([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [filterDate]);

  const allCities = useMemo(() => {
    const extras: string[] = [];
    venues.forEach((v) => v.city && extras.push(v.city));
    photographers.forEach((p) => p.city && extras.push(p.city));
    services.forEach((s) => s.city && extras.push(s.city));
    return getAllEgyptGovernoratesWithExtras(extras);
  }, [venues, photographers, services]);

  const isFiltering = Boolean(
    filterQuery.trim() ||
      filterSection !== 'all' ||
      filterCity ||
      filterMaxBudget ||
      filterDate
  );

  const globalResults = useMemo(() => {
    if (!isFiltering) return [];
    const q = filterQuery.trim().toLowerCase();
    const maxB = Number(filterMaxBudget) || 0;

    const list: Array<{
      id: string;
      kind: 'venue' | 'photographer' | 'service';
      kindLabel: string;
      title: string;
      subtitle: string;
      city: string;
      price: number;
      rating: number;
      image: string;
      available: boolean;
    }> = [];

    if (filterSection === 'all' || filterSection === 'venue') {
      venues.forEach((v) => {
        if (filterCity && v.city !== filterCity) return;
        if (maxB > 0 && v.pricePerEvent > maxB) return;
        if (
          q &&
          !`${v.titleAr} ${v.subtitleAr} ${v.city} ${v.area} ${v.descriptionAr}`
            .toLowerCase()
            .includes(q)
        ) {
          return;
        }
        const available = !filterDate || !reservedVenueIds.includes(v.id);
        if (filterDate && onlyAvailableOnDate && !available) return;
        list.push({
          id: v.id,
          kind: 'venue',
          kindLabel: 'قاعة أفراح',
          title: v.titleAr,
          subtitle: `${v.city} · ${v.area}`,
          city: v.city,
          price: v.pricePerEvent,
          rating: v.avgRating,
          image: v.coverImage,
          available,
        });
      });
    }

    if (filterSection === 'all' || filterSection === 'photographer') {
      photographers.forEach((p) => {
        if (filterCity && p.city !== filterCity) return;
        if (maxB > 0 && p.startingPrice > maxB) return;
        if (
          q &&
          !`${p.displayName} ${p.specialtyAr} ${p.city} ${p.studioLocation}`
            .toLowerCase()
            .includes(q)
        ) {
          return;
        }
        const available = !filterDate || !reservedPhotoIds.includes(p.id);
        if (filterDate && onlyAvailableOnDate && !available) return;
        list.push({
          id: p.id,
          kind: 'photographer',
          kindLabel: 'مصور أفراح',
          title: p.displayName,
          subtitle: `${p.city} · ${p.specialtyAr}`,
          city: p.city,
          price: p.startingPrice,
          rating: p.avgRating,
          image: p.coverImage,
          available,
        });
      });
    }

    if (filterSection === 'all' || filterSection === 'service') {
      services.forEach((s) => {
        if (filterCity && s.city !== filterCity) return;
        if (maxB > 0 && s.startingPrice > maxB) return;
        const catLabel =
          SERVICE_CATEGORIES.find((c) => c.key === s.category)?.labelAr || s.category;
        if (
          q &&
          !`${s.titleAr} ${s.providerName} ${catLabel} ${s.city} ${s.descriptionAr}`
            .toLowerCase()
            .includes(q)
        ) {
          return;
        }
        list.push({
          id: s.id,
          kind: 'service',
          kindLabel: catLabel,
          title: s.titleAr,
          subtitle: `${s.city} · ${s.providerName}`,
          city: s.city,
          price: s.startingPrice,
          rating: s.avgRating,
          image: s.coverImage,
          available: true,
        });
      });
    }

    return list;
  }, [
    isFiltering,
    filterQuery,
    filterSection,
    filterCity,
    filterMaxBudget,
    filterDate,
    onlyAvailableOnDate,
    reservedVenueIds,
    reservedPhotoIds,
    venues,
    photographers,
    services,
  ]);

  const resetFilters = () => {
    setFilterSection('all');
    setFilterQuery('');
    setFilterCity('');
    setFilterMaxBudget('');
    setFilterDate('');
    setOnlyAvailableOnDate(false);
  };

  const platinumBanners = [
    ...venues.filter((v) => v.membershipTier === 'platinum').map((v) => ({ id: v.id, title: v.titleAr, img: v.coverImage, kind: 'venue' as const, sub: v.city })),
    ...photographers.filter((p) => p.membershipTier === 'platinum').map((p) => ({ id: p.id, title: p.displayName, img: p.coverImage, kind: 'photographer' as const, sub: p.city })),
  ].slice(0, 4);
  // Platinum plan perk: the home-page venue spot goes to Platinum halls first.
  const featuredVenues = [...venues].sort((a, b) => Number(b.membershipTier === 'platinum') - Number(a.membershipTier === 'platinum')).slice(0, 3);
  const featuredPhotographers = photographers.slice(0, 3);

  // Home strips fall back to guide cards when there are 5 or fewer real providers,
  // same behaviour as the live site.
  const hallStrip = venues.length > 5
    ? featuredVenues.map((v) => ({
        id: v.id,
        titleAr: v.titleAr,
        city: v.city,
        area: v.area,
        subtitleAr: v.subtitleAr,
        coverImage: v.coverImage,
        avgRating: v.avgRating,
        reviewsCount: v.reviewsCount,
        pricePerEvent: v.pricePerEvent,
        discountPercent: v.discountPercent,
        isGuide: false,
      }))
    : guideCardsFor('halls').slice(0, 6).map((c) => ({
        id: c.id,
        titleAr: c.type,
        city: c.area,
        area: c.area,
        subtitleAr: `دليل فيلورا · ${c.style} · ${c.capacity}`,
        coverImage: c.image,
        avgRating: 0,
        reviewsCount: 0,
        pricePerEvent: parseInt(String(c.price).replace(/[^0-9]/g, '').slice(0, 5), 10) || 0,
        discountPercent: 0,
        isGuide: true,
      }));

  const photoStrip = photographers.length > 5
    ? featuredPhotographers.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        city: p.city,
        specialtyAr: p.specialtyAr,
        coverImage: p.coverImage,
        yearsExperience: p.yearsExperience,
        startingPrice: p.startingPrice,
        avgRating: p.avgRating,
        reviewsCount: p.reviewsCount,
        isGuide: false,
      }))
    : guideCardsFor('photographers').slice(0, 6).map((c) => ({
        id: c.id,
        displayName: c.type,
        city: c.area,
        specialtyAr: `دليل فيلورا · ${c.style}`,
        coverImage: c.image,
        yearsExperience: 0,
        startingPrice: parseInt((String(c.price).match(/[0-9][0-9,]*/) || ['0'])[0].replace(/,/g, ''), 10) || 0,
        avgRating: 0,
        reviewsCount: 0,
        isGuide: true,
      }));
  const featuredOffers = [
    ...venues
      .filter((v) => v.discountPercent > 0 && v.membershipTier === 'platinum')
      .map((v) => ({
        id: v.id,
        type: 'venue' as const,
        title: v.titleAr,
        subtitle: `${v.city} · ${v.area}`,
        discount: v.discountPercent,
        price: v.pricePerEvent,
        image: v.coverImage,
      })),
    ...photographers
      .filter((p) => p.discountPercent > 0 && p.membershipTier === 'platinum')
      .map((p) => ({
        id: p.id,
        type: 'photographer' as const,
        title: p.displayName,
        subtitle: p.specialtyAr,
        discount: p.discountPercent,
        price: p.startingPrice,
        image: p.coverImage,
      })),
    ...services
      .filter((s) => s.discountPercent > 0 && s.membershipTier === 'platinum')
      .map((s) => ({
        id: s.id,
        type: 'service' as const,
        title: s.titleAr,
        subtitle: s.providerName,
        discount: s.discountPercent,
        price: s.startingPrice,
        image: s.coverImage,
      })),
  ].slice(0, 3);

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Luxury Editorial Hero with Bidirectional Scroll Dissolve & Reassembly */}
      <OccasionChooser onNavigate={onNavigate} />
      <section
        data-w="hero"
        ref={heroRef}
        className="velora-hero-default relative overflow-hidden bg-gradient-to-b from-[#FFFFFF] via-[#FAF7FD] to-[#F3ECF9] border-b border-[#E8DCF3]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <motion.div
            style={
              prefersReduced
                ? undefined
                : {
                    opacity: heroTextOpacity,
                    y: heroTextY,
                    x: heroTextX,
                    scale: heroTextScale,
                    filter: heroTextFilter,
                    willChange: 'transform, opacity, filter',
                  }
            }
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: VELORA_EASE }}
            className="lg:col-span-6 space-y-6"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.05, ease: VELORA_EASE }}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E8DCF3] text-[#5B3278] text-xs font-semibold shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C5A25D]" />
              <span>منصة VÉLORA لتنظيم الأفراح في مصر</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.12, ease: VELORA_EASE }}
              className="font-display text-3xl sm:text-5xl lg:text-[52px] font-bold text-[#24172E] leading-[1.2] text-balance"
            >
              كل تفاصيل فرحتك{' '}
              <span className="text-[#5B3278]">تبدأ من هنا</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: VELORA_EASE }}
              className="text-base sm:text-lg text-[#5E4D6B] leading-relaxed max-w-xl"
            >
              منصة فاخرة تجمع لك أرقى قاعات الأفراح، أشهر المصورين، و14 فئة من خدمات الزفاف مع
              تقويم يوضح التواريخ المحجوزة قبل ما ترسل طلبك، ودعوات إلكترونية تفاعلية بـ 11 تصميمًا مختلفًا.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.26, ease: VELORA_EASE }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onNavigate('find_wedding')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#5B3278] hover:bg-[#482461] text-white text-sm font-semibold shadow-md shadow-[#5B3278]/20 transition-colors"
              >
                <Compass className="w-4 h-4" />
                <span>اعثر على فرحك الآن</span>
                <ArrowLeft className="w-4 h-4" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-[#F3ECF9] text-[#5B3278] border border-[#D8C5EC] text-sm font-semibold transition-colors"
              >
                <Heart className="w-4 h-4" />
                <span>مساحة فرحنا</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onNavigate('invitations')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white hover:bg-[#F3ECF9] text-[#5B3278] border border-[#E8DCF3] text-sm font-semibold transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>صمّم دعوتك</span>
              </motion.button>
            </motion.div>
            <div className="grid grid-cols-4 gap-2 max-w-md" aria-label="أدوات إضافية">
              {[
                { route: 'venues' as VeloraRoute, label: 'القاعات', Icon: Building2 },
                { route: 'photographers' as VeloraRoute, label: 'المصورون', Icon: Camera },
                { route: 'services' as VeloraRoute, label: 'الخدمات', Icon: Sparkles },
                { route: 'invitations' as VeloraRoute, label: 'الدعوات', Icon: ToolMail },
              ].map(({ route, label, Icon }) => (
                <button
                  key={route}
                  data-w="gate"
                  type="button"
                  onClick={() => onNavigate(route)}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-[#E8DCF3] bg-white px-1 py-3 text-[11px] font-semibold text-[#5B3278] hover:bg-[#F3ECF9] transition-colors"
                >
                  <Icon className="w-5 h-5" />
                  <span className="leading-tight text-center">{label}</span>
                </button>
              ))}
            </div>
          </motion.div>

          {/* Editorial Photo Collage with Scroll Fragment & Reassembly */}
          <div className="lg:col-span-6 relative">
            <div className="grid grid-cols-12 gap-3 sm:gap-4 items-end">
              <motion.div
                style={
                  prefersReduced
                    ? undefined
                    : {
                        y: heroPrimaryY,
                        x: heroPrimaryX,
                        rotate: heroPrimaryRotate,
                        opacity: heroImagesOpacity,
                        willChange: 'transform, opacity',
                      }
                }
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.72, delay: 0.14, ease: VELORA_EASE }}
                className="col-span-8 rounded-2xl overflow-hidden border border-[#E8DCF3] shadow-lg shadow-[#5B3278]/10 bg-white"
              >
                <img loading="lazy" decoding="async"
                  src={resolveMediaUrl('/src/assets/images/velora_hero_wedding_1795424759489.jpg')}
                  alt="حفل زفاف فاخر في قصر مضاء"
                  className="w-full h-[270px] sm:h-[360px] object-cover hover:scale-105 transition-transform duration-700"
                />
              </motion.div>
              <motion.div
                style={
                  prefersReduced
                    ? undefined
                    : {
                        y: heroSecondaryY,
                        x: heroSecondaryX,
                        rotate: heroSecondaryRotate,
                        opacity: heroImagesOpacity,
                        willChange: 'transform, opacity',
                      }
                }
                initial={{ opacity: 0, y: 28, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.75, delay: 0.24, ease: VELORA_EASE }}
                className="col-span-4 space-y-3 sm:space-y-4"
              >
                <div className="rounded-2xl overflow-hidden border border-[#E8DCF3] shadow-md bg-white">
                  <img loading="lazy" decoding="async"
                    src={resolveMediaUrl('/src/assets/images/velora_photographer_couple_1795424759634.jpg')}
                    alt="جلسة تصوير عروسين"
                    className="w-full h-[128px] sm:h-[168px] object-cover hover:scale-105 transition-transform duration-700"
                  />
                </div>
                <div className="rounded-2xl overflow-hidden border border-[#E8DCF3] shadow-md bg-white">
                  <img loading="lazy" decoding="async"
                    src={resolveMediaUrl('/src/assets/images/home_invite_card_ar.jpg')}
                    alt="دعوة زفاف فاخرة"
                    className="w-full h-[128px] sm:h-[172px] object-cover hover:scale-105 transition-transform duration-700"
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* 1.5 Quick service buttons */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 -mt-8 relative z-20" data-testid="home-quick">
        <div className="velora-card rounded-3xl p-5 sm:p-6 shadow-lg shadow-[#5B3278]/10">
        <div className="flex items-center justify-center gap-3 mb-4" aria-hidden="true">
          <span className="h-px w-12 bg-gradient-to-l from-[#C5A25D] to-transparent" />
          <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#C5A25D]" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M12 3l2.2 6.8H21l-5.5 4 2.1 6.6L12 16.4 6.4 20.4l2.1-6.6L3 9.8h6.8z" strokeLinejoin="round"/></svg>
          <span className="h-px w-12 bg-gradient-to-r from-[#C5A25D] to-transparent" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {([
            { n: '١', t: 'الدعوات', r: 'invitations' as VeloraRoute, i: <><rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M4 7l8 6 8-6"/></> },
            { n: '٢', t: 'القاعات', r: 'venues' as VeloraRoute, i: <><path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-5a3 3 0 016 0v5"/><path d="M3 20h18"/></> },
            { n: '٣', t: 'المصورين', r: 'photographers' as VeloraRoute, i: <><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" strokeLinejoin="round"/><circle cx="12" cy="13" r="3.5"/></> },
            { n: '٤', t: 'لوكيشنات التصوير', r: 'services' as VeloraRoute, cat: 'session_location', i: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></> },
            { n: '٥', t: 'إيجار العربيات', r: 'services' as VeloraRoute, cat: 'cars', i: <><path d="M3 15l1.6-5a2 2 0 011.9-1.4h11a2 2 0 011.9 1.4L21 15v3H3z" strokeLinejoin="round"/><circle cx="7.5" cy="15.5" r="1.2"/><circle cx="16.5" cy="15.5" r="1.2"/><path d="M3 12h18"/></> },
            { n: '٦', t: 'الميكب', r: 'services' as VeloraRoute, cat: 'makeup', i: <><path d="M10 21v-8h4v8z" strokeLinejoin="round"/><path d="M10.5 13V8l3-5 .5 5v5"/><path d="M17 5l.8 1.7L19.5 7.5 17.8 8.3 17 10l-.8-1.7L14.5 7.5l1.7-.8z"/></> },
          ]).map((b) => (
            <button
              key={b.t}
              type="button"
              dir="rtl"
              onClick={() => {
                if (b.cat) { try { sessionStorage.setItem('velora_services_cat', b.cat); } catch { /* ignore */ } }
                onNavigate(b.r);
              }}
              className="group relative rounded-2xl p-[1.5px] bg-gradient-to-br from-[#C5A25D] via-[#8A5AA8] to-[#5B3278] active:scale-[0.97] transition-transform active:shadow-[0_0_18px_rgba(197,162,93,0.45)]"
            >
              <span className="relative flex flex-col items-center gap-1.5 rounded-[14px] bg-gradient-to-b from-[#2A1740] to-[#140B20] px-3 pt-4 pb-4 min-h-[120px] justify-center">
                <span className="absolute inset-[5px] rounded-[11px] border border-[#C5A25D]/40 pointer-events-none" />
                <span className="absolute top-3 right-4 font-display text-[13px] text-[#C5A25D] leading-none">{b.n}</span>
                <svg viewBox="0 0 24 24" className="w-10 h-10 text-[#E9A8D0] drop-shadow-[0_0_6px_rgba(233,168,208,0.35)]" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{b.i}</svg>
                <span className="flex items-center gap-1 my-0.5"><span className="w-5 h-px bg-[#C5A25D]/60" /><span className="w-1 h-1 rotate-45 bg-[#C5A25D]" /><span className="w-5 h-px bg-[#C5A25D]/60" /></span>
                <span className="font-display text-[17px] font-bold tracking-wide text-[#F4E9F7] leading-snug text-center">{b.t}</span>
              </span>
            </button>
          ))}
        </div>
        </div>
      </section>

      <OccasionChooser onNavigate={onNavigate} light />

      {/* 2.5 Guide entry + real provider count */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-10">
        <div className="velora-card rounded-3xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold text-[#24172E]">دليل فيلورا</div>
              <p className="text-xs text-[#5E4D6B] mt-1 leading-relaxed">
                كروت مختارة لكل قسم: النوع، المنطقة، الستايل، السعة، ونطاق سعر تقريبي.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F3ECF9] px-3 py-2 text-xs font-bold text-[#5B3278] tabular-nums">
                {providerTotal} مقدم خدمة مسجل
              </span>
              <button
                type="button"
                onClick={() => openGuide('hair')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#5B3278] hover:bg-[#24172E] text-white text-xs font-bold px-4 py-2.5 transition-colors"
              >
                افتح الدليل
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {GUIDE_CATEGORIES.slice(0, 8).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => openGuide(c.id)}
                className="rounded-xl border border-[#E8DCF3] bg-white px-3 py-2.5 text-xs font-bold text-[#24172E] hover:border-[#C5A25D] transition-colors"
              >
                دليل {c.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Venues Showcase */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#7A4C9E] mb-1">قاعات الأفراح المختارة</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#24172E]">
              أرقى القاعات والحدائق
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('venues')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5B3278] hover:text-[#482461]"
          >
            <span>عرض كل القاعات</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <CinematicStaggerGrid className="flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-3 -mx-4 px-4 md:mx-0 md:px-0">
          {hallStrip.map((venue, idx) => (
            <CinematicStaggerItem key={venue.id} scatterIndex={idx} className="h-full shrink-0 w-[78%] snap-start md:w-auto">
              <article className="velora-card h-full rounded-2xl overflow-hidden flex flex-col hover:border-[#C9B0E3] transition-colors group">
                <div className="relative h-44 md:h-56 overflow-hidden">
                  <img loading="lazy" decoding="async"
                    src={resolveMediaUrl(venue.coverImage)}
                    alt={venue.titleAr}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {venue.discountPercent > 0 && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#5B3278] text-white text-xs font-semibold">
                      خصم {venue.discountPercent}%
                    </span>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#6B5A78]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#5B3278]" />
                        {venue.city} · {venue.area}
                      </span>
                      {venue.reviewsCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#5B3278] font-semibold">
                        <Star className="w-3.5 h-3.5 fill-[#C5A25D] text-[#C5A25D]" />
                        {venue.avgRating}
                      </span>
                      ) : <span />}
                    </div>
                    <h3 className="text-lg font-bold text-[#24172E]">{venue.titleAr}</h3>
                    <p className="text-sm text-[#5E4D6B] line-clamp-2">{venue.subtitleAr}</p>
                  </div>
                  <div className="pt-3 border-t border-[#F0E7F8] flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-[#7A6A88] block">تبدأ من</span>
                      <span className="text-sm font-bold text-[#5B3278] tabular-nums">
                        {formatEgp(venue.pricePerEvent)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => (venue.isGuide ? openGuide('halls') : onSelectVenue(venue.id))}
                      className="px-4 py-2 rounded-lg bg-[#F3ECF9] hover:bg-[#5B3278] text-[#5B3278] hover:text-white text-xs font-semibold transition-colors"
                    >
                      التفاصيل والحجز
                    </button>
                  </div>
                </div>
              </article>
            </CinematicStaggerItem>
          ))}
        </CinematicStaggerGrid>
      </CinematicSection>

      {/* 4. Photographers Showcase */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#7A4C9E] mb-1">عدسات استثنائية ليوم العمر</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#24172E]">
              مصورون محترفون
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('photographers')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5B3278] hover:text-[#482461]"
          >
            <span>استكشف المصورين</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <CinematicStaggerGrid className="flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-3 -mx-4 px-4 md:mx-0 md:px-0">
          {photoStrip.map((p, idx) => (
            <CinematicStaggerItem key={p.id} scatterIndex={idx} className="h-full shrink-0 w-[78%] snap-start md:w-auto">
              <article className="velora-card h-full rounded-2xl overflow-hidden flex flex-col hover:border-[#C9B0E3] transition-colors group">
                <div className="relative h-44 md:h-52 overflow-hidden">
                  {isGenericVenueCover(p.coverImage) ? (
                    <ProviderCoverPlaceholder className="w-full h-full" />
                  ) : (
                  <img loading="lazy" decoding="async"
                    src={resolveMediaUrl(p.coverImage)}
                    alt={p.displayName}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#6B5A78]">
                      <span>{p.yearsExperience > 0 ? `${p.city} · خبرة ${p.yearsExperience} سنوات` : p.city}</span>
                      {p.reviewsCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#5B3278] font-semibold">
                        <Star className="w-3.5 h-3.5 fill-[#C5A25D] text-[#C5A25D]" />
                        {p.avgRating}
                      </span>
                      ) : <span />}
                    </div>
                    <h3 className="text-lg font-bold text-[#24172E]">{p.displayName}</h3>
                    <p className="text-sm text-[#5E4D6B]">{p.specialtyAr}</p>
                  </div>
                  <div className="pt-3 border-t border-[#F0E7F8] flex items-center justify-between">
                    <span className="text-sm font-bold text-[#5B3278] tabular-nums">
                      من {formatEgp(p.startingPrice)}
                    </span>
                    <button
                      type="button"
                      onClick={() => (p.isGuide ? openGuide('photographers') : onSelectPhotographer(p.id))}
                      className="px-4 py-2 rounded-lg bg-[#F3ECF9] hover:bg-[#5B3278] text-[#5B3278] hover:text-white text-xs font-semibold transition-colors"
                    >
                      عرض البورتفوليو
                    </button>
                  </div>
                </div>
              </article>
            </CinematicStaggerItem>
          ))}
        </CinematicStaggerGrid>
      </CinematicSection>

      {/* 3.5 Services Showcase */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#7A4C9E] mb-1">كوش وتجهيزات وخدمات</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#24172E]">
              خدمات لفرح متكامل
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#5B3278] hover:text-[#482461]"
          >
            <span>تصفح كل الخدمات</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="flex md:grid md:grid-cols-3 gap-4 md:gap-6 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-3 -mx-4 px-4 md:mx-0 md:px-0">
          {services.slice(0, 3).map((srv) => (
            <article
              key={srv.id}
              className="velora-card shrink-0 w-[78%] snap-start md:w-auto rounded-2xl overflow-hidden flex flex-col hover:border-[#C9B0E3] transition-colors group"
            >
              <div className="relative h-44 md:h-52 overflow-hidden">
                <img
                  src={resolveMediaUrl(srv.coverImage)}
                  alt={srv.titleAr}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                {srv.discountPercent > 0 && (
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#5B3278] text-white text-xs font-semibold">
                    خصم {srv.discountPercent}%
                  </span>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs text-[#6B5A78] inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#5B3278]" />
                    {srv.city} · {srv.area}
                  </div>
                  <h3 className="text-lg font-bold text-[#24172E]">{srv.titleAr}</h3>
                </div>
                <div className="pt-3 border-t border-[#F0E7F8] flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-[#7A6A88] block">تبدأ من</span>
                    <span className="text-sm font-bold text-[#5B3278] tabular-nums">{formatEgp(srv.startingPrice)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('services')}
                    className="px-4 py-2 rounded-lg bg-[#F3ECF9] hover:bg-[#5B3278] text-[#5B3278] hover:text-white text-xs font-semibold transition-colors"
                  >
                    التفاصيل
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </CinematicSection>

      {/* 1.8 Couple Spaces Showcase (Home-Exclusive Entry Points) */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="velora-card rounded-3xl p-6 sm:p-7 bg-gradient-to-l from-white to-[#F7F1FC] flex flex-col justify-between gap-4 border border-[#E2D2F2]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3278]">
                <Compass className="w-4 h-4 text-[#C5A25D]" />
                <span>أداة ترشيح ذكية لحفل الزفاف</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#24172E]">اعثر على فرحك</h2>
              <p className="text-xs sm:text-sm text-[#5E4D6B] leading-relaxed">
                أدخل المحافظة، تاريخ الفرح، الميزانية، عدد المدعوين، ونوع الفرح — ليجهز لك VÉLORA باقات متكاملة
                من القاعات والمصورين والخدمات المتاحة في نفس يوم فرحك.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE0F6]">
              <span className="text-[11px] font-semibold text-[#6B5A78]">
                ترشيح فوري حسب التوافر الفعلي والميزانية
              </span>
              <button
                type="button"
                onClick={() => onNavigate('find_wedding')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#5B3278] hover:bg-[#482461] text-white text-xs font-bold transition-colors"
              >
                <span>ابدأ البحث الآن</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="velora-card rounded-3xl p-6 sm:p-7 bg-gradient-to-l from-white to-[#FAF7FD] flex flex-col justify-between gap-4 border border-[#E8DCF3]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B3278]">
                <Heart className="w-4 h-4 text-[#C5A25D]" />
                <span>مساحة خاصة لكل عريس وعروسة</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#24172E]">مساحة فرحنا</h2>
              <p className="text-xs sm:text-sm text-[#5E4D6B] leading-relaxed">
                تابع ميزانية الفرح والمصروف والمتبقي، قائمة التجهيزات الكاملة، مقارنة 3 قاعات أو مصورين،
                جدول الاتفاقات والمهام، وترشيحات ذكية لميزانيتك.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE0F6]">
              <span className="text-[11px] font-semibold text-[#6B5A78]">
                تخطيط منظم · مقارنة أسعار · مهام وحجوزات
              </span>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F3ECF9] hover:bg-[#5B3278] text-[#5B3278] hover:text-white border border-[#DFCEF0] text-xs font-bold transition-colors"
              >
                <span>افتح مساحة فرحنا</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </CinematicSection>

      {/* 2. Platform Value Pillars */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6">
        <CinematicStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <CinematicStaggerItem scatterIndex={0} className="velora-card rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#24172E]">حجز ذكي بتواريخ واضحة</h2>
            <p className="text-sm text-[#5E4D6B] leading-relaxed">
              اعرف فورًا هل القاعة أو المصور متاح أو محجوز في تاريخ فرحك قبل إرسال طلبك، ومنع الحجز المزدوج آليًا متاح
              في باقة النمو الملكي والشريك البلاتيني.
            </p>
          </CinematicStaggerItem>
          <CinematicStaggerItem scatterIndex={1} className="velora-card rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#24172E]">اعتماد مزدوج وموثوق</h2>
            <p className="text-sm text-[#5E4D6B] leading-relaxed">
              لا يتم تأكيد أي حجز نهائيًا إلا بموافقة مقدم الخدمة واعتماد إدارة VÉLORA مع إشعارات فورية في كل خطوة.
            </p>
          </CinematicStaggerItem>
          <CinematicStaggerItem scatterIndex={2} className="velora-card rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F3ECF9] text-[#5B3278] flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#24172E]">دعوات إلكترونية برونق خاص</h2>
            <p className="text-sm text-[#5E4D6B] leading-relaxed">
              شارك رابط دعوتك مباشرة مع ضيوفك ليؤكدوا الحضور ويرسلوا التهاني دون الحاجة لتسجيل حساب، مع عداد تنازلي حي.
            </p>
          </CinematicStaggerItem>
        </CinematicStaggerGrid>
      </CinematicSection>

      {platinumBanners.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6" data-testid="platinum-banner">
          <p className="text-xs font-semibold text-[#B3122A] mb-2">شركاء VÉLORA البلاتينيون</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {platinumBanners.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => (b.kind === 'venue' ? onNavigate('venues') : onNavigate('photographers'))}
                className="relative h-36 rounded-2xl overflow-hidden text-right border-2 border-[#B3122A]"
              >
                <img loading="lazy" decoding="async" src={resolveMediaUrl(b.img)} alt={b.title} className="absolute inset-0 w-full h-full object-cover" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                <span className="absolute bottom-3 right-4 left-4 text-white">
                  <span className="block font-display text-lg font-bold">{b.title}</span>
                  <span className="block text-xs opacity-90">{b.sub} · شريك بلاتيني</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 6. Featured Ivory Roses Live Invitation Card + Spotlight & Offers */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <CinematicStaggerItem scatterIndex={0} liftOnHover={false} className="lg:col-span-6">
            <div className="rounded-3xl bg-[#5B3278] text-white p-7 sm:p-10 flex flex-col justify-between space-y-6 shadow-xl shadow-[#5B3278]/15">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-medium text-[#F5E6C8]">
                  <Heart className="w-3.5 h-3.5" />
                  <span>الدعوات الإلكترونية الفاخرة</span>
                </span>
                <h2 className="font-display text-2xl sm:text-4xl font-bold leading-snug">
                  صمّم دعوتك الإلكترونية في دقائق وشاركها برابط خاص
                </h2>
                <p className="text-sm sm:text-base text-[#EAE0F6] leading-relaxed">
                  اختر من بين 11 تصميمًا مختلفًا (ملكي، فاخر، رومانسي بالورود العاجية، كلاسيكي، عصري، أزرق مائي، بسيط وأنيق، وغيرها)
                  مع عداد تنازلي حي، خريطة القاعة، وتأكيد حضور فوري للضيوف بدون أي تسجيل.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('invitations')}
                  className="px-5 py-3 rounded-xl bg-white text-[#5B3278] hover:bg-[#F3ECF9] text-sm font-bold transition-colors"
                >
                  إنشاء دعوتك الآن
                </button>
                <button
                  type="button"
                  onClick={onOpenSampleInvitation}
                  className="px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-sm font-semibold transition-colors"
                >
                  معاينة دعوة الظرف الحية
                </button>
              </div>
            </div>
          </CinematicStaggerItem>

          {/* Live Rendered Ivory-Roses Wedding Invitation Preview */}
          <CinematicStaggerItem scatterIndex={2} className="lg:col-span-6">
            <div className="rounded-[32px] p-4 sm:p-6 bg-[#0B2418] border border-[#234532] shadow-2xl space-y-3">
              <div className="flex items-center justify-between px-1 text-[11px] text-[#EAD4A0]">
                <span className="font-semibold">معاينة حية · تصميم بريميوم: إكليل أخضر</span>
                <button
                  type="button"
                  onClick={() => onNavigate('invitations')}
                  className="underline hover:text-white transition-colors"
                >
                  تخصيص الكارت
                </button>
              </div>
              <WhenNear minHeight={360}><Suspense fallback={<div style={{ minHeight: 360 }} />}>
<InvitationCardRenderer
                invitation={{
                  designId: 'sagewreath',
                  groomName: 'محمد',
                  brideName: 'منه',
                  weddingDate: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
                  weddingTime: '19:25',
                  venueName: 'قصر الأوركيد الملكي — التجمع الخامس',
                  mapUrl: 'https://maps.google.com/?q=30.0255,31.4847',
                  invitationText: 'يسعدنا حضوركم ومشاركتكم أجمل لحظاتنا',
                  couplePhoto: '',
                }}
              />
</Suspense></WhenNear>
            </div>
          </CinematicStaggerItem>
        </div>

        {featuredOffers.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-[#24172E]">أبرز العروض والخصومات</h2>
            <span className="text-xs font-semibold text-[#5B3278]">عروض معتمدة</span>
          </div>
          <CinematicStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {featuredOffers.map((offer, idx) => (
              <CinematicStaggerItem key={offer.id} scatterIndex={idx}>
                <div className="velora-card rounded-2xl p-3.5 flex items-center gap-4">
                  <img loading="lazy" decoding="async"
                    src={resolveMediaUrl(offer.image)}
                    alt={offer.title}
                    className="w-20 h-20 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded bg-[#F3ECF9] text-[#5B3278] text-[11px] font-bold">
                        خصم {offer.discount}%
                      </span>
                      <span className="text-xs text-[#6B5A78] truncate">{offer.subtitle}</span>
                    </div>
                    <h3 className="text-sm font-bold text-[#24172E] truncate">{offer.title}</h3>
                    <p className="text-xs text-[#5B3278] font-semibold mt-1 tabular-nums">
                      {formatEgp(offer.price)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (offer.type === 'venue') onSelectVenue(offer.id);
                      else if (offer.type === 'photographer') onSelectPhotographer(offer.id);
                      else onNavigate('services');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[#E8DCF3] hover:bg-[#F3ECF9] text-xs font-semibold text-[#5B3278] shrink-0"
                  >
                    عرض
                  </button>
                </div>
              </CinematicStaggerItem>
            ))}
          </CinematicStaggerGrid>
        </div>
        )}
      </CinematicSection>

      {/* 7. How VÉLORA Works */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#24172E]">
            كيف تعمل منصة VÉLORA؟
          </h2>
          <p className="text-sm text-[#5E4D6B]">
            أربع خطوات واضحة من اختيار القاعة حتى إرسال الدعوة واستقبال الضيوف
          </p>
        </div>
        <CinematicStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { step: '01', title: 'استكشف وقارن', desc: 'تصفح القاعات والمصورين والخدمات وافحص التواريخ المتاحة فورًا.' },
            { step: '02', title: 'احجز بأمان', desc: 'أرسل طلب حجزك ليتم فحص التاريخ ومنع أي تداخل مع حجوزات أخرى.' },
            { step: '03', title: 'تأكيد مزدوج', desc: 'توافق الجهة المقدمة للخدمة ثم الإدارة ليصبح حجزك مؤكدًا رسميًا.' },
            { step: '04', title: 'صمّم وشارك دعوتك', desc: 'أنشئ بطاقة دعوة خاصة وشارك رابطها للضيوف لتأكيد الحضور والتهاني.' },
          ].map((item, idx) => (
            <CinematicStaggerItem key={item.step} scatterIndex={idx}>
              <div className="velora-card h-full rounded-2xl p-5 space-y-2">
                <span className="inline-block font-mono text-xs font-bold text-[#C5A25D]">
                  STEP {item.step}
                </span>
                <h3 className="text-base font-bold text-[#24172E]">{item.title}</h3>
                <p className="text-xs text-[#5E4D6B] leading-relaxed">{item.desc}</p>
              </div>
            </CinematicStaggerItem>
          ))}
        </CinematicStaggerGrid>
      </CinematicSection>

      {/* tips corner */}
      <WeddingTipsCorner />

      {/* 8. Provider Onboarding Callout */}
      <CinematicSection className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="velora-card rounded-3xl p-6 sm:p-10 bg-gradient-to-l from-[#FFFFFF] to-[#F3ECF9] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B3278]">
              <CheckCircle2 className="w-4 h-4" />
              <span>لأصحاب القاعات والمصورين ومقدمي خدمات الزفاف</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#24172E]">
              انضم إلى شبكة VÉLORA واستقبل حجوزات منظمة
            </h2>
            <p className="text-sm text-[#5E4D6B]">
              أنشئ حسابك، ارفع صور وألبومات أعمالك وعروضك، واستقبل طلبات العملاء بعد اعتماد الإدارة.
            </p>
          </div>
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onNavigate('auth')}
            className="px-6 py-3.5 rounded-xl bg-[#5B3278] hover:bg-[#482461] text-white text-sm font-semibold shrink-0 transition-colors"
          >
            سجّل كمقدم خدمة
          </motion.button>
        </div>
      </CinematicSection>

      {/* 9. Complete Footer */}
      <footer className="border-t border-[#E8DCF3] bg-white pt-10 pb-20 lg:pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <VeloraBrandMark size="sm" />
            <p className="text-xs text-[#5E4D6B] leading-relaxed">
              منصة VÉLORA المتكاملة لتنظيم حفلات الزفاف، القاعات، التصوير، تجهيزات الفرح، والدعوات الإلكترونية الفاخرة.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#24172E]">أقسام المنصة</h3>
            <ul className="space-y-1.5 text-xs text-[#5E4D6B]">
              <li><button type="button" onClick={() => onNavigate('venues')} className="hover:text-[#5B3278]">قاعات الأفراح</button></li>
              <li><button type="button" onClick={() => onNavigate('photographers')} className="hover:text-[#5B3278]">المصورون</button></li>
              <li><button type="button" onClick={() => onNavigate('services')} className="hover:text-[#5B3278]">الخدمات والتجهيزات</button></li>
              <li><button type="button" onClick={() => onNavigate('invitations')} className="hover:text-[#5B3278]">الدعوات الإلكترونية</button></li>
              <li><button type="button" onClick={() => onNavigate('find_wedding')} className="hover:text-[#5B3278]">اعثر على فرحك</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#24172E]">الحساب والحجوزات</h3>
            <ul className="space-y-1.5 text-xs text-[#5E4D6B]">
              <li><button type="button" onClick={() => onNavigate('workspace')} className="hover:text-[#5B3278]">مساحة فرحنا</button></li>
              <li><button type="button" onClick={() => onNavigate('bookings')} className="hover:text-[#5B3278]">متابعة حجوزاتي</button></li>
              <li><button type="button" onClick={() => onNavigate('packages')} className="hover:text-[#5B3278]">الباقات والاشتراكات</button></li>
              <li><button type="button" onClick={() => onNavigate('auth')} className="hover:text-[#5B3278]">تسجيل الدخول / حساب جديد</button></li>
              <li><button type="button" onClick={onOpenSampleInvitation} className="hover:text-[#5B3278]">نموذج دعوة مباشرة</button></li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#24172E]">الباقات</h3>
            <p className="text-xs text-[#5E4D6B]">
              اختيار باقات الاشتراك للقاعات والمصورين والعروسين.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => onNavigate('packages')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#5B3278] text-white text-xs font-semibold hover:bg-[#482461] transition-colors shadow-xs"
              >
                <Crown className="w-3.5 h-3.5 text-[#F5E6C8]" />
                <span>الباقات والاشتراكات</span>
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-8 pt-5 border-t border-[#F0E7F8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#7C678D]">
          <span>© {new Date().getFullYear()} VÉLORA — جميع الحقوق محفوظة</span>
          <span>كل تفاصيل فرحتك تبدأ من هنا</span>
        </div>
      </footer>
    </div>
  );
};
