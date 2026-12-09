import React from 'react';
import {
  Bell,
  BookOpen,
  CalendarCheck2,
  Gem,
  Heart,
  Home,
  Mail,
  LogIn,
  ShieldCheck,
  Settings,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { UserProfile } from '../types/velora';
import { getOccasion } from '../utils/occasion';
import { resolveMediaUrl } from '../utils/veloraAssets';
import { VeloraBrandMark } from './VeloraBrandMark';
import { AdminAvatarRing, AvatarRing, PLAN_FRAME, useMySubscription } from './TierFrame';

export type VeloraRoute =
  | 'home'
  | 'find_wedding'
  | 'workspace'
  | 'packages'
  | 'guide'
  | 'venues'
  | 'venue_detail'
  | 'photographers'
  | 'photographer_detail'
  | 'services'
  | 'wedding'
  | 'engagement'
  | 'support'
  | 'invitations'
  | 'bookings'
  | 'quotes'
  | 'profile'
  | 'auth'
  | 'admin'
  | 'not_found';

interface VeloraHeaderProps {
  route: VeloraRoute;
  onNavigate: (route: VeloraRoute) => void;
  user: UserProfile | null;
  unreadNotificationsCount: number;
  onOpenNotifications: () => void;
}

const NAV_ITEMS: Array<{
  id: VeloraRoute;
  label: string;
  mobileShow?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'الرئيسية', mobileShow: true, icon: Home },
  { id: 'wedding', label: 'تجهيزات الفرح', mobileShow: true, icon: Heart },
  { id: 'engagement', label: 'تجهيزات الخطوبة', mobileShow: true, icon: Gem },
  { id: 'guide', label: 'الدليل', mobileShow: false, icon: BookOpen },
  { id: 'bookings', label: 'حجوزاتي', mobileShow: true, icon: CalendarCheck2 },
  { id: 'profile', label: 'الإعدادات', mobileShow: true, icon: Settings },
];

export const VeloraHeader: React.FC<VeloraHeaderProps> = ({
  route,
  onNavigate,
  user,
  unreadNotificationsCount,
  onOpenNotifications,
}) => {
  const mySub = useMySubscription(user?.id);
  // Bottom nav: slides away on scroll down, back on scroll up / near top / near bottom / route change.
  const [navHidden, setNavHidden] = React.useState(false);
  React.useEffect(() => {
    let last = window.scrollY;
    let ticking = false;
    const run = () => {
      ticking = false;
      const y = window.scrollY;
      const dy = y - last;
      const nearBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 48;
      if (y < 60 || nearBottom || dy < -6) setNavHidden(false);
      else if (dy > 8) setNavHidden(true);
      if (Math.abs(dy) > 6) last = y;
    };
    const onScroll = () => { if (!ticking) { ticking = true; window.requestAnimationFrame(run); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  React.useEffect(() => { setNavHidden(false); }, [route]);
  const isActive = (id: VeloraRoute) => {
    if (route === id) return true;
    if (id === 'wedding' && (route === 'venues' || route === 'venue_detail' || route === 'invitations')) return true;
    if (route === 'services' || route === 'photographers' || route === 'photographer_detail') {
      return id === (getOccasion() || 'wedding');
    }
    return false;
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full velora-glass">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Logo */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onNavigate('home')}
            className="shrink-0 focus:outline-none"
            aria-label="العودة إلى الرئيسية VÉLORA"
          >
            <VeloraBrandMark size="sm" />
          </motion.button>
          {user && (<motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => onNavigate('workspace')}
            data-testid="header-workspace"
            className={`shrink-0 inline-flex items-center gap-1 h-8 px-2 rounded-full border text-[10.5px] font-bold transition-colors ${
              route === 'workspace' ? 'border-[#5B3278] bg-[#F3ECF9] text-[#5B3278]' : 'border-[#E8DCF3] bg-white text-[#5B3278] hover:bg-[#F3ECF9]'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            <span>مساحة فرحنا</span>
          </motion.button>)}

          {/* Desktop Navigation — Sleek single-line links with sliding spring indicator */}
          <nav className="hidden lg:flex items-center gap-0.5" aria-label="التنقل الرئيسي">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => onNavigate(item.id)}
                  className={`relative px-2.5 xl:px-3 py-2 rounded-lg text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'text-[#5B3278] font-semibold' : 'text-[#5E4D6B] hover:text-[#24172E]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="velora-desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[#F3ECF9] border border-[#E2D2F2] -z-10"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Actions (RTL left) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {user && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={onOpenNotifications}
                className="relative h-10 w-10 rounded-lg border border-[#E8DCF3] bg-white text-[#5B3278] hover:bg-[#F3ECF9] flex items-center justify-center transition-colors"
                aria-label="الإشعارات"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#5B3278] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </motion.button>
            )}

            {user?.role === 'admin' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('admin')}
                className={`hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  route === 'admin'
                    ? 'bg-[#5B3278] text-white border-[#5B3278]'
                    : 'bg-[#F3ECF9] text-[#5B3278] border-[#DFCEF0] hover:bg-[#EAE0F6]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>الإدارة</span>
              </motion.button>
            )}

            {user ? null : (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => onNavigate('auth')}
                className="inline-flex items-center gap-1 h-10 px-2 sm:px-3 rounded-lg border border-[#E8DCF3] bg-white text-[#5B3278] hover:bg-[#F3ECF9] text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </motion.button>
            )}

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onNavigate('invitations')}
              className={`hidden min-[400px]:inline-flex items-center gap-1.5 h-10 px-2.5 sm:px-3.5 rounded-lg bg-[#5B3278] hover:bg-[#482461] text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-sm shadow-[#5B3278]/20`}
            >
              <Mail className="w-3.5 h-3.5 min-[400px]:hidden sm:block" />
              <span className="hidden min-[400px]:inline">إنشاء دعوتك</span>
            </motion.button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation — Compact height, 44px touch targets with sliding spring indicator */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 velora-glass border-t border-[#E8DCF3] px-2 py-1"
        style={{ transform: navHidden ? 'translateY(105%)' : 'translateY(0)', transition: 'transform .25s ease', willChange: 'transform' }}
        aria-label="التنقل السفلي"
      >
        <div className="grid grid-cols-5 gap-0.5 max-w-lg mx-auto">
          {NAV_ITEMS.filter((item) => item.mobileShow !== false).map((item) => {
            const Icon = item.icon;
            const active = isActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                data-tour={`nav-${item.id}`}
                  onClick={() => onNavigate(item.id)}
                className={`relative min-h-[44px] flex flex-col items-center justify-center rounded-lg text-[10px] font-medium transition-colors ${
                  active ? 'text-[#5B3278] font-semibold' : 'text-[#6D5B7B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="velora-mobile-nav-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-lg bg-[#F3ECF9] -z-10"
                  />
                )}
                <Icon className="w-4 h-4 mb-0.5 relative z-10" />
                <span className="text-center leading-tight max-w-full px-0.5 relative z-10 text-[9.5px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
