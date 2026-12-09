import { ScrollFade } from './components/ScrollFade';
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
const AdminDashboardView = lazy(() => import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })));
const AuthAndProfileView = lazy(() => import('./components/AuthAndProfileView').then((m) => ({ default: m.AuthAndProfileView })));
const BookingsView = lazy(() => import('./components/BookingsView').then((m) => ({ default: m.BookingsView })));
import {
  CinematicPageTransition,
  ScrollProgressRibbon,
} from './components/CinematicMotion';
import { CoupleWorkspaceView, type WorkspaceTab } from './components/CoupleWorkspaceView';
import { FallingPetalsOverlay } from './components/FallingPetalsOverlay';
const FindWeddingView = lazy(() => import('./components/FindWeddingView').then((m) => ({ default: m.FindWeddingView })));
import { HomeView } from './components/HomeView';
import { ReferralWelcomeModal } from './components/ReferralWelcomeModal';
import { PhoneRequiredModal } from './components/PhoneRequiredModal';
import { welcomeSeen } from './utils/referral';
const InvitationsView = lazy(() => import('./components/InvitationsView').then((m) => ({ default: m.InvitationsView })));
import { NotFoundView } from './components/NotFoundView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
const QuotesView = lazy(() => import('./components/QuotesView').then((m) => ({ default: m.QuotesView })));
const PackagesView = lazy(() => import('./components/PackagesView').then((m) => ({ default: m.PackagesView })));
const GuideView = lazy(() => import('./components/GuideView').then((m) => ({ default: m.GuideView })));
const PhotographerDetailView = lazy(() => import('./components/PhotographerDetailView').then((m) => ({ default: m.PhotographerDetailView })));
const PhotographersView = lazy(() => import('./components/PhotographersView').then((m) => ({ default: m.PhotographersView })));
const ServicesView = lazy(() => import('./components/ServicesView').then((m) => ({ default: m.ServicesView })));
const StandaloneInvitationView = lazy(() => import('./components/StandaloneInvitationView').then((m) => ({ default: m.StandaloneInvitationView })));
import { VeloraCinematicSplash } from './components/VeloraCinematicSplash';
import { clearOccasion } from './utils/occasion';
import { WeddingList } from './components/WeddingList';
import { SupportChatView, SupportFab, useClientSupportUnread, usePremiumClient } from './components/SupportChat';
import { OccasionHub } from './components/JourneyHero';
import { VeloraHeader, type VeloraRoute } from './components/VeloraHeader';
import { GuideTeaser } from './components/GuideTeaser';
import { setAuthState } from './utils/authGate';
import { GuideTour, shouldShowTour, GuestWelcomeCard } from './components/OnboardingTour';
const VenueDetailView = lazy(() => import('./components/VenueDetailView').then((m) => ({ default: m.VenueDetailView })));
const VenuesView = lazy(() => import('./components/VenuesView').then((m) => ({ default: m.VenuesView })));
import { SiteMusicButton } from './components/SiteMusicButton';
import { OfflineIndicator } from './hooks/usePWAInstall';
import type {
  BookingRecord,
  CoupleWorkspaceRecord,
  CustomerRequestRecord,
  ElectronicInvitationRecord,
  FavoriteRecord,
  FindWeddingInput,
  NotificationRecord,
  PhotographerRecord,
  ServiceRecord,
  TargetEntityType,
  UserProfile,
  UserRole,
  VenueRecord,
  WeddingMatchPackage,
} from './types/velora';
import { ProviderTrialEndingPopup } from './components/ProviderTrialEndingPopup';
import { apiFetch, setClientAuthToken } from './utils/api';
import { watchProfile } from './utils/clientApi';
import { signOutFirebase } from './utils/firebase';
import {
  computeEffectivePrice,
  createDefaultCoupleWorkspace,
} from './utils/veloraLogic';

function getInviteSlugFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('invite');
  return slug && slug.trim() ? slug.trim() : null;
}

const ROUTE_PATHS: Partial<Record<VeloraRoute, string>> = {
  home: '/',
  find_wedding: '/find-your-wedding',
  workspace: '/workspace',
  packages: '/packages',
  guide: '/guide',
  venues: '/venues',
  photographers: '/photographers',
  services: '/services',
  wedding: '/wedding',
  engagement: '/engagement',
  support: '/support',
  invitations: '/invitations',
  bookings: '/bookings',
  quotes: '/quotes',
  profile: '/profile',
  auth: '/login',
  admin: '/admin',
};

const ROUTE_TITLES: Record<VeloraRoute, string> = {
  home: 'VÉLORA — كل تفاصيل فرحتك تبدأ من هنا',
  find_wedding: 'اعثر على فرحك | VÉLORA',
  workspace: 'مساحة فرحنا | VÉLORA',
  packages: 'الباقات | VÉLORA',
  guide: 'الدليل | VÉLORA',
  venues: 'القاعات | VÉLORA',
  venue_detail: 'تفاصيل القاعة | VÉLORA',
  photographers: 'المصورون | VÉLORA',
  photographer_detail: 'تفاصيل المصور | VÉLORA',
  services: 'الخدمات | VÉLORA',
  wedding: 'تجهيزات الفرح | VÉLORA',
  engagement: 'تجهيزات الخطوبة | VÉLORA',
  support: 'دعم VÉLORA',
  invitations: 'الدعوات الإلكترونية | VÉLORA',
  bookings: 'حجوزاتي | VÉLORA',
  quotes: 'طلبات الأسعار | VÉLORA',
  profile: 'حسابي | VÉLORA',
  auth: 'تسجيل الدخول | VÉLORA',
  admin: 'لوحة الإدارة | VÉLORA',
  not_found: 'الصفحة غير موجودة | VÉLORA',
};

function pathForRoute(route: VeloraRoute, venueId: string, photographerId: string): string {
  if (route === 'venue_detail') return venueId ? `/venues/${encodeURIComponent(venueId)}` : '/venues';
  if (route === 'photographer_detail')
    return photographerId ? `/photographers/${encodeURIComponent(photographerId)}` : '/photographers';
  if (route === 'not_found') return window.location.pathname;
  return ROUTE_PATHS[route] || '/';
}

function parsePath(pathname: string): { route: VeloraRoute; venueId: string; photographerId: string; guideCategory: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  const guideCategory = parts[0] === 'guide' && parts[1] ? decodeURIComponent(parts[1]) : '';
  if (parts[0] === 'v' && parts[1])
    return { route: 'venue_detail', venueId: decodeURIComponent(parts[1]), photographerId: '', guideCategory };
  if (parts[0] === 'p' && parts[1])
    return { route: 'photographer_detail', venueId: '', photographerId: decodeURIComponent(parts[1]), guideCategory };
  if (parts[0] === 'venues' && parts[1])
    return { route: 'venue_detail', venueId: decodeURIComponent(parts[1]), photographerId: '', guideCategory };
  if (parts[0] === 'photographers' && parts[1])
    return { route: 'photographer_detail', venueId: '', photographerId: decodeURIComponent(parts[1]), guideCategory };
  if (parts[0] === 'guide') return { route: 'guide', venueId: '', photographerId: '', guideCategory };
  const hit = (Object.keys(ROUTE_PATHS) as VeloraRoute[]).find((r) => ROUTE_PATHS[r] === clean);
  if (hit) return { route: hit, venueId: '', photographerId: '', guideCategory };
  return { route: 'not_found', venueId: '', photographerId: '', guideCategory };
}

export default function App() {
  // External shared guest link (?invite=<slug>) — guests CANNOT navigate back to the platform
  const [guestInviteSlug, setGuestInviteSlug] = useState<string | null>(() => getInviteSlugFromUrl());
  // Internal host preview from Studio / Home — lets the host close the envelope preview back to app
  const [internalPreviewSlug, setInternalPreviewSlug] = useState<string | null>(null);
  const initialPath = typeof window !== 'undefined' ? parsePath(window.location.pathname) : null;
  const [route, setRoute] = useState<VeloraRoute>(initialPath?.route || 'home');
  const [preferredRegisterRole, setPreferredRegisterRole] = useState<UserRole | null>(null);
  const [selectedVenueId, setSelectedVenueId] = useState<string>(initialPath?.venueId || '');
  const [selectedPhotographerId, setSelectedPhotographerId] = useState<string>(initialPath?.photographerId || '');
  const [guideCategory, setGuideCategory] = useState<string>(initialPath?.guideCategory || '');

  const [user, setUser] = useState<UserProfile | null>(null);
  const [refWelcomeUid, setRefWelcomeUid] = useState<string | null>(null);
  const [phoneLater, setPhoneLater] = useState(false);
  const supportPremium = usePremiumClient(user);
  const supportUnread = useClientSupportUnread(supportPremium ? user?.id : undefined);
  // True until the saved session has been checked, so a returning user never sees a login screen flash.
  const [authPending, setAuthPending] = useState(true);
  const [venues, setVenues] = useState<VenueRecord[]>([]);
  const [photographers, setPhotographers] = useState<PhotographerRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [requests, setRequests] = useState<CustomerRequestRecord[]>([]);
  const [invitations, setInvitations] = useState<ElectronicInvitationRecord[]>([]);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [favorites, setFavorites] = useState<FavoriteRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [workspace, setWorkspace] = useState<CoupleWorkspaceRecord>(() =>
    createDefaultCoupleWorkspace('guest')
  );
  const [weddings, setWeddings] = useState<CoupleWorkspaceRecord[]>([]);
  const [activeWeddingId, setActiveWeddingId] = useState<string>(() => {
    try { return localStorage.getItem('velora_active_wedding') || ''; } catch { return ''; }
  });
  const [wsOpen, setWsOpen] = useState(false);
  const pickWedding = (id: string) => {
    setActiveWeddingId(id);
    try { if (id) localStorage.setItem('velora_active_wedding', id); else localStorage.removeItem('velora_active_wedding'); } catch { /* ignore */ }
  };
  const activeWedding = weddings.find((w) => w.id === activeWeddingId) || null;
  const defaultWeddingId = weddings[0]?.id || '';
  const currentWid = activeWedding?.id || defaultWeddingId;
  const inWedding = (x: { weddingId?: string }) => (x.weddingId ? x.weddingId === currentWid : currentWid === defaultWeddingId);
  const workspaceSaved = weddings.length > 0;
  const [workspaceInitialTab, setWorkspaceInitialTab] = useState<WorkspaceTab>('budget');
  const [notifOpen, setNotifOpen] = useState(false);

  // Cinematic Brand Splash (before entering / pre-login) & Post-Auth Welcome Popup
  const [showCinematicSplash, setShowCinematicSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (getInviteSlugFromUrl()) return false;
    if (window.location.pathname !== '/' && window.location.pathname !== '') return false;
    // No login gate on first visit: visitors land straight on the content.
    return false;
  });
  const [authStartTab, setAuthStartTab] = useState<'login' | 'register'>('login');
  const [welcomeUser, setWelcomeUser] = useState<UserProfile | null>(null);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const loadPublicCatalog = useCallback(async () => {
    try {
      const [vRes, pRes, sRes, rRes, iRes] = await Promise.all([
        apiFetch<{ venues: VenueRecord[] }>('/api/venues'),
        apiFetch<{ photographers: PhotographerRecord[] }>('/api/photographers'),
        apiFetch<{ services: ServiceRecord[] }>('/api/services'),
        apiFetch<{ requests: CustomerRequestRecord[] }>('/api/requests'),
        apiFetch<{ invitations: ElectronicInvitationRecord[] }>('/api/invitations'),
      ]);
      setVenues(vRes.venues || []);
      setPhotographers(pRes.photographers || []);
      setServices((sRes.services || []));
      setRequests(rRes.requests || []);
      setInvitations(iRes.invitations || []);
    } catch {
      // Keep UI responsive on transient errors
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserScopedData = useCallback(async () => {
    try {
      const [bRes, fRes, nRes, iRes, wRes] = await Promise.all([
        apiFetch<{ bookings: BookingRecord[] }>('/api/bookings'),
        apiFetch<{ favorites: FavoriteRecord[] }>('/api/favorites'),
        apiFetch<{ notifications: NotificationRecord[] }>('/api/notifications'),
        apiFetch<{ invitations: ElectronicInvitationRecord[] }>('/api/invitations'),
        apiFetch<{ weddings: CoupleWorkspaceRecord[] }>('/api/weddings').catch(() => null),
      ]);
      setBookings(bRes.bookings || []);
      setFavorites(fRes.favorites || []);
      setNotifications(nRes.notifications || []);
      setInvitations(iRes.invitations || []);
      if (wRes?.weddings) {
        setWeddings(wRes.weddings);
        setActiveWeddingId((cur) => (wRes.weddings.some((w) => w.id === cur) ? cur : ''));
      }
    } catch {
      // Ignored if logged out
    }
  }, []);

  useEffect(() => {
    if (route !== 'workspace') setWsOpen(false);
  }, [route]);

  useEffect(() => {
    const onPop = () => {
      setGuestInviteSlug(getInviteSlugFromUrl());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    return watchProfile(user.id, (p) => setUser((prev) => (prev && prev.id === p.id ? { ...prev, ...p } : prev)));
  }, [user?.id]);

  useEffect(() => {
    loadPublicCatalog();
    let off = false;
    const restore = async (attempt: number): Promise<void> => {
      try {
        const res = await apiFetch<{ user: UserProfile | null }>('/api/auth/me');
        if (off) return;
        if (res.user) {
          setUser(res.user);
          loadUserScopedData();
        }
      } catch {
        // A transient network/Firestore hiccup must not look like a sign-out: retry a few times.
        if (!off && attempt < 4) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          return restore(attempt + 1);
        }
      }
    };
    void restore(0).finally(() => {
      if (!off) setAuthPending(false);
    });
    return () => {
      off = true;
    };
  }, [loadPublicCatalog, loadUserScopedData]);

  // Keep the address bar and page title in sync with the current page
  useEffect(() => {
    const next = pathForRoute(route, selectedVenueId, selectedPhotographerId);
    if (window.location.pathname !== next && !guestInviteSlug) {
      window.history.pushState({}, '', next + window.location.search);
    }
    if (!guestInviteSlug) {
      if (route === 'venue_detail') {
        const v = venues.find((x) => x.id === selectedVenueId);
        if (v) document.title = `${v.titleAr} | VÉLORA`;
      } else if (route === 'photographer_detail') {
        const ph = photographers.find((x) => x.id === selectedPhotographerId);
        if (ph) document.title = `${ph.displayName} | VÉLORA`;
      } else document.title = ROUTE_TITLES[route];
    }
  }, [route, selectedVenueId, selectedPhotographerId, guestInviteSlug, venues, photographers]);

  useEffect(() => {
    const onPath = () => {
      const p = parsePath(window.location.pathname);
      setRoute(p.route);
      setSelectedVenueId(p.venueId);
      setSelectedPhotographerId(p.photographerId);
      setGuideCategory(p.guideCategory);
    };
    window.addEventListener('popstate', onPath);
    return () => window.removeEventListener('popstate', onPath);
  }, []);

  useEffect(() => {
    if (user) setShowCinematicSplash(false);
  }, [user]);

  const dismissCinematicSplash = useCallback(() => {
    setShowCinematicSplash(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('velora_cinematic_seen', '1');
    }
  }, []);

  const navigate = (nextRoute: VeloraRoute) => {
    if (nextRoute !== 'auth') {
      setPreferredRegisterRole(null);
    }
    try {
      if (sessionStorage.getItem('velora_occ_hold')) sessionStorage.removeItem('velora_occ_hold');
      else if (nextRoute === 'services' || nextRoute === 'photographers') clearOccasion();
    } catch { /* ignore */ }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const h = (e: Event) => navigate((e as CustomEvent<string>).detail as VeloraRoute);
    window.addEventListener('velora-navigate', h);
    return () => window.removeEventListener('velora-navigate', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAuthForRole = (role?: UserRole) => {
    setPreferredRegisterRole(role || null);
    setRoute('auth');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openInternalInvitePreview = (slug: string) => {
    setInternalPreviewSlug(slug);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => { setAuthState(!!user, authPending); }, [user, authPending]);
  useEffect(() => { setRefWelcomeUid(user && !welcomeSeen(user.id) ? user.id : null); }, [user?.id]);
  useEffect(() => { setPhoneLater(false); }, [user?.id]);
  useEffect(() => {
    const h = () => { setAuthStartTab('register'); openAuthForRole(); };
    window.addEventListener('velora-need-auth', h);
    return () => window.removeEventListener('velora-need-auth', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuthSuccess = (authedUser: UserProfile, token: string) => {
    setClientAuthToken(token);
    setUser(authedUser);
    setPreferredRegisterRole(null);
    setShowCinematicSplash(false);
    loadUserScopedData();
    loadPublicCatalog();
    if (authedUser.role === 'admin') {
      navigate('admin');
    } else if (route === 'auth') {
      navigate('home');
    }
    try { localStorage.setItem('velora_has_account', '1'); } catch { /* ignore */ }
    if (shouldShowTour(authedUser)) setWelcomeUser(authedUser);
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore
    }
    await signOutFirebase();
    setClientAuthToken(null);
    setUser(null);
    setBookings([]);
    setFavorites([]);
    setNotifications([]);
    setWorkspace(createDefaultCoupleWorkspace('guest'));
    setWeddings([]);
    setWsOpen(false);
    pickWedding('');
    loadPublicCatalog();
    navigate('home');
  };

  const handleSaveWorkspace = async (next: CoupleWorkspaceRecord) => {
    setWorkspace(next);
    if (!user) return;
    const id = next.id || currentWid;
    const res = await apiFetch<{ workspace: CoupleWorkspaceRecord }>('/api/weddings', {
      method: id ? 'PUT' : 'POST',
      body: JSON.stringify({ ...next, id }),
    });
    if (res.workspace) {
      const saved = res.workspace;
      setWeddings((cur) => (cur.some((w) => w.id === saved.id) ? cur.map((w) => (w.id === saved.id ? saved : w)) : [...cur, saved]));
      pickWedding(saved.id as string);
    }
  };

  const handleCreateWedding = async (rec: CoupleWorkspaceRecord) => {
    const res = await apiFetch<{ workspace: CoupleWorkspaceRecord }>('/api/weddings', {
      method: 'POST',
      body: JSON.stringify({ ...rec, id: undefined }),
    });
    setWeddings((cur) => [...cur, res.workspace]);
  };

  const handleDeleteWedding = async (id: string) => {
    await apiFetch('/api/weddings/delete', { method: 'POST', body: JSON.stringify({ id }) });
    setWeddings((cur) => cur.filter((w) => w.id !== id));
    if (activeWeddingId === id) pickWedding('');
  };

  const handleApplyMatchedPackage = async (input: FindWeddingInput, pkg: WeddingMatchPackage) => {
    const nextPrep = workspace.prepItems.map((item) => {
      if (item.category === 'venue' && pkg.venue) {
        return {
          ...item,
          vendorName: pkg.venue.titleAr,
          allocatedEgp: computeEffectivePrice(pkg.venue.pricePerEvent, pkg.venue.discountPercent),
          status: 'in_progress' as const,
        };
      }
      if (item.category === 'photographer' && pkg.photographer) {
        return {
          ...item,
          vendorName: pkg.photographer.displayName,
          allocatedEgp: computeEffectivePrice(pkg.photographer.startingPrice, pkg.photographer.discountPercent),
          status: 'in_progress' as const,
        };
      }
      const matchedSrv = pkg.services.find(
        (s) =>
          (item.category === 'kosha' && s.category === 'kosha') ||
          (item.category === 'decor' && (s.category === 'decor' || s.category === 'planning')) ||
          (item.category === 'flowers' && s.category === 'flowers') ||
          (item.category === 'catering' && s.category === 'catering') ||
          (item.category === 'music' && s.category === 'music')
      );
      if (matchedSrv) {
        return {
          ...item,
          vendorName: matchedSrv.titleAr,
          allocatedEgp: computeEffectivePrice(matchedSrv.startingPrice, matchedSrv.discountPercent),
          status: 'in_progress' as const,
        };
      }
      return item;
    });

    const nextWorkspace: CoupleWorkspaceRecord = {
      ...workspace,
      governorate: input.governorate,
      weddingDate: input.weddingDate,
      totalBudgetEgp: input.budgetEgp,
      guestsCount: input.guestsCount,
      dreamStyle: input.dreamStyle,
      prepItems: nextPrep,
      comparedIds: pkg.venue ? [pkg.venue.id] : workspace.comparedIds,
      updatedAt: new Date().toISOString(),
    };

    await handleSaveWorkspace(nextWorkspace);
    setWorkspaceInitialTab('budget');
    setWsOpen(true);
    navigate('workspace');
  };

  const handleToggleFavorite = async (targetType: TargetEntityType, targetId: string) => {
    if (!user) {
      navigate('auth');
      return;
    }
    try {
      const res = await apiFetch<{ favorites: FavoriteRecord[] }>('/api/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ targetType, targetId }),
      });
      setFavorites(res.favorites || []);
    } catch {
      // Ignored
    }
  };

  const handleMarkNotificationsRead = async (id?: string) => {
    // Optimistic: the tap reads as done instantly; the server syncs in the background.
    const prev = notifications;
    setNotifications(prev.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n)));
    try {
      const res = await apiFetch<{ notifications: NotificationRecord[] }>(
        '/api/notifications/read',
        { method: 'POST', body: JSON.stringify({ id }) }
      );
      setNotifications(res.notifications || []);
    } catch {
      setNotifications(prev);
    }
  };

  // CRITICAL: External guest ?invite=<slug> renders standalone envelope + card with ZERO back-to-site buttons
  if (guestInviteSlug) {
    return (
      <StandaloneInvitationView
        slug={guestInviteSlug}
        allowReturnToPreviewHost={false}
      />
    );
  }

  // Host preview opened from inside VÉLORA Studio / Home (allows closing preview back to host view)
  if (internalPreviewSlug) {
    return (
      <StandaloneInvitationView
        slug={internalPreviewSlug}
        allowReturnToPreviewHost={true}
        onExitPreview={() => {
          setInternalPreviewSlug(null);
          loadPublicCatalog();
          if (user) loadUserScopedData();
        }}
      />
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const routeKey = `${route}-${selectedVenueId}-${selectedPhotographerId}`;

  return (
    <MotionConfig reducedMotion="user">
      <ProviderTrialEndingPopup user={user} />
      <div className="min-h-screen bg-[#FAF7FD] text-[#24172E] relative">
        <FallingPetalsOverlay enabled={!showCinematicSplash} />
      {refWelcomeUid && <ReferralWelcomeModal uid={refWelcomeUid} needPhone={!!user && !user.phone} onClose={() => setRefWelcomeUid(null)} />}
      {user && !user.phone && !phoneLater && !refWelcomeUid && <PhoneRequiredModal onLater={() => setPhoneLater(true)} />}
        <ScrollFade />
        <SiteMusicButton />
        {supportPremium === true && route !== 'support' && (
          <SupportFab unread={supportUnread} onOpen={() => navigate('support')} />
        )}

        <VeloraHeader
          route={route}
          onNavigate={navigate}
          user={user}
          unreadNotificationsCount={unreadCount}
          onOpenNotifications={() => setNotifOpen(true)}
        />
        <ScrollProgressRibbon />

        <main className="overflow-x-clip">
          <Suspense fallback={<div className="min-h-[60vh]" />}>
          <CinematicPageTransition routeKey={routeKey}>
        {route === 'home' && (
          <HomeView
            venues={venues}
            photographers={photographers}
            services={services}
            onNavigate={navigate}
            onSelectVenue={(id) => {
              setSelectedVenueId(id);
              navigate('venue_detail');
            }}
            onSelectPhotographer={(id) => {
              setSelectedPhotographerId(id);
              navigate('photographer_detail');
            }}
            onOpenSampleInvitation={() => openInternalInvitePreview(invitations[0]?.slug || 'adam-and-lina')}
          />
        )}

        {route === 'find_wedding' && (
          <FindWeddingView
            workspace={workspace}
            onSelectVenue={(id) => {
              setSelectedVenueId(id);
              navigate('venue_detail');
            }}
            onSelectPhotographer={(id) => {
              setSelectedPhotographerId(id);
              navigate('photographer_detail');
            }}
            onNavigateServices={() => navigate('services')}
            onApplyPackageToWorkspace={handleApplyMatchedPackage}
            onOpenWorkspaceCompare={(mode, ids) => {
              const nextWs: CoupleWorkspaceRecord = {
                ...workspace,
                compareMode: mode,
                comparedIds: ids.slice(0, 3),
              };
              handleSaveWorkspace(nextWs).catch(() => {});
              setWorkspaceInitialTab('compare');
              setWsOpen(true);
              navigate('workspace');
            }}
          />
        )}

        {authPending && !user && (route === 'auth' || route === 'profile' || route === 'admin' || route === 'bookings' || route === 'quotes' || route === 'workspace') && (
          <div className="flex items-center justify-center py-32" role="status" aria-label="جاري التحميل">
            <div className="w-9 h-9 rounded-full border-4 border-[#E8DCF3] border-t-[#5B3278] animate-spin" />
          </div>
        )}
        {!(authPending && !user) && route === 'workspace' && user && !(wsOpen && activeWedding) && (
          <WeddingList
            weddings={weddings}
            base={createDefaultCoupleWorkspace(user.id)}
            onOpen={(id) => { setWorkspaceInitialTab('budget'); pickWedding(id); setWsOpen(true); }}
            onCreate={handleCreateWedding}
            onDelete={handleDeleteWedding}
          />
        )}
        {!(authPending && !user) && route === 'workspace' && (!user || (wsOpen && activeWedding)) && (
          <CoupleWorkspaceView
            key={activeWedding?.id || 'guest'}
            user={user}
            weddingId={activeWedding?.id}
            onBackToList={user ? () => setWsOpen(false) : undefined}
            quoteFilter={user ? inWedding : undefined}
            workspace={activeWedding || workspace}
            initialTab={workspaceInitialTab}
            bookings={user ? bookings.filter(inWedding) : bookings}
            invitations={user ? invitations.filter(inWedding) : invitations}
            onNavigateInvitations={() => navigate('invitations')}
            venues={venues}
            photographers={photographers}
            services={services}
            onSaveWorkspace={handleSaveWorkspace}
            onSelectVenue={(id) => {
              setSelectedVenueId(id);
              navigate('venue_detail');
            }}
            onSelectPhotographer={(id) => {
              setSelectedPhotographerId(id);
              navigate('photographer_detail');
            }}
            onNavigateFindWedding={() => navigate('find_wedding')}
            onNavigateServices={() => navigate('services')}
            onNavigateBookings={() => navigate('bookings')}
            onRequireAuth={() => openAuthForRole('client')}
          />
        )}

        {route === 'venues' && (
          <VenuesView
            loading={catalogLoading}
            venues={venues}
            requests={requests.filter((r) => r.requestSection === 'venue')}
            favorites={favorites}
            user={user}
            onSelectVenue={(id) => {
              setSelectedVenueId(id);
              navigate('venue_detail');
            }}
            onToggleFavorite={(type, id) => handleToggleFavorite(type, id)}
            onRequestCreated={(req) => setRequests((prev) => [req, ...prev])}
            onVenueCreated={loadPublicCatalog}
            onRequireAuth={(role) => openAuthForRole(role)}
          />
        )}

        {route === 'venue_detail' && (
          <VenueDetailView
            venueId={selectedVenueId || venues[0]?.id || 'venue-orchid-palace'}
            user={user}
            isFavorite={favorites.some(
              (f) => f.targetType === 'venue' && f.targetId === selectedVenueId
            )}
            onToggleFavorite={() => handleToggleFavorite('venue', selectedVenueId)}
            onBack={() => navigate('venues')}
            onBooked={loadUserScopedData}
            onRequireAuth={() => openAuthForRole()}
          />
        )}

        {route === 'photographers' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-14 text-center">
            <GuideTeaser category="photographers" variant="link" />
          </div>
        )}

        {route === 'guide' && (
          <GuideView
            initialCategory={guideCategory}
            user={user}
            onRequireAuth={openAuthForRole}
            onRequestCreated={(req) => setRequests((prev) => [req, ...prev])}
          />
        )}

        {route === 'photographers' && (
          <PhotographersView
            loading={catalogLoading}
            photographers={photographers}
            requests={requests.filter((r) => r.requestSection === 'photographer')}
            favorites={favorites}
            user={user}
            onSelectPhotographer={(id) => {
              setSelectedPhotographerId(id);
              navigate('photographer_detail');
            }}
            onToggleFavorite={(type, id) => handleToggleFavorite(type, id)}
            onRequestCreated={(req) => setRequests((prev) => [req, ...prev])}
            onPhotographerCreated={loadPublicCatalog}
            onRequireAuth={(role) => openAuthForRole(role)}
          />
        )}

        {route === 'photographer_detail' && (
          <PhotographerDetailView
            photographerId={
              selectedPhotographerId || photographers[0]?.id || 'photo-karim-mansour'
            }
            user={user}
            isFavorite={favorites.some(
              (f) => f.targetType === 'photographer' && f.targetId === selectedPhotographerId
            )}
            onToggleFavorite={() => handleToggleFavorite('photographer', selectedPhotographerId)}
            onBack={() => navigate('photographers')}
            onBooked={loadUserScopedData}
            onRequireAuth={() => openAuthForRole()}
          />
        )}

        {route === 'support' && !(authPending && !user) && (
          <SupportChatView user={user} onNavigate={navigate} onRequireAuth={() => openAuthForRole()} />
        )}

        {(route === 'wedding' || route === 'engagement') && (
          <OccasionHub mode={route} onNavigate={navigate} />
        )}

        {route === 'services' && (
          <ServicesView
            loading={catalogLoading}
            services={services}
            requests={requests.filter((r) => r.requestSection === 'service')}
            favorites={favorites}
            user={user}
            onToggleFavorite={(type, id) => handleToggleFavorite(type, id)}
            onRequestCreated={(req) => setRequests((prev) => [req, ...prev])}
            onServiceCreated={loadPublicCatalog}
            onBooked={loadUserScopedData}
            onRequireAuth={(role) => openAuthForRole(role)}
          />
        )}

        {route === 'invitations' && (
          <InvitationsView
            invitations={invitations}
            user={user}
            onInvitationCreated={(inv) => setInvitations((prev) => [inv, ...prev])}
            onInvitationDeleted={(id) =>
              setInvitations((prev) => prev.filter((item) => item.id !== id))
            }
            onOpenGuestLink={openInternalInvitePreview}
            onRequireAuth={() => openAuthForRole()}
            onGoPackages={() => navigate('packages')}
          />
        )}

        {!(authPending && !user) && route === 'bookings' && (
          <BookingsView
            bookings={bookings}
            user={user}
            onRefreshBookings={loadUserScopedData}
            onRequireAuth={() => openAuthForRole()}
            favorites={favorites}
            venues={venues}
            photographers={photographers}
            services={services}
            onToggleFavorite={(t, id) => handleToggleFavorite(t, id)}
            onOpenVenue={(id) => { setSelectedVenueId(id); navigate('venue_detail'); }}
            onOpenPhotographer={(id) => { setSelectedPhotographerId(id); navigate('photographer_detail'); }}
            onOpenServices={() => navigate('services')}
          />
        )}

        {!(authPending && !user) && route === 'quotes' && <QuotesView user={user} onRequireAuth={() => openAuthForRole()} />}

        {route === 'packages' && (
          <PackagesView
            user={user}
            onRequireAuth={(role) => openAuthForRole(role)}
          />
        )}

        {!(authPending && !user) && (route === 'auth' || route === 'profile') && (
          <AuthAndProfileView
            mode={route}
            user={user}
            initialRegisterRole={preferredRegisterRole}
            favorites={favorites}
            venues={venues}
            photographers={photographers}
            services={services}
            onAuthSuccess={handleAuthSuccess}
            onUserUpdated={(updated) => setUser(updated)}
            onLogout={handleLogout}
            onOpenAdmin={() => navigate('admin')}
            onProviderSubmissionDone={() => {
              loadPublicCatalog();
              loadUserScopedData();
            }}
            onOpenVenue={(id) => {
              setSelectedVenueId(id);
              navigate('venue_detail');
            }}
            onOpenPhotographer={(id) => {
              setSelectedPhotographerId(id);
              navigate('photographer_detail');
            }}
            initialTab={authStartTab}
          />
        )}

        {!(authPending && !user) && route === 'admin' && (
          <AdminDashboardView
            user={user}
            onAuthSuccess={handleAuthSuccess}
            onDataChanged={() => {
              loadPublicCatalog();
              loadUserScopedData();
            }}
          />
        )}

          {route === 'not_found' && <NotFoundView onGoHome={() => navigate('home')} />}
          </CinematicPageTransition>
          </Suspense>
        </main>

        <NotificationsDrawer
          open={notifOpen}
          notifications={notifications}
          onClose={() => setNotifOpen(false)}
          onMarkRead={handleMarkNotificationsRead}
        />

        {showCinematicSplash && (
          <VeloraCinematicSplash
            onLogin={() => {
              setAuthStartTab('login');
              dismissCinematicSplash();
              openAuthForRole();
            }}
            onRegister={() => {
              setAuthStartTab('register');
              dismissCinematicSplash();
              openAuthForRole();
            }}
            onBrowse={dismissCinematicSplash}
          />
        )}

        {welcomeUser && (
          <GuideTour
            user={welcomeUser}
            onClose={() => setWelcomeUser(null)}
            onNavigate={navigate}
          />
        )}

        {!user && !authPending && !guestInviteSlug && route !== 'auth' && route !== 'admin' && (
          <GuestWelcomeCard onNavigate={navigate} onSignup={() => { setAuthStartTab('register'); openAuthForRole(); }} />
        )}

        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
