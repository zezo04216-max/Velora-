/**
 * Browser-side data layer for Firebase Hosting (no Express server needed).
 * It answers the same `/api/...` calls the app already makes, using
 * Firebase Auth + Firestore. Access control is enforced by firestore.rules.
 */
import { DIRECT_CONTACT_CATEGORIES, egyptMobile } from './contactClicks';
import { pushTo } from './push';
import { isTrialLive, isProviderTrialLive } from '../config/trial';
import { startProviderTrial } from './trialRequests';
import { PREMIUM_DESIGN_IDS, COMBO_PREFIX, ROLE_PLAN_PREFIX, TRACK_COL, canAddAs, SERVICE_CATEGORIES, type ProviderTrackKey } from './veloraLogic';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  deleteField,
  where,
  writeBatch,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  INVITATION_DESIGNS,
  buildWeddingMatchPackages,
  computeEffectivePrice,
  createDefaultCoupleWorkspace,
  cleanCoupleTitle,
  hasBookingConflict,
  resolveNextBookingStatus,
  sanitizeSlug,
  summarizeInvitationRsvps,
  validateContactIdentifier,
} from './veloraLogic';
import type {
  AdminAuditLogRecord,
  ApprovalStatus,
  BookingRecord,
  CoupleWorkspaceRecord,
  CustomerRequestRecord,
  RequestReplyRecord,
  ElectronicInvitationRecord,
  FavoriteRecord,
  InvitationDesignId,
  InvitationRsvpRecord,
  MembershipFrameTier,
  NotificationRecord,
  PhotographerRecord,
  ReviewRecord,
  ServiceCategoryKey,
  ServiceRecord,
  SubscriptionBillingCycle,
  SubscriptionPlanRecord,
  SubscriptionRequestStatus,
  UserSubscriptionRecord,
  TargetEntityType,
  UserProfile,
  UserRole,
  VenueRecord,
} from '../types/velora';

// The only account that becomes admin automatically (must be a Google-verified email).
export const ADMIN_EMAIL = 'zezo04216@gmail.com';

type Body = Record<string, unknown>;

class ApiError extends Error {}

const fail = (msg: string): never => {
  throw new ApiError(msg);
};

const nowIso = () => new Date().toISOString();

const newId = (prefix: string) => `${prefix}-${doc(collection(db!, '_ids')).id}`;

function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function requireDb() {
  if (!db || !auth) fail('خدمة البيانات السحابية غير مهيأة.');
  return { db: db!, auth: auth! };
}

const SELF_ROLES: UserRole[] = ['client', 'venue_owner', 'photographer', 'service_provider'];

// ---------- users ----------

let cachedProfile: UserProfile | null = null;

function contactToEmail(contact: string): { email: string; kind: 'email' | 'phone'; normalized: string } {
  const parsed = validateContactIdentifier(contact);
  if (parsed.kind === 'invalid') {
    fail('يرجى إدخال بريد إلكتروني أو رقم هاتف صحيح.');
  }
  if (parsed.kind === 'email') {
    return { email: parsed.normalized, kind: 'email', normalized: parsed.normalized };
  }
  const digits = parsed.normalized.replace(/\D/g, '');
  return { email: `p${digits}@phone.velora.app`, kind: 'phone', normalized: parsed.normalized };
}

function mapAuthError(err: unknown): never {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: string }).code) : '';
  if (err instanceof ApiError) throw err;
  if (code === 'auth/email-already-in-use') fail('هذا الحساب مسجل بالفعل، يمكنك تسجيل الدخول مباشرة.');
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  )
    fail('بيانات الدخول غير صحيحة.');
  if (code === 'auth/weak-password') fail('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
  if (code === 'auth/too-many-requests') fail('محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.');
  if (code === 'auth/network-request-failed') fail('تعذر الاتصال بالإنترنت. حاول مرة أخرى.');
  if (code === 'auth/operation-not-allowed') fail('طريقة الدخول هذه غير مفعلة بعد.');
  if (code === 'permission-denied' || code === 'firestore/permission-denied')
    fail('ليست لديك صلاحية لتنفيذ هذا الإجراء.');
  throw err instanceof Error ? err : new Error('حدث خطأ غير متوقع.');
}

// Fast path for sign-in/sign-up: plain HTTPS to Firestore with the fresh ID token. The SDK's streaming
// channel restarts right after auth changes (~700 ms); this avoids waiting on it. Falls back to the SDK on any error.
const FS_REST = 'https://firestore.googleapis.com/v1/projects/velora-6f788/databases/(default)/documents';
const fsFrom = (v: any): any => {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsFrom);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fsFrom(x)]));
  return undefined;
};
const fsTo = (v: any): any => {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsTo) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, fsTo(x)])) } };
};
async function restProfile(fbUser: User): Promise<UserProfile | null | undefined> {
  try {
    const t = await fbUser.getIdToken();
    const r = await fetch(`${FS_REST}/users/${fbUser.uid}`, { headers: { Authorization: `Bearer ${t}` } });
    if (r.status === 404) return null;
    if (!r.ok) return undefined;
    const d = await r.json();
    return Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, fsFrom(x)])) as UserProfile;
  } catch { return undefined; }
}
async function restCreateProfile(fbUser: User, profile: UserProfile): Promise<boolean> {
  try {
    const t = await fbUser.getIdToken();
    const fields = Object.fromEntries(Object.entries(clean(profile) as unknown as Record<string, unknown>).map(([k, x]) => [k, fsTo(x)]));
    const r = await fetch(`${FS_REST}/users/${fbUser.uid}?currentDocument.exists=false`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
    });
    return r.ok;
  } catch { return false; }
}

async function loadProfile(fbUser: User): Promise<UserProfile | null> {
  const fast = await restProfile(fbUser);
  if (fast !== undefined) return fast;
  const { db: d } = requireDb();
  const snap = await getDoc(doc(d, 'users', fbUser.uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

async function ensureProfile(
  fbUser: User,
  opts: { name?: string; role?: UserRole; city?: string; phone?: string; bio?: string; fresh?: boolean } = {}
): Promise<UserProfile> {
  const { db: d } = requireDb();
  let profile = opts.fresh ? null : await loadProfile(fbUser);
  const isAdminEmail =
    (fbUser.email || '').toLowerCase() === ADMIN_EMAIL && fbUser.emailVerified === true;

  if (!profile) {
    const role: UserRole = isAdminEmail
      ? 'admin'
      : opts.role && SELF_ROLES.includes(opts.role)
        ? opts.role
        : 'client';
    const email = fbUser.email && !fbUser.email.endsWith('@phone.velora.app') ? fbUser.email.toLowerCase() : '';
    profile = {
      id: fbUser.uid,
      name:
        (opts.name || fbUser.displayName || '').trim() ||
        (email ? email.split('@')[0] : 'مستخدم VÉLORA'),
      email,
      phone: opts.phone || '',
      role,
      status: 'active',
      avatarUrl: fbUser.photoURL || '',
      city: (opts.city || '').trim() || 'القاهرة',
      bio: opts.bio || '',
      createdAt: nowIso(),
    };
    if (!(await restCreateProfile(fbUser, profile))) await setDoc(doc(d, 'users', fbUser.uid), clean(profile));
    void notify({
      userId: fbUser.uid,
      titleAr: 'مرحبًا بك في VÉLORA',
      bodyAr: 'تم إنشاء حسابك بنجاح. يمكنك الآن استكشاف القاعات والمصورين وإرسال طلبات الحجز وتصميم دعوتك.',
      kind: 'system',
    });
  } else if (isAdminEmail && profile.role !== 'admin') {
    await updateDoc(doc(d, 'users', fbUser.uid), { role: 'admin' });
    profile = { ...profile, role: 'admin' };
  }
  if (profile.status === 'suspended') {
    await signOut(requireDb().auth);
    cachedProfile = null;
    fail('هذا الحساب موقوف حاليًا. يرجى التواصل مع إدارة المنصة.');
  }
  cachedProfile = profile;
  return profile;
}

async function currentUser(): Promise<UserProfile | null> {
  const { auth: a } = requireDb();
  await a.authStateReady();
  const fb = a.currentUser;
  if (!fb) {
    cachedProfile = null;
    return null;
  }
  if (cachedProfile && cachedProfile.id === fb.uid) return cachedProfile;
  const profile = await loadProfile(fb);
  cachedProfile = profile;
  return profile;
}

async function needUser(): Promise<UserProfile> {
  const u = await currentUser();
  if (!u) fail('يرجى تسجيل الدخول أولًا.');
  return u!;
}

async function needAdmin(): Promise<UserProfile> {
  const u = await needUser();
  if (u.role !== 'admin') fail('هذه الصفحة مخصصة لإدارة المنصة فقط.');
  return u;
}

async function tokenFor(fb: User): Promise<string> {
  return fb.getIdToken();
}

// ---------- notifications / audit ----------

async function notify(n: {
  userId: string;
  titleAr: string;
  bodyAr: string;
  kind: NotificationRecord['kind'];
  relatedRoute?: string;
}) {
  const { db: d } = requireDb();
  const id = newId('notif');
  const rec: NotificationRecord = clean({
    id,
    userId: n.userId,
    titleAr: n.titleAr,
    bodyAr: n.bodyAr,
    kind: n.kind,
    relatedRoute: n.relatedRoute,
    isRead: false,
    createdAt: nowIso(),
  });
  try {
    await setDoc(doc(d, 'notifications', id), rec);
    // Chrome flags sites whose pushes users keep ignoring: the admin gets listing/photo review notices in the app only, no phone push.
    if (!(n.userId === 'admin' && n.kind === 'approval')) pushTo(n.userId, n.titleAr, n.bodyAr, n.relatedRoute && n.relatedRoute.startsWith('/') ? n.relatedRoute : '/');
  } catch {
    // Notifications are best-effort and must never block the main action.
  }
}

const notifyAdmins = (n: Omit<Parameters<typeof notify>[0], 'userId'>) => notify({ ...n, userId: 'admin' });

async function audit(admin: UserProfile, actionAr: string, entityType: string, entityId: string) {
  const { db: d } = requireDb();
  const id = newId('audit');
  const rec: AdminAuditLogRecord = {
    id,
    adminId: admin.id,
    adminName: admin.name,
    actionAr,
    entityType,
    entityId,
    createdAt: nowIso(),
  };
  try {
    await setDoc(doc(d, 'auditLogs', id), rec);
  } catch {
    // ignore
  }
}

// ---------- generic list helpers ----------

async function readAll<T>(col: string, ...cons: Parameters<typeof where>[]): Promise<T[]> {
  const { db: d } = requireDb();
  const q = cons.length
    ? query(collection(d, col), ...cons.map((c) => where(...c)))
    : collection(d, col);
  const snap = await getDocs(q);
  return snap.docs.map((x) => expireTier(x.data()) as T);
}
/** A tier whose subscription period ended no longer shows or counts (membershipUntil is set on activation). */
function expireTier<D extends Record<string, unknown>>(data: D): D {
  const until = data.membershipUntil;
  if (typeof until === 'string' && data.membershipTier && data.membershipTier !== 'none' && new Date(until).getTime() < Date.now())
    return { ...data, membershipTier: 'none', membershipLabelAr: '' };
  return data;
}

// ----- plan limits (enforced here; Firestore rules cannot count per plan) -----
export const PLAN_LIMITS: Record<'venues' | 'photographers' | 'services', Record<string, { listings: number; photos: number; albums: number }>> = {
  // One subscription = one hall / one photographer profile. Extra halls need their own subscription. Tiers differ by features and photos.
  venues: {
    none: { listings: 1, photos: 10, albums: 1 },
    starter: { listings: 1, photos: 30, albums: 1 },
    royal: { listings: 1, photos: 60, albums: 1 },
    platinum: { listings: 1, photos: 120, albums: 1 },
  },
  photographers: {
    none: { listings: 1, photos: 10, albums: 1 },
    starter: { listings: 1, photos: 40, albums: 3 },
    royal: { listings: 1, photos: 80, albums: 10 },
    platinum: { listings: 1, photos: 150, albums: 50 },
  },
  // Services: one business's own services (e.g. kosha + sound), so a small number is allowed.
  services: {
    none: { listings: 1, photos: 8, albums: 1 },
    starter: { listings: 1, photos: 15, albums: 1 },
    royal: { listings: 2, photos: 40, albums: 1 },
    platinum: { listings: 3, photos: 80, albums: 1 },
  },
};
const TIER_RANK: Record<string, number> = { none: 0, starter: 1, royal: 2, platinum: 3 };
/** Collections a subscription's plan applies to. */
function planCols(sub: { planId: string; tracks?: string[] }): Array<'venues' | 'photographers' | 'services'> {
  if (sub.planId.startsWith(COMBO_PREFIX)) return (sub.tracks || []).map((t) => TRACK_COL[t as ProviderTrackKey]).filter(Boolean);
  if (sub.planId.startsWith('plan-photo-')) return ['photographers'];
  if (sub.planId.startsWith('plan-venue-')) return ['venues'];
  return ['venues', 'photographers', 'services'];
}
/** Best live plan tier an owner has for a collection, from their own subscriptions. */
async function tierForOwner(ownerId: string, col: 'venues' | 'photographers' | 'services') {
  const subs = await readAll<UserSubscriptionRecord>('subscriptions', ['userId', '==', ownerId]);
  let best: { tier: MembershipFrameTier; label: string; until: string } | null = null;
  for (const s of subs) {
    if (s.status !== 'active' || !s.endsAt || new Date(s.endsAt).getTime() < Date.now()) continue;
    if (!planCols(s).includes(col)) continue;
    const t = PLAN_TIER[s.planId] || 'none';
    if (!best || (TIER_RANK[t] ?? 0) > (TIER_RANK[best.tier] ?? 0)) best = { tier: t, label: s.planNameAr, until: s.endsAt };
  }
  return best;
}
const ADDON_PREFIX = 'plan-photo-addon-';
/** Active, unexpired paid add-on photographer profiles on this account. */
async function activeAddons(ownerId: string): Promise<number> {
  try {
    const subs = await readAll<UserSubscriptionRecord>('subscriptions', ['userId', '==', ownerId]);
    return subs.filter((x) => x.planId.startsWith(ADDON_PREFIX) && x.status === 'active' && x.endsAt && new Date(x.endsAt).getTime() > Date.now()).length;
  } catch {
    return 0;
  }
}
/** The owner's first photographer profile is the main one; later ones are paid add-ons with reduced features. */
async function isAddonProfile(ownerId: string, listingId: string): Promise<boolean> {
  const mine = await readAll<{ id: string; createdAt?: string }>('photographers', ['ownerId', '==', ownerId]);
  const first = [...mine].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')))[0];
  return !!first && first.id !== listingId && mine.some((m) => m.id === listingId);
}
async function ownerLimits(col: 'venues' | 'photographers' | 'services', ownerId: string) {
  const mine = await readAll<{ membershipTier?: string }>(col, ['ownerId', '==', ownerId]);
  let best = 'none';
  const cu = await currentUser();
  if (cu && cu.role === 'admin' && cu.id === ownerId) return { count: mine.length, tier: 'platinum', ...PLAN_LIMITS[col]['platinum'] };
  try {
    const t = await tierForOwner(ownerId, col);
    if (t) best = t.tier;
  } catch {
    /* admin acting for another owner cannot read their subscriptions; listing tiers still apply */
  }
  for (const m of mine) {
    const t = m.membershipTier || 'none';
    if ((TIER_RANK[t] ?? 0) > (TIER_RANK[best] ?? 0)) best = t;
  }
  // Free trial: a provider on a live trial gets every feature, i.e. the top tier's limits.
  if (cu && cu.id === ownerId && cu.role !== 'client' && cu.role !== 'admin') {
    try {
      const { db: d } = requireDb();
      const us = await getDoc(doc(d, 'users', cu.id));
      if (isProviderTrialLive(Number((us.data() as { trialStartMs?: number } | undefined)?.trialStartMs || 0))) best = 'platinum';
    } catch {
      /* no trial info: normal limits */
    }
  }
  const base = PLAN_LIMITS[col][best];
  const extra = col === 'photographers' ? await activeAddons(ownerId) : 0;
  return { count: mine.length, tier: best, ...base, listings: base.listings + extra };
}
export async function galleryLimit(col: 'venues' | 'photographers' | 'services', ownerId: string, listingId?: string): Promise<number> {
  const l = await ownerLimits(col, ownerId);
  if (col === 'photographers' && listingId && (await isAddonProfile(ownerId, listingId).catch(() => false))) return Math.floor(l.photos * 0.75);
  return l.photos;
}
/** Own type, or a track unlocked by a live combined plan (profile re-read once in case it was just activated). */
async function needTrack(user: UserProfile, role: string, msg: string) {
  if (canAddAs(user, role)) return;
  const { db: d } = requireDb();
  const snap = await getDoc(doc(d, 'users', user.id));
  const fresh = snap.exists() ? (snap.data() as UserProfile) : null;
  if (fresh) {
    Object.assign(user, { extraTracks: fresh.extraTracks, extraUntilMs: fresh.extraUntilMs });
    cachedProfile = { ...(cachedProfile || fresh), extraTracks: fresh.extraTracks, extraUntilMs: fresh.extraUntilMs };
  }
  if (!canAddAs(user, role)) fail(msg);
}
async function needListingSlot(col: 'venues' | 'photographers' | 'services', user: { id: string; role: string }) {
  if (user.role === 'admin') return;
  const l = await ownerLimits(col, user.id);
  if (l.count >= l.listings)
    fail(
      l.listings === 1
        ? 'باقتك الحالية تسمح بإعلان واحد فقط. اشترك أو رقّ باقتك لإضافة المزيد.'
        : `وصلت للحد الأقصى في باقتك (${l.listings}). رقّ باقتك لإضافة المزيد.`
    );
}

const byNewest = <T extends { createdAt?: string }>(a: T, b: T) =>
  String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

async function listListings<T extends { id: string; createdAt: string; featured?: boolean }>(
  col: 'venues' | 'photographers' | 'services',
  all: boolean
): Promise<T[]> {
  // The page already started downloading the approved list before the app loaded; use it once, else read normally.
  const pre = (window as unknown as { __velPre?: Record<string, Promise<unknown[]> | undefined> | null }).__velPre;
  const preP = pre?.[col];
  if (pre) pre[col] = undefined;
  const user = await currentUser();
  if (all && user?.role === 'admin') {
    return (await readAll<T>(col)).sort(byNewest);
  }
  let approved: T[];
  try {
    if (!preP) throw new Error('no prefetch');
    approved = (await preP).map((x) => expireTier(x as Record<string, unknown>)) as T[];
  } catch {
    approved = await readAll<T>(col, ['status', '==', 'approved']);
  }
  const map = new Map<string, T>(approved.map((x) => [x.id, x]));
  if (user) {
    const own = await readAll<T>(col, ['ownerId', '==', user.id]);
    own.forEach((x) => map.set(x.id, x));
  }
  const rank = (x: { membershipTier?: string }) => TIER_RANK[x.membershipTier || 'none'] ?? 0;
  return [...map.values()].sort(
    (a, b) =>
      Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
      rank(b as { membershipTier?: string }) - rank(a as { membershipTier?: string }) ||
      byNewest(a, b)
  );
}

async function getListing<T extends { status: ApprovalStatus; ownerId: string }>(
  col: string,
  id: string,
  notFoundMsg: string,
  pendingMsg: string
): Promise<T> {
  const { db: d } = requireDb();
  const user = await currentUser();
  let snap;
  try {
    snap = await getDoc(doc(d, col, id));
  } catch {
    return fail('هذا العنصر غير متاح حاليًا أو غير موجود.');
  }
  if (!snap.exists()) return fail(notFoundMsg);
  const rec = expireTier(snap.data()) as unknown as T;
  if (rec.status !== 'approved' && user?.role !== 'admin' && user?.id !== rec.ownerId) fail(pendingMsg);
  return rec;
}

async function reviewsFor(targetType: TargetEntityType, targetId: string): Promise<ReviewRecord[]> {
  const user = await currentUser();
  const approved = await readAll<ReviewRecord>('reviews', ['targetId', '==', targetId], ['status', '==', 'approved']);
  const map = new Map<string, ReviewRecord>(approved.map((r) => [r.id, r]));
  if (user) {
    const mine = await readAll<ReviewRecord>('reviews', ['authorId', '==', user.id], ['targetId', '==', targetId]);
    mine.forEach((r) => map.set(r.id, r));
  }
  return [...map.values()].filter((r) => r.targetType === targetType).sort(byNewest);
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) && Number(v) !== 0 ? Number(v) : fallback);
const strArr = (v: unknown, fallback: string[]) =>
  Array.isArray(v) && v.length ? (v as unknown[]).map(String) : fallback;

// ---------- image upload (stored inline, resized) ----------

/** Smaller copy of an inline image for list cards and avatars (the full photo stays in the album). */
async function variantDataUrl(dataUrl: string, maxSide: number, quality: number, square = false): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('x'));
      i.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    if (square) {
      const side = Math.min(img.width, img.height);
      const out = Math.min(maxSide, side);
      canvas.width = out;
      canvas.height = out;
      ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, out, out);
    } else {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    const out = canvas.toDataURL('image/jpeg', quality);
    return out.length < dataUrl.length ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}

async function shrinkDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) fail('الملف المرفق ليس صورة صالحة.');
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
    i.src = dataUrl;
  });
  let maxSide = 1100;
  let quality = 0.72;
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length < 230_000) return out;
    maxSide = Math.round(maxSide * 0.8);
    quality = Math.max(0.5, quality - 0.06);
  }
  return fail('الصورة كبيرة جدًا، يرجى اختيار صورة أصغر.');
}

// ---------- route table ----------

type Ctx = { params: string[]; query: URLSearchParams; body: Body; method: string };
type Handler = (c: Ctx) => Promise<unknown>;

const routes: Array<[string, RegExp, Handler]> = [];
const route = (method: string, pattern: string, h: Handler) =>
  routes.push([method, new RegExp(`^${pattern}$`), h]);

const unavailable = (what: string) => async () =>
  fail(`${what} غير متاحة حاليًا في هذه النسخة، وسيتم تفعيلها قريبًا.`);

// ----- auth -----

route('GET', '/api/auth/admin-status', async () => ({ hasAdmin: true, requiresPasscode: false }));
route('POST', '/api/auth/admin-claim', async () =>
  fail('حساب الإدارة يتفعّل تلقائيًا للبريد المعتمد عبر تسجيل الدخول بـ Google.')
);

route('POST', '/api/auth/register', async ({ body }) => {
  const { auth: a } = requireDb();
  const name = str(body.name);
  const password = String(body.password || '');
  if (!name) fail('يرجى إدخال الاسم الكامل.');
  if (password.length < 6) fail('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
  const c = contactToEmail(String(body.contact || ''));
  try {
    const cred = await createUserWithEmailAndPassword(a, c.email, password);
    const user = await ensureProfile(cred.user, {
      name,
      role: body.role as UserRole,
      city: str(body.city),
      bio: str(body.bio),
      phone: c.kind === 'phone' ? c.normalized : '',
      fresh: true,
    });
    return { user, token: await tokenFor(cred.user) };
  } catch (e) {
    return mapAuthError(e);
  }
});

route('POST', '/api/auth/login', async ({ body }) => {
  const { auth: a } = requireDb();
  const contact = String(body.contact || '');
  const password = String(body.password || '');
  if (!contact.trim() || !password) fail('يرجى إدخال البريد الإلكتروني أو الهاتف وكلمة المرور.');
  const c = contactToEmail(contact);
  try {
    const cred = await signInWithEmailAndPassword(a, c.email, password);
    const user = await ensureProfile(cred.user, {});
    return { user, token: await tokenFor(cred.user) };
  } catch (e) {
    return mapAuthError(e);
  }
});

// Called right after Google sign-in has already happened in the browser.
route('POST', '/api/auth/firebase', async ({ body }) => {
  const { auth: a } = requireDb();
  const fb = a.currentUser;
  if (!fb) fail('لم يتم تسجيل الدخول عبر Google. حاول مرة أخرى.');
  try {
    const user = await ensureProfile(fb!, { role: body.role as UserRole, city: str(body.city) });
    return { user, token: await tokenFor(fb!) };
  } catch (e) {
    return mapAuthError(e);
  }
});

route('POST', '/api/auth/logout', async () => {
  const { auth: a } = requireDb();
  cachedProfile = null;
  await signOut(a);
  return { ok: true };
});

route('GET', '/api/auth/me', async () => ({ user: await currentUser() }));

route('PUT', '/api/auth/profile', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const patch = clean({
    name: str(body.name, user.name),
    phone: typeof body.phone === 'string' ? (() => {
      const rawPhone = body.phone.trim();
      if (!rawPhone) return user.phone;
      const normalizedPhone = egyptMobile(rawPhone);
      if (!normalizedPhone) fail('رقم الموبايل غير صحيح — اكتب رقم مصري 11 رقم يبدأ بـ 01');
      return normalizedPhone;
    })() : user.phone,
    city: str(body.city, user.city),
    bio: typeof body.bio === 'string' ? body.bio.trim().slice(0, 500) : user.bio,
    avatarUrl: typeof body.avatarUrl === 'string' ? body.avatarUrl : user.avatarUrl,
  });
  await updateDoc(doc(d, 'users', user.id), patch);
  cachedProfile = { ...user, ...patch };
  return { user: cachedProfile };
});

route('POST', '/api/auth/become-provider', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const role = str(body.role);
  if (user.role !== 'client') fail('حسابك مش حساب عميل عشان يتحوّل.');
  if (!['venue_owner', 'photographer', 'service_provider'].includes(role)) fail('نوع حساب مقدم الخدمة غير صحيح.');
  await updateDoc(doc(d, 'users', user.id), { role });
  cachedProfile = { ...user, role: role as UserProfile['role'] };
  return { user: cachedProfile };
});
route('POST', '/api/auth/provider-interest', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const category = str(body.category);
  if (!SERVICE_CATEGORIES.some((c) => c.key === category) && !['venue', 'photographer'].includes(category)) fail('نوع الخدمة غير صحيح.');
  await updateDoc(doc(d, 'users', user.id), { providerInterest: category });
  cachedProfile = { ...user, providerInterest: category } as UserProfile;
  return { ok: true };
});

route('PUT', '/api/auth/change-password', async ({ body }) => {
  const { auth: a } = requireDb();
  const fb = a.currentUser;
  const currentPassword = String(body.currentPassword || '');
  const newPassword = String(body.newPassword || '');
  if (!fb || !fb.email) fail('يرجى تسجيل الدخول أولًا.');
  if (!currentPassword || newPassword.length < 6)
    fail('يرجى إدخال كلمة المرور الحالية وكلمة مرور جديدة (6 أحرف على الأقل).');
  if (!fb!.providerData.some((p) => p.providerId === 'password'))
    fail('هذا الحساب مرتبط بـ Google ولا يستخدم كلمة مرور. غيّر كلمة مرور Google من حسابك.');
  try {
    await reauthenticateWithCredential(fb!, EmailAuthProvider.credential(fb!.email!, currentPassword));
    await updatePassword(fb!, newPassword);
  } catch {
    fail('كلمة المرور الحالية غير صحيحة.');
  }
  return { ok: true, message: 'تم تحديث كلمة المرور بنجاح.' };
});

route('POST', '/api/auth/forgot-password', async ({ body }) => {
  const { auth: a } = requireDb();
  const contact = String(body.contact || '');
  if (!contact.trim()) fail('يرجى إدخال البريد الإلكتروني أو رقم الهاتف.');
  if (!contact.includes('@'))
    fail('استعادة كلمة المرور تعمل للحسابات المسجلة بالبريد الإلكتروني فقط. تواصل مع الدعم للحسابات بالهاتف.');
  try {
    await sendPasswordResetEmail(a, contact.trim());
  } catch {
    // Do not reveal whether the account exists.
  }
  return { ok: true, message: 'إذا كان الحساب موجودًا، تم إرسال رابط استعادة كلمة المرور إلى بريدك.' };
});

route('POST', '/api/auth/reset-password', async () =>
  fail('استخدم رابط استعادة كلمة المرور المرسل إلى بريدك الإلكتروني.')
);

// ----- media -----

route('POST', '/api/media/upload', async ({ body }) => {
  await needUser();
  return { url: await shrinkDataUrl(String(body.dataUrl || '')) };
});

// ----- venues / photographers / services -----

route('GET', '/api/venues', async ({ query: q }) => ({
  venues: await listListings<VenueRecord>('venues', q.get('all') === '1'),
}));
route('GET', '/api/venues/([^/]+)', async ({ params }) => {
  const venue = await getListing<VenueRecord>(
    'venues',
    params[0],
    'القاعة غير موجودة.',
    'هذه القاعة قيد المراجعة الإدارية حاليًا.'
  );
  return { venue, reviews: await reviewsFor('venue', venue.id) };
});
route('POST', '/api/venues', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  await needTrack(user, 'venue_owner', 'هذه الإضافة مخصصة لحسابات أصحاب القاعات أو من لديهم باقة «الشاملة».');
  if (!str(b.titleAr) || !str(b.city)) fail('يرجى إدخال اسم القاعة والمدينة.');
  await needListingSlot('venues', user);
  const cover = str(b.coverImage, '/src/assets/images/velora_venue_palace_1795424759214.jpg');
  const id = newId('venue');
  const rec: VenueRecord = clean({
    id,
    ownerId: user.id,
    ownerName: user.name,
    titleAr: str(b.titleAr),
    subtitleAr: str(b.subtitleAr, 'قاعة أفراح ومناسبات فاخرة'),
    city: str(b.city),
    area: str(b.area, str(b.city)),
    address: str(b.address, 'سيتم مشاركة العنوان التفصيلي عند الحجز'),
    mapUrl: str(b.mapUrl, 'https://maps.google.com/?q=30.0444,31.2357'),
    capacityMin: Math.max(20, num(b.capacityMin, 100)),
    capacityMax: Math.max(50, num(b.capacityMax, 350)),
    pricePerEvent: Math.max(1000, num(b.pricePerEvent, 45000)),
    discountPercent: Math.min(80, Math.max(0, Number(b.discountPercent) || 0)),
    workingHours: str(b.workingHours, '10:00 ص - 11:00 م'),
    decorStyles: strArr(b.decorStyles, ['كلاسيك ملكي']),
    features: strArr(b.features, ['جناح خاص للعروسين', 'إضاءة احترافية']),
    descriptionAr: str(b.descriptionAr, 'قاعة راقية مجهزة بالكامل لاستقبال حفلات الزفاف.'),
    coverImage: cover,
    galleryImages: strArr(b.galleryImages, [cover]),
    videoUrl: str(b.videoUrl),
    contactPhone: '',
    status: user.role === 'admin' ? 'approved' : 'pending',
    featured: false,
    avgRating: 0,
    reviewsCount: 0,
    createdAt: nowIso(),
  });
  await setDoc(doc(d, 'venues', id), rec);
  if (user.role !== 'admin') void startProviderTrial(user.id);
  if (rec.status === 'pending')
    await notifyAdmins({
      titleAr: 'طلب اعتماد قاعة جديدة',
      bodyAr: `أضاف "${user.name}" قاعة "${rec.titleAr}" وهي بانتظار موافقة الإدارة قبل النشر.`,
      kind: 'approval',
    });
  return { venue: rec };
});

function occasionsOf(v: unknown): Array<'wedding' | 'engagement'> {
  const arr = Array.isArray(v) ? v : [];
  const out = (['wedding', 'engagement'] as const).filter((o) => arr.includes(o));
  return out.length ? [...out] : ['wedding', 'engagement'];
}
route('GET', '/api/photographers', async ({ query: q }) => ({
  photographers: await listListings<PhotographerRecord>('photographers', q.get('all') === '1'),
}));
route('GET', '/api/photographers/([^/]+)', async ({ params }) => {
  const photographer = await getListing<PhotographerRecord>(
    'photographers',
    params[0],
    'المصور غير موجود.',
    'ملف المصور قيد المراجعة الإدارية حاليًا.'
  );
  const { db: d0 } = requireDb();
  photographer.albums = await Promise.all(
    (photographer.albums || []).map(async (al) => {
      if (al.photos && al.photos.length) return al;
      try {
        const sn = await getDoc(doc(d0, 'photographers', photographer.id, 'albumPhotos', al.id));
        return { ...al, photos: sn.exists() ? ((sn.data() as { photos?: string[] }).photos || []) : [] };
      } catch {
        return { ...al, photos: [] };
      }
    })
  );
  return { photographer, reviews: await reviewsFor('photographer', photographer.id) };
});
route('POST', '/api/photographers', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  await needTrack(user, 'photographer', 'هذه الإضافة مخصصة لحسابات المصورين أو من لديهم باقة «الشاملة».');
  if (!str(b.displayName)) fail('يرجى إدخال اسم المصور أو الاستوديو.');
  await needListingSlot('photographers', user);
  const cover = str(b.coverImage, '/src/assets/images/velora_photographer_couple_1795424759634.jpg');
  const id = newId('photo');
  const city = str(b.city, 'القاهرة');
  const albumPhotos0 = strArr(b.albumPhotos, [cover]);
  const rec: PhotographerRecord = clean({
    id,
    ownerId: user.id,
    displayName: str(b.displayName),
    occasions: occasionsOf(b.occasions),
    specialtyAr: str(b.specialtyAr, 'تصوير أفراح سينمائي'),
    city,
    studioLocation: str(b.studioLocation, 'القاهرة'),
    yearsExperience: Math.max(1, num(b.yearsExperience, 5)),
    workingHours: str(b.workingHours, '11:00 ص - 10:00 م'),
    startingPrice: Math.max(1000, num(b.startingPrice, 12000)),
    discountPercent: Math.min(80, Math.max(0, Number(b.discountPercent) || 0)),
    bioAr: str(b.bioAr, 'توثيق احترافي لأجمل لحظات الزفاف.'),
    equipmentAr: str(b.equipmentAr, 'كاميرات Full-Frame وعدسات سينمائية'),
    shootingTypes: strArr(b.shootingTypes, ['فوتو سيشن', 'تغطية الحفل']),
    avatarUrl: await variantDataUrl(str(b.avatarUrl, cover), 192, 0.75, true),
    coverImage: await variantDataUrl(cover, 760, 0.7),
    videoReelUrl: str(b.videoReelUrl),
    albums: [
      {
        id: newId('album'),
        photographerId: id,
        titleAr: str(b.albumTitleAr, 'ألبوم الأعمال المختارة'),
        descriptionAr: str(b.albumDescriptionAr, 'مختارات من أحدث جلسات الزفاف والخطوبة.'),
        sessionDate: nowIso().slice(0, 10),
        locationAr: city,
        photos: [],
        photoCount: albumPhotos0.length,
      },
    ],
    contactPhone: '',
    status: 'approved',
    featured: false,
    avgRating: 0,
    reviewsCount: 0,
    createdAt: nowIso(),
  });
  await setDoc(doc(d, 'photographers', id), rec);
  await setDoc(doc(d, 'photographers', id, 'albumPhotos', rec.albums[0].id), { photos: albumPhotos0, createdAt: nowIso() });
  rec.albums[0].photos = albumPhotos0;
  if (user.role !== 'admin') void startProviderTrial(user.id);
  if (user.role !== 'admin')
    await notifyAdmins({
      titleAr: 'مصور جديد اتنشر تلقائيًا',
      bodyAr: `المصور "${rec.displayName}" أضاف ملفه وتم نشره مباشرة للعملاء (اعتماد تلقائي).`,
      kind: 'approval',
    });
  return { photographer: rec };
});
route('POST', '/api/photographers/([^/]+)/gallery-notice', async ({ params }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const snap = await getDoc(doc(d, 'photographers', params[0]));
  if (!snap.exists() || (snap.data() as { ownerId?: string }).ownerId !== user.id) return { ok: false };
  await notifyAdmins({
    titleAr: 'صورة جديدة بانتظار المراجعة في معرض مصور',
    bodyAr: `المصور "${String((snap.data() as { displayName?: string }).displayName || '')}" رفع صورة جديدة وهي بانتظار المراجعة قبل ما تظهر للعملاء.`,
    kind: 'approval',
  });
  return { ok: true };
});
route('POST', '/api/photographers/([^/]+)/albums', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const ref = doc(d, 'photographers', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('المصور غير موجود.');
  const ph = snap.data() as PhotographerRecord;
  if (ph.ownerId !== user.id && user.role !== 'admin') fail('لا تملك صلاحية تعديل ألبومات هذا المصور.');
  if (user.role !== 'admin') fail('الألبومات الجديدة تُعتمد من الإدارة. أضف صورك في معرض الصور وسيتم اعتمادها.');
  const photos = Array.isArray(b.photos) ? (b.photos as string[]) : [];
  if (!str(b.titleAr) || photos.length === 0) fail('يرجى إدخال عنوان الألبوم وإرفاق صورة واحدة على الأقل.');
  if (user.role !== 'admin') {
    const lim = await ownerLimits('photographers', user.id);
    const total = (ph.albums || []).reduce((n, a) => n + (a.photos?.length || 0), 0);
    if ((ph.albums || []).length >= lim.albums)
      fail(`باقتك تسمح بـ ${lim.albums} ألبوم فقط. رقّ باقتك لإضافة ألبومات أكثر.`);
    if (total + photos.length > lim.photos)
      fail(`باقتك تسمح بـ ${lim.photos} صورة في المعرض (لديك ${total}). رقّ باقتك لإضافة صور أكثر.`);
  }
  const albumId = newId('album');
  await setDoc(doc(d, 'photographers', ph.id, 'albumPhotos', albumId), { photos, createdAt: nowIso() });
  const meta = {
    id: albumId,
    photographerId: ph.id,
    titleAr: str(b.titleAr),
    descriptionAr: str(b.descriptionAr),
    sessionDate: str(b.sessionDate, nowIso().slice(0, 10)),
    locationAr: str(b.locationAr, ph.city),
    photos: [] as string[],
    photoCount: photos.length,
  };
  await updateDoc(ref, { albums: clean([...(ph.albums || []), meta]) });
  return { photographer: { ...ph, albums: [...(ph.albums || []), { ...meta, photos }] } };
});

route('GET', '/api/services', async ({ query: q }) => ({
  services: await listListings<ServiceRecord>('services', q.get('all') === '1'),
}));
route('GET', '/api/services/([^/]+)', async ({ params }) => {
  const service = await getListing<ServiceRecord>(
    'services',
    params[0],
    'الخدمة غير موجودة.',
    'هذه الخدمة قيد المراجعة الإدارية.'
  );
  return { service, reviews: await reviewsFor('service', service.id) };
});
route('POST', '/api/services', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  await needTrack(user, 'service_provider', 'هذه الإضافة مخصصة لحسابات مقدمي الخدمات أو من لديهم باقة «الشاملة».');
  if (!str(b.titleAr)) fail('يرجى إدخال عنوان الخدمة.');
  const cat = str(b.category, 'decor');
  const pubPhone = DIRECT_CONTACT_CATEGORIES.includes(cat) ? egyptMobile(str(b.contactPhone)) : '';
  if (DIRECT_CONTACT_CATEGORIES.includes(cat) && !pubPhone) fail('رقم الموبايل مطلوب لهذا النوع من الخدمات (رقم مصري صحيح، مثال 01012345678).');
  await needListingSlot('services', user);
  const cover = str(b.coverImage, '/src/assets/images/velora_service_floral_kosha_1795424758988.jpg');
  const id = newId('service');
  const rec: ServiceRecord = clean({
    id,
    ownerId: user.id,
    providerName: user.name,
    category: str(b.category, 'decor') as ServiceCategoryKey,
    occasions: occasionsOf(b.occasions),
    titleAr: str(b.titleAr),
    city: str(b.city, 'القاهرة'),
    area: str(b.area, str(b.city, 'القاهرة')),
    startingPrice: Math.max(500, num(b.startingPrice, 8000)),
    discountPercent: Math.min(80, Math.max(0, Number(b.discountPercent) || 0)),
    workingHours: str(b.workingHours, '10:00 ص - 9:00 م'),
    descriptionAr: str(b.descriptionAr, 'خدمة زفاف متكاملة بأعلى معايير الجودة.'),
    packagesAr: strArr(b.packagesAr, ['باقة أساسية متكاملة']),
    coverImage: cover,
    galleryImages: strArr(b.galleryImages, [cover]),
    videoUrl: str(b.videoUrl),
    contactPhone: pubPhone,
    status: user.role === 'admin' ? 'approved' : 'pending',
    featured: false,
    avgRating: 0,
    reviewsCount: 0,
    createdAt: nowIso(),
  });
  await setDoc(doc(d, 'services', id), rec);
  if (user.role !== 'admin') void startProviderTrial(user.id);
  if (rec.status === 'pending')
    await notifyAdmins({
      titleAr: 'طلب اعتماد خدمة جديدة',
      bodyAr: `أضاف "${user.name}" خدمة "${rec.titleAr}" وبانتظار موافقة الإدارة.`,
      kind: 'approval',
    });
  return { service: rec };
});

// ----- customer requests -----

const PROVIDER_ROLES = ['venue_owner', 'photographer', 'service_provider'];

route('GET', '/api/requests/([^/]+)/replies', async ({ params }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const col = collection(d, 'requests', params[0], 'replies');
  if (PROVIDER_ROLES.includes(user.role)) {
    const mine = await getDoc(doc(col, user.id));
    // a provider may also be the requester of this request
    const asClient = await getDocs(query(col, where('clientId', '==', user.id)));
    const list = asClient.docs.map((x) => x.data() as RequestReplyRecord);
    if (mine.exists() && !list.find((r) => r.id === user.id)) list.push(mine.data() as RequestReplyRecord);
    return { replies: list.sort(byNewest) };
  }
  const snap = await getDocs(query(col, where('clientId', '==', user.id)));
  return { replies: snap.docs.map((x) => x.data() as RequestReplyRecord).sort(byNewest) };
});

route('POST', '/api/requests/([^/]+)/replies', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  if (!PROVIDER_ROLES.includes(user.role)) fail('الرد على الطلبات متاح لمقدمي الخدمات فقط.');
  const reqSnap = await getDoc(doc(d, 'requests', params[0]));
  if (!reqSnap.exists()) fail('هذا الطلب غير موجود.');
  const req = reqSnap.data() as CustomerRequestRecord;
  if (req.clientId === user.id) fail('لا يمكنك الرد على طلبك أنت.');
  if (req.status !== 'open') fail('هذا الطلب لم يعد مفتوحًا.');
  const price = Math.round(num(b.priceEgp, -1));
  if (!(price >= 0 && price <= 10000000)) fail('يرجى إدخال سعر صحيح بالجنيه.');
  const note = str(b.noteAr).slice(0, 600);
  if (!note) fail('اكتب رسالة قصيرة للعميل.');
  let serviceId: string | undefined;
  let serviceTitle: string | undefined;
  if (str(b.serviceId)) {
    const sv = await getDoc(doc(d, 'services', str(b.serviceId)));
    if (sv.exists() && (sv.data() as ServiceRecord).ownerId === user.id) {
      serviceId = sv.id;
      serviceTitle = (sv.data() as ServiceRecord).titleAr;
    }
  }
  const ref = doc(d, 'requests', params[0], 'replies', user.id);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    const cur = existing.data() as RequestReplyRecord;
    if (cur.status !== 'sent') fail('تم الرد على هذا الطلب وتحديد حالته بالفعل.');
    await updateDoc(ref, clean({
      priceEgp: price, noteAr: note, serviceId: serviceId ?? '', serviceTitle: serviceTitle ?? '',
      providerPhone: '', updatedAt: nowIso(),
    }));
    return { reply: { ...cur, priceEgp: price, noteAr: note } };
  }
  const rec: RequestReplyRecord = clean({
    id: user.id,
    requestId: params[0],
    clientId: req.clientId,
    providerId: user.id,
    providerName: user.name,
    providerRole: user.role,
    serviceId,
    serviceTitle,
    priceEgp: price,
    noteAr: note,
    status: 'sent',
    createdAt: nowIso(),
  });
  await setDoc(ref, rec);
  await notify({
    userId: req.clientId,
    titleAr: 'وصلك عرض على طلبك',
    bodyAr: `أرسل "${user.name}" عرضًا بسعر ${price} جنيه على طلبك "${req.titleAr}".`,
    kind: 'system',
  });
  return { reply: rec };
});

route('DELETE', '/api/requests/([^/]+)/replies', async ({ params }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  await deleteDoc(doc(d, 'requests', params[0], 'replies', user.id));
  return { ok: true };
});

route('POST', '/api/requests/([^/]+)/replies/([^/]+)/status', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const status = str(b.status);
  if (status !== 'accepted' && status !== 'ignored') fail('حالة غير صحيحة.');
  const ref = doc(d, 'requests', params[0], 'replies', params[1]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('هذا العرض غير موجود.');
  const rep = snap.data() as RequestReplyRecord;
  if (rep.clientId !== user.id) fail('هذا العرض ليس على طلبك.');
  await updateDoc(ref, { status, updatedAt: nowIso() });
  if (status === 'accepted') {
    await notify({
      userId: rep.providerId,
      titleAr: 'تم قبول عرضك',
      bodyAr: `قبل ${user.name} عرضك. تواصل معه لإتمام الاتفاق.`,
      kind: 'system',
    });
  }
  return { reply: { ...rep, status } };
});

route('GET', '/api/requests', async ({ query: q }) => {
  const user = await currentUser();
  if (!user) return { requests: [] };
  const section = q.get('section');
  let list: CustomerRequestRecord[];
  if (user.role === 'admin' || user.role === 'venue_owner' || user.role === 'photographer' || user.role === 'service_provider') {
    list = await readAll<CustomerRequestRecord>('requests');
  } else {
    list = await readAll<CustomerRequestRecord>('requests', ['clientId', '==', user.id]);
  }
  return { requests: list.filter((r) => !section || r.requestSection === section).sort(byNewest) };
});
route('POST', '/api/requests', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const section = str(b.requestSection) as TargetEntityType;
  if (!['venue', 'photographer', 'service'].includes(section)) fail('يرجى تحديد قسم الطلب الصحيح.');
  if (!str(b.titleAr) || !str(b.eventDate)) fail('يرجى إدخال عنوان الطلب وتاريخ المناسبة المطلوب.');
  const id = newId('req');
  const rec: CustomerRequestRecord = clean({
    id,
    ...(activeWid() ? { weddingId: activeWid() } : {}),
    clientId: user.id,
    clientName: user.name,
    clientPhone: '',
    requestSection: section,
    serviceCategory: b.serviceCategory ? (str(b.serviceCategory) as ServiceCategoryKey) : undefined,
    titleAr: str(b.titleAr),
    eventDate: str(b.eventDate),
    city: str(b.city, 'القاهرة'),
    area: str(b.area),
    guestsCount: Math.max(10, num(b.guestsCount, 150)),
    budgetEgp: Math.max(1000, num(b.budgetEgp, 25000)),
    preferredType: str(b.preferredType),
    requestedServices: strArr(b.requestedServices, []),
    notesAr: str(b.notesAr),
    status: 'open',
    createdAt: nowIso(),
  });
  await setDoc(doc(d, 'requests', id), rec);
  // Contact number lives in a private sub-document: only the requester and admin can read it.
  await setDoc(doc(d, 'requests', id, 'private', 'contact'), { clientId: user.id, phone: user.phone || '' });
  await notifyAdmins({
    titleAr: 'طلب عميل جديد',
    bodyAr: `أضاف "${user.name}" طلبًا جديدًا في قسم ${section === 'venue' ? 'القاعات' : section === 'photographer' ? 'المصورين' : 'الخدمات'}.`,
    kind: 'system',
  });
  return { request: rec };
});

// ----- guest requests (no account): same collection and record shape, plus a guest marker -----
route('POST', '/api/requests/guest', async ({ body: b }) => {
  const { db: d } = requireDb();
  const name = str(b.guestName).trim();
  const phone = str(b.guestPhone).replace(/[^0-9]/g, '');
  const section = str(b.requestSection) as TargetEntityType;
  if (name.length < 3) fail('يرجى إدخال الاسم بالكامل.');
  if (!/^01[0-9]{9}$/.test(phone)) fail('يرجى إدخال رقم موبايل مصري صحيح (01xxxxxxxxx).');
  if (!['venue', 'photographer', 'service'].includes(section)) fail('يرجى تحديد قسم الطلب الصحيح.');
  if (!str(b.eventDate)) fail('يرجى إدخال تاريخ المناسبة.');

  const HOUR = 3600000;
  const guardRef = doc(d, 'requestGuards', phone);
  const guardSnap = await getDoc(guardRef).catch(() => null);
  const nowMs = Date.now();
  const prev = guardSnap && guardSnap.exists() ? (guardSnap.data() as { count?: number; windowStartMs?: number; windowStart?: unknown }) : null;
  const inWindow = !!prev && typeof prev.windowStartMs === 'number' && nowMs - prev.windowStartMs < HOUR;
  if (inWindow && (prev!.count || 0) >= 3) {
    fail('تم إرسال الحد الأقصى من الطلبات من الرقم ده خلال آخر ساعة. جرّب بعد شوية.');
  }

  const id = newId('req');
  const rec: CustomerRequestRecord = clean({
    id,
    guest: true,
    clientId: 'guest',
    clientName: name,
    clientPhone: '',
    requestSection: section,
    titleAr: str(b.titleAr),
    eventDate: str(b.eventDate),
    city: str(b.city, 'القاهرة'),
    area: str(b.area),
    guestsCount: Math.max(0, num(b.guestsCount, 0)),
    budgetEgp: Math.max(0, num(b.budgetEgp, 0)),
    preferredType: str(b.preferredType),
    requestedServices: strArr(b.requestedServices, []),
    notesAr: str(b.notesAr),
    guideCardId: str(b.guideCardId),
    status: 'open',
    createdAt: nowIso(),
  });

  const batch = writeBatch(d);
  batch.set(doc(d, 'requests', id), rec);
  batch.set(doc(d, 'requests', id, 'private', 'contact'), { clientId: 'guest', phone });
  batch.set(guardRef, inWindow
    ? { count: (prev!.count || 0) + 1, windowStartMs: prev!.windowStartMs, windowStart: prev!.windowStart }
    : { count: 1, windowStartMs: nowMs, windowStart: serverTimestamp() });
  await batch.commit();
  return { request: rec };
});

// ----- availability (date holds are public "slot" markers) -----

type Slot = { id: string; targetType: TargetEntityType; targetId: string; date: string; bookingId: string };

const slotId = (t: string, id: string, date: string) => `${t}_${id}_${date}`;

async function slotsOn(date: string): Promise<Slot[]> {
  return readAll<Slot>('slots', ['date', '==', date]);
}

route('GET', '/api/availability', async ({ query: q }) => {
  const date = (q.get('date') || '').trim().slice(0, 10);
  if (!date) fail('يرجى تمرير التاريخ المطلوب فحصه.');
  const slots = await slotsOn(date);
  const targetType = q.get('targetType') as TargetEntityType | null;
  const targetId = q.get('targetId') || '';
  return {
    date,
    reservedVenueIds: slots.filter((s) => s.targetType === 'venue').map((s) => s.targetId),
    reservedPhotographerIds: slots.filter((s) => s.targetType === 'photographer').map((s) => s.targetId),
    specificAvailable:
      targetType && targetId
        ? targetType === 'service' || !slots.some((s) => s.targetType === targetType && s.targetId === targetId)
        : undefined,
  };
});

route('GET', '/api/availability/calendar', async ({ query: q }) => {
  const targetType = q.get('targetType');
  const targetId = (q.get('targetId') || '').trim();
  if ((targetType !== 'venue' && targetType !== 'photographer') || !targetId) return { dates: [] };
  const slots = await readAll<Slot>('slots', ['targetId', '==', targetId]);
  return {
    dates: slots
      .filter((s) => s.targetType === targetType)
      .map((s) => ({ date: s.date, manual: s.bookingId === 'manual' })),
  };
});
route('POST', '/api/availability/block', async ({ body: b }) => {
  const user = await needUser();
  const { db: d } = requireDb();
  const targetType = b.targetType as TargetEntityType;
  const targetId = str(b.targetId);
  const date = str(b.date).slice(0, 10);
  if ((targetType !== 'venue' && targetType !== 'photographer') || !targetId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('بيانات اليوم غير صحيحة.');
  const col = targetType === 'venue' ? 'venues' : 'photographers';
  const listing = await getDoc(doc(d, col, targetId));
  if (!listing.exists()) fail('الإعلان غير موجود.');
  if ((listing.data() as { ownerId?: string }).ownerId !== user.id && user.role !== 'admin') fail('تقدر تعدل أيام إعلانك فقط.');
  const id = slotId(targetType, targetId, date);
  const ref = doc(d, 'slots', id);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    if ((existing.data() as Slot).bookingId !== 'manual') fail('اليوم ده محجوز بحجز مؤكد، مينفعش يتفتح من هنا.');
    await deleteDoc(ref);
    return { blocked: false, date };
  }
  const slot: Slot = { id, targetType, targetId, date, bookingId: 'manual' };
  await setDoc(ref, slot);
  return { blocked: true, date };
});

// ----- bookings -----

async function bookingsForUser(user: UserProfile): Promise<BookingRecord[]> {
  if (user.role === 'admin') return (await readAll<BookingRecord>('bookings')).sort(byNewest);
  const mine = await readAll<BookingRecord>('bookings', ['clientId', '==', user.id]);
  const incoming = await readAll<BookingRecord>('bookings', ['providerOwnerId', '==', user.id]);
  const map = new Map<string, BookingRecord>();
  [...mine, ...incoming].forEach((b) => map.set(b.id, b));
  return [...map.values()].sort(byNewest);
}

async function getBooking(id: string): Promise<BookingRecord> {
  const { db: d } = requireDb();
  let snap;
  try {
    snap = await getDoc(doc(d, 'bookings', id));
  } catch {
    return fail('الحجز غير موجود.');
  }
  if (!snap.exists()) return fail('الحجز غير موجود.');
  return snap.data() as BookingRecord;
}

async function syncSlot(b: BookingRecord) {
  if (b.targetType === 'service') return;
  const { db: d } = requireDb();
  const id = slotId(b.targetType, b.targetId, b.eventDate);
  const blocking = ['confirmed', 'provider_approved', 'admin_approved'].includes(b.status);
  try {
    if (blocking) {
      const slot: Slot = { id, targetType: b.targetType, targetId: b.targetId, date: b.eventDate, bookingId: b.id };
      await setDoc(doc(d, 'slots', id), slot);
    } else {
      const existing = await getDoc(doc(d, 'slots', id));
      if (existing.exists() && (existing.data() as Slot).bookingId === b.id) await deleteDoc(doc(d, 'slots', id));
    }
  } catch {
    // Slot sync is best-effort; the booking itself is already saved.
  }
}

route('GET', '/api/bookings', async () => ({ bookings: await bookingsForUser(await needUser()) }));

route('POST', '/api/bookings', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const targetType = b.targetType as TargetEntityType | undefined;
  const targetId = str(b.targetId);
  const eventDate = str(b.eventDate).slice(0, 10);
  if (!targetType || !targetId || !eventDate) fail('يرجى تحديد الجهة المطلوبة وتاريخ المناسبة.');
  const col = targetType === 'venue' ? 'venues' : targetType === 'photographer' ? 'photographers' : 'services';
  const snap = await getDoc(doc(d, col, targetId));
  if (!snap.exists() || (snap.data() as { status: string }).status !== 'approved')
    fail('هذه الجهة غير متاحة حاليًا.');
  const t = snap.data() as VenueRecord & PhotographerRecord & ServiceRecord;
  const targetTitle = t.titleAr || t.displayName;
  const base = t.pricePerEvent ?? t.startingPrice ?? 0;
  const topTier = t.membershipTier === 'royal' || t.membershipTier === 'platinum';
  const slots = await slotsOn(eventDate);
  // Clash protection is a Royal/Platinum plan feature: Starter listings allow parallel requests.
  if (
    topTier &&
    hasBookingConflict(
      slots.map((s) => ({ targetType: s.targetType, targetId: s.targetId, eventDate: s.date, status: 'confirmed' as const })),
      targetType!,
      targetId,
      eventDate
    )
  )
    fail('عذرًا، هذا التاريخ محجوز مسبقًا لهذه الجهة. يرجى اختيار تاريخ آخر متاح.');
  const id = newId('booking');
  const rec: BookingRecord = clean({
    id,
    clientId: user.id,
    clientName: user.name,
    providerOwnerId: t.ownerId,
    targetType: targetType!,
    targetId,
    targetTitle,
    targetImage: t.coverImage,
    eventDate,
    guestsCount: Math.max(10, num(b.guestsCount, 150)),
    estimatedTotalEgp: computeEffectivePrice(base, t.discountPercent || 0),
    paymentMode: 'offline_agreement',
    notes: str(b.notes),
    providerApproved: false,
    adminApproved: false,
    status: 'pending',
    providerNote: '',
    adminNote: '',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  await setDoc(doc(d, 'bookings', id), rec);
  try {
    await setDoc(doc(d, 'bookings', id, 'private', 'contact'), { clientId: user.id, phone: user.phone || '' });
  } catch { /* phone mirror is best-effort; admin can still see the account phone */ }
  // Instant booking notifications are a Royal/Platinum plan feature.
  if (topTier)
    await notify({
      userId: rec.providerOwnerId,
      titleAr: 'طلب حجز جديد بانتظار موافقتك',
      bodyAr: `قدّم "${user.name}" طلب حجز على "${targetTitle}" بتاريخ ${eventDate}.`,
      kind: 'booking',
      relatedRoute: 'bookings',
    });
  await notifyAdmins({
    titleAr: 'حجز جديد يتطلب المراجعة الإدارية',
    bodyAr: `طلب حجز على "${targetTitle}" بتاريخ ${eventDate} من العميل "${user.name}".`,
    kind: 'booking',
  });
  return { booking: rec };
});

async function decideBooking(
  id: string,
  actor: 'provider' | 'admin' | 'cancel',
  decision: 'approve' | 'reject' | 'cancel',
  note: string
): Promise<BookingRecord> {
  const { db: d } = requireDb();
  const cur = await getBooking(id);
  if (decision === 'approve' && cur.targetType !== 'service') {
    const tcol = cur.targetType === 'venue' ? 'venues' : 'photographers';
    const tsnap = await getDoc(doc(d, tcol, cur.targetId));
    const tt = tsnap.exists() ? (tsnap.data() as { membershipTier?: string }).membershipTier : undefined;
    if ((tt === 'royal' || tt === 'platinum') && (await slotsOn(cur.eventDate)).some((s) => s.targetType === cur.targetType && s.targetId === cur.targetId && s.bookingId !== cur.id))
      fail('يوجد حجز مؤكد بالفعل في نفس التاريخ.');
  }
  let providerApproved = cur.providerApproved;
  let adminApproved = cur.adminApproved;
  let providerNote = cur.providerNote;
  let adminNote = cur.adminNote;
  let rejected = false;
  const cancelled = actor === 'cancel' || decision === 'cancel';
  if (!cancelled && actor === 'provider') {
    providerNote = note;
    providerApproved = decision === 'approve';
    rejected = decision === 'reject';
  } else if (!cancelled && actor === 'admin') {
    adminNote = note;
    adminApproved = decision === 'approve';
    rejected = decision === 'reject';
  }
  const status = resolveNextBookingStatus({ providerApproved, adminApproved, rejected, cancelled });
  const next: BookingRecord = { ...cur, providerApproved, adminApproved, providerNote, adminNote, status, updatedAt: nowIso() };
  await updateDoc(doc(d, 'bookings', id), clean({ providerApproved, adminApproved, providerNote, adminNote, status, updatedAt: next.updatedAt }));
  await syncSlot(next);
  return next;
}

route('POST', '/api/bookings/([^/]+)/provider-action', async ({ params, body }) => {
  const user = await needUser();
  const cur = await getBooking(params[0]);
  if (cur.providerOwnerId !== user.id && user.role !== 'admin')
    fail('هذا الإجراء مخصص لمقدم الخدمة المعني بهذا الحجز فقط.');
  const decision = body.decision as 'approve' | 'reject';
  if (decision !== 'approve' && decision !== 'reject') fail('القرار غير صالح.');
  const note = str(body.note);
  const u = await decideBooking(params[0], 'provider', decision, note);
  await notify({
    userId: u.clientId,
    titleAr:
      u.status === 'confirmed' ? 'تم تأكيد حجزك نهائيًا' : decision === 'approve' ? 'وافق مقدم الخدمة على حجزك' : 'اعتذر مقدم الخدمة عن الحجز',
    bodyAr:
      u.status === 'confirmed'
        ? `اكتملت موافقة مقدم الخدمة والإدارة على حجز "${u.targetTitle}" بتاريخ ${u.eventDate}.`
        : decision === 'approve'
          ? `وافق مقدم الخدمة على "${u.targetTitle}" (${u.eventDate}) بانتظار اعتماد الإدارة النهائي.`
          : `تم رفض الحجز على "${u.targetTitle}". ${note}`,
    kind: 'booking',
    relatedRoute: 'bookings',
  });
  return { booking: u };
});

route('POST', '/api/bookings/([^/]+)/admin-action', async ({ params, body }) => {
  const admin = await needAdmin();
  const decision = body.decision as 'approve' | 'reject';
  if (decision !== 'approve' && decision !== 'reject') fail('القرار غير صالح.');
  const u = await decideBooking(params[0], 'admin', decision, str(body.note));
  await audit(admin, `قرار إداري (${decision}) على الحجز ${u.targetTitle}`, 'booking', u.id);
  await notify({
    userId: u.clientId,
    titleAr: u.status === 'confirmed' ? 'تم تأكيد الحجز نهائيًا' : decision === 'approve' ? 'وافقت الإدارة مبدئيًا على الحجز' : 'تم رفض الحجز إداريًا',
    bodyAr:
      u.status === 'confirmed'
        ? `حجزك في "${u.targetTitle}" بتاريخ ${u.eventDate} مؤكد الآن بالكامل.`
        : decision === 'approve'
          ? `وافقت الإدارة على حجز "${u.targetTitle}" بانتظار موافقة مقدم الخدمة.`
          : `تم رفض حجز "${u.targetTitle}" من الإدارة.`,
    kind: 'booking',
    relatedRoute: 'bookings',
  });
  await notify({
    userId: u.providerOwnerId,
    titleAr: u.status === 'confirmed' ? 'تأكيد نهائي لحجز وارد' : 'تحديث إداري على حجز',
    bodyAr: `الحجز "${u.targetTitle}" بتاريخ ${u.eventDate}: حالته الآن "${u.status}".`,
    kind: 'booking',
    relatedRoute: 'bookings',
  });
  return { booking: u };
});

route('DELETE', '/api/bookings/([^/]+)', async ({ params }) => {
  const user = await needUser();
  const { db: d } = requireDb();
  const cur = await getBooking(params[0]);
  if (cur.clientId !== user.id) fail('تقدر تحذف طلباتك أنت بس.');
  if (cur.status !== 'rejected') fail('الحذف النهائي متاح للطلبات المرفوضة فقط.');
  await deleteDoc(doc(d, 'bookings', params[0]));
  return { deleted: true };
});
route('POST', '/api/bookings/([^/]+)/cancel', async ({ params }) => {
  const user = await needUser();
  const cur = await getBooking(params[0]);
  if (cur.clientId !== user.id && user.role !== 'admin') fail('لا تملك صلاحية إلغاء هذا الحجز.');
  const u = await decideBooking(params[0], 'cancel', 'cancel', 'ألغى العميل الطلب');
  await notify({
    userId: u.providerOwnerId,
    titleAr: 'إلغاء طلب حجز',
    bodyAr: `قام "${u.clientName}" بإلغاء الحجز على "${u.targetTitle}" بتاريخ ${u.eventDate}.`,
    kind: 'booking',
  });
  return { booking: u };
});

// ----- reviews -----

route('GET', '/api/reviews', async ({ query: q }) => {
  const tt = q.get('targetType') as TargetEntityType | null;
  const ti = q.get('targetId');
  if (!tt || !ti) return { reviews: [] };
  return { reviews: await reviewsFor(tt, ti) };
});
route('POST', '/api/reviews', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const targetType = b.targetType as TargetEntityType | undefined;
  const targetId = str(b.targetId);
  if (!targetType || !targetId || !str(b.commentAr)) fail('يرجى كتابة التقييم واختيار عدد النجوم.');
  const myBookings = await bookingsForUser(user);
  const booking = myBookings.find(
    (x) => x.status === 'confirmed' && x.targetType === targetType && x.targetId === targetId && x.clientId === user.id
  );
  if (!booking) fail('التقييم متاح لمن أكد حجزه مع هذا المقدم فقط.');
  const already = (await readAll<ReviewRecord>('reviews', ['authorId', '==', user.id], ['targetId', '==', targetId])).length;
  if (already) fail('قيّمت هذا المقدم من قبل.');
  const id = 'review_' + booking!.id;
  const rec: ReviewRecord = {
    id,
    bookingId: booking!.id,
    verifiedBooking: true,
    authorId: user.id,
    authorName: user.name,
    targetType: targetType!,
    targetId,
    rating: Math.min(5, Math.max(1, Number(b.rating) || 5)),
    commentAr: str(b.commentAr).slice(0, 1000),
    status: 'pending',
    createdAt: nowIso(),
  };
  await setDoc(doc(d, 'reviews', id), rec);
  await notifyAdmins({
    titleAr: 'تقييم جديد بانتظار الاعتماد',
    bodyAr: `أضاف "${user.name}" تقييمًا جديدًا (${rec.rating} نجوم) وهو قيد المراجعة الإدارية.`,
    kind: 'review',
  });
  return { review: rec };
});

// ----- favorites -----

async function favoritesFor(userId: string) {
  return (await readAll<FavoriteRecord>('favorites', ['userId', '==', userId])).sort(byNewest);
}
route('GET', '/api/favorites', async () => ({ favorites: await favoritesFor((await needUser()).id) }));
route('POST', '/api/favorites/toggle', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const targetType = body.targetType as TargetEntityType | undefined;
  const targetId = str(body.targetId);
  if (!targetType || !targetId) fail('بيانات المفضلة غير مكتملة.');
  const id = `${user.id}_${targetType}_${targetId}`;
  const ref = doc(d, 'favorites', id);
  const existing = (await favoritesFor(user.id)).find((f) => f.id === id);
  let added = false;
  if (existing) {
    await deleteDoc(ref);
  } else {
    const rec: FavoriteRecord = { id, userId: user.id, targetType: targetType!, targetId, createdAt: nowIso() };
    await setDoc(ref, rec);
    added = true;
  }
  return { added, favorites: await favoritesFor(user.id) };
});

// ----- notifications -----

async function notificationsFor(user: UserProfile): Promise<NotificationRecord[]> {
  const own = await readAll<NotificationRecord>('notifications', ['userId', '==', user.id]);
  const shared = user.role === 'admin' ? await readAll<NotificationRecord>('notifications', ['userId', '==', 'admin']) : [];
  return [...own, ...shared].sort(byNewest).slice(0, 100);
}
route('GET', '/api/notifications', async () => ({ notifications: await notificationsFor(await needUser()) }));
route('POST', '/api/notifications/read', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const list = await notificationsFor(user);
  const targets = body.id ? list.filter((n) => n.id === body.id) : list.filter((n) => !n.isRead);
  const batch = writeBatch(d);
  targets.forEach((n) => batch.update(doc(d, 'notifications', n.id), { isRead: true }));
  if (targets.length) await batch.commit();
  return { notifications: list.map((n) => (targets.some((t) => t.id === n.id) ? { ...n, isRead: true } : n)) };
});

// ----- invitations -----

const DEFAULT_PRICES = (): Record<InvitationDesignId, number> => {
  const out = {} as Record<InvitationDesignId, number>;
  (Object.keys(INVITATION_DESIGNS) as InvitationDesignId[]).forEach((k) => {
    out[k] = INVITATION_DESIGNS[k].priceEgp;
  });
  return out;
};

async function getPrices(): Promise<Record<InvitationDesignId, number>> {
  const { db: d } = requireDb();
  try {
    const snap = await getDoc(doc(d, 'config', 'invitationPricing'));
    if (snap.exists()) return { ...DEFAULT_PRICES(), ...(snap.data().templatePrices || {}) };
  } catch {
    // fall through
  }
  return DEFAULT_PRICES();
}

async function rsvpsOf(slug: string, withPrivate: boolean): Promise<InvitationRsvpRecord[]> {
  const { db: d } = requireDb();
  const snap = await getDocs(collection(d, 'invitations', slug, 'rsvps'));
  const list = snap.docs.map((x) => x.data() as InvitationRsvpRecord);
  if (withPrivate) {
    try {
      const priv = await getDocs(collection(d, 'invitations', slug, 'rsvp_private'));
      const phones = new Map(priv.docs.map((x) => [x.id, String(x.data().guestPhone || '')]));
      list.forEach((r) => {
        r.guestPhone = phones.get(r.id) || '';
      });
    } catch {
      // ignore
    }
  }
  return list.sort(byNewest);
}

route('GET', '/api/invitation-pricing', async () => ({ templatePrices: await getPrices() }));

route('GET', '/api/invitations', async () => {
  const user = await currentUser();
  if (!user) return { invitations: [] };
  const list =
    user.role === 'admin'
      ? await readAll<ElectronicInvitationRecord>('invitations')
      : await readAll<ElectronicInvitationRecord>('invitations', ['ownerId', '==', user.id]);
  const withStats = await Promise.all(
    list.map(async (inv) => ({ ...inv, stats: summarizeInvitationRsvps(await rsvpsOf(inv.slug, false)) }))
  );
  return { invitations: withStats.sort(byNewest) };
});

route('POST', '/api/invitations', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  if (!str(b.groomName) || !str(b.brideName) || !str(b.weddingDate) || !str(b.venueName))
    fail('يرجى إدخال اسم العريس، اسم العروسة، تاريخ الفرح، واسم القاعة.');
  let slug = sanitizeSlug(`${str(b.groomName)}-${str(b.brideName)}`);
  if ((await getDoc(doc(d, 'invitations', slug))).exists()) {
    slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  }
  const prices = await getPrices();
  const designId = (str(b.designId, 'floral') in INVITATION_DESIGNS ? str(b.designId, 'floral') : 'floral') as InvitationDesignId;
  // A live groom/bride subscription (or the admin) covers all designs: the card is active at once.
  let covered = user.role === 'admin';
  let trialStart = 0;
  {
    const us = await getDoc(doc(d, 'users', user.id));
    const ud = us.data() as { clientUntilMs?: number; trialStartMs?: number; premiumUntilMs?: number } | undefined;
    if (PREMIUM_DESIGN_IDS.includes(designId) && user.role !== 'admin' && !(Number(ud?.premiumUntilMs || 0) > Date.now()) && !isTrialLive(Number(ud?.trialStartMs || 0)))
      fail('برجاء الاشتراك في باقة بريميوم (1000 ج.م)');
    if (!covered) covered = Number(ud?.clientUntilMs || 0) > Date.now();
    trialStart = Number(ud?.trialStartMs || 0);
  }
  const trial = !covered && isTrialLive(trialStart);
  const price = covered || trial ? 0 : prices[designId] ?? 0;
  const rec: ElectronicInvitationRecord = clean({
    id: slug,
    ...(activeWid() ? { weddingId: activeWid() } : {}),
    ownerId: user.id,
    slug,
    designId,
    designPriceEgp: price,
    paymentStatus: price > 0 ? 'pending' : 'free',
    groomName: str(b.groomName),
    brideName: str(b.brideName),
    weddingDate: str(b.weddingDate),
    weddingTime: str(b.weddingTime, '20:00'),
    venueName: str(b.venueName),
    mapUrl: str(b.mapUrl, 'https://maps.google.com/?q=30.0444,31.2357'),
    invitationText: str(
      b.invitationText,
      'بقلوب يغمرها الفرح، نتشرف بدعوتكم لحضور حفل زفافنا ومشاركتنا أجمل لحظات العمر.'
    ),
    couplePhoto: str(b.couplePhoto, ''),
    contactPhone: str(b.contactPhone),
    createdAt: nowIso(),
    ...(trial ? { trialCard: true } : {}),
  });
  await setDoc(doc(d, 'invitations', slug), rec);
  return { invitation: rec };
});

route('GET', '/api/invitations/([^/]+)', async ({ params, query: q }) => {
  const { db: d } = requireDb();
  const slug = decodeURIComponent(params[0]);
  let snap;
  try {
    snap = await getDoc(doc(d, 'invitations', slug));
  } catch {
    return fail('انتهت مدة هذه الدعوة، أو أنها بانتظار التفعيل. يرجى التواصل مع صاحب الدعوة.');
  }
  if (!snap.exists()) return fail('رابط الدعوة غير موجود أو تم حذفه.');
  const invitation = snap.data() as ElectronicInvitationRecord;
  // guest page only needs the card itself: skip the profile + RSVP round trips
  if (q.get('lite') === '1') return { invitation, stats: summarizeInvitationRsvps([]), rsvps: [] };
  const user = await currentUser();
  const isOwner = Boolean(user && (user.id === invitation.ownerId || user.role === 'admin'));
  const rsvps = await rsvpsOf(slug, isOwner);
  return { invitation, stats: summarizeInvitationRsvps(rsvps), rsvps };
});

route('POST', '/api/invitations/([^/]+)/rsvp', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const slug = decodeURIComponent(params[0]);
  const exists = await getDoc(doc(d, 'invitations', slug)).catch(() => null);
  if (!exists || !exists.exists()) fail('الدعوة غير موجودة.');
  const response = b.response as 'attending' | 'declined';
  if (!str(b.guestName) || (response !== 'attending' && response !== 'declined'))
    fail('يرجى إدخال اسمك واختيار حالة الحضور.');
  const id = newId('rsvp');
  const pub: InvitationRsvpRecord = {
    id,
    invitationId: slug,
    guestName: str(b.guestName).slice(0, 120),
    guestPhone: '',
    response,
    companionsCount: response === 'attending' ? Math.min(20, Math.max(1, Number(b.companionsCount) || 1)) : 1,
    congratulationMessage: str(b.congratulationMessage).slice(0, 500),
    createdAt: nowIso(),
  };
  const batch = writeBatch(d);
  batch.set(doc(d, 'invitations', slug, 'rsvps', id), pub);
  if (str(b.guestPhone)) {
    batch.set(doc(d, 'invitations', slug, 'rsvp_private', id), { guestPhone: str(b.guestPhone).slice(0, 30) });
  }
  await batch.commit();
  const stats = summarizeInvitationRsvps(await rsvpsOf(slug, false));
  return { rsvp: pub, stats };
});

route('DELETE', '/api/invitations/([^/]+)', async ({ params }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const slug = decodeURIComponent(params[0]);
  const snap = await getDoc(doc(d, 'invitations', slug));
  if (!snap.exists()) fail('الدعوة غير موجودة.');
  if ((snap.data() as ElectronicInvitationRecord).ownerId !== user.id && user.role !== 'admin')
    fail('لا تملك صلاحية حذف هذه الدعوة.');
  await deleteInvitationDeep(slug);
  return { deleted: true };
});

async function deleteInvitationDeep(slug: string) {
  const { db: d } = requireDb();
  const subs = await Promise.all(
    ['rsvps', 'rsvp_private', 'audio', 'album', 'prefs', 'guests'].map((sub) =>
      getDocs(collection(d, 'invitations', slug, sub)).then((snap) => snap.docs)
    )
  );
  const refs = subs.flat().map((x) => x.ref);
  refs.push(doc(d, 'invitations', slug));
  for (let i = 0; i < refs.length; i += 450) {
    const b = writeBatch(d);
    refs.slice(i, i + 450).forEach((r) => b.delete(r));
    await b.commit();
  }
}

// ----- couple workspace -----

const activeWid = (): string => { try { return localStorage.getItem('velora_active_wedding') || ''; } catch { return ''; } };

async function listWeddings(uid: string): Promise<CoupleWorkspaceRecord[]> {
  const { db: d } = requireDb();
  const out: CoupleWorkspaceRecord[] = [];
  const legacy = await getDoc(doc(d, 'workspaces', uid));
  if (legacy.exists()) {
    const g = { ...createDefaultCoupleWorkspace(uid), ...(legacy.data() as Partial<CoupleWorkspaceRecord>), id: 'main' } as CoupleWorkspaceRecord;
    g.coupleTitle = cleanCoupleTitle(g.coupleTitle) || 'فرحي';
    out.push(g);
  }
  const subs = await getDocs(collection(d, 'workspaces', uid, 'weddings'));
  const more = subs.docs.map((x) => {
    const g = { ...createDefaultCoupleWorkspace(uid), ...(x.data() as Partial<CoupleWorkspaceRecord>), id: x.id } as CoupleWorkspaceRecord;
    g.coupleTitle = cleanCoupleTitle(g.coupleTitle) || 'فرحي';
    return g;
  });
  more.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return [...out, ...more];
}

route('GET', '/api/weddings', async () => {
  const user = await needUser();
  return { weddings: await listWeddings(user.id) };
});
route('POST', '/api/weddings/delete', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const id = str(body.id);
  if (!id) fail('فرح غير معروف.');
  if (id === 'main') await deleteDoc(doc(d, 'workspaces', user.id));
  else await deleteDoc(doc(d, 'workspaces', user.id, 'weddings', id));
  return { ok: true };
});
route('POST', '/api/weddings', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const id = newId('wd');
  const base = createDefaultCoupleWorkspace(user.id);
  const next = clean({ ...base, ...body, id: undefined, userId: user.id, createdAt: nowIso(), updatedAt: nowIso() }) as CoupleWorkspaceRecord;
  next.coupleTitle = cleanCoupleTitle(next.coupleTitle) || 'فرحي';
  if (JSON.stringify(next).length > 600_000) fail('بيانات مساحة الفرح كبيرة جدًا.');
  if ((await getDocs(collection(d, 'workspaces', user.id, 'weddings'))).size >= 100) fail('وصلت للحد الأقصى من الأفراح (100).');
  await setDoc(doc(d, 'workspaces', user.id, 'weddings', id), next);
  return { workspace: { ...next, id } };
});
route('PUT', '/api/weddings', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const id = str(body.id);
  if (!id) fail('فرح غير معروف.');
  const ref = id === 'main' ? doc(d, 'workspaces', user.id) : doc(d, 'workspaces', user.id, 'weddings', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? (snap.data() as Partial<CoupleWorkspaceRecord>) : {};
  const next = clean({ ...createDefaultCoupleWorkspace(user.id), ...prev, ...body, id: undefined, userId: user.id, updatedAt: nowIso() }) as CoupleWorkspaceRecord;
  next.coupleTitle = cleanCoupleTitle(next.coupleTitle) || 'فرحي';
  if (JSON.stringify(next).length > 600_000) fail('بيانات مساحة الفرح كبيرة جدًا.');
  await setDoc(ref, next);
  return { workspace: { ...next, id } };
});

route('GET', '/api/workspace', async () => {
  const { db: d } = requireDb();
  const user = await needUser();
  const snap = await getDoc(doc(d, 'workspaces', user.id));
  const base = createDefaultCoupleWorkspace(user.id);
  const got = snap.exists() ? { ...base, ...(snap.data() as Partial<CoupleWorkspaceRecord>) } : base;
  got.coupleTitle = cleanCoupleTitle(got.coupleTitle) || base.coupleTitle;
  return { workspace: got, saved: snap.exists() };
});
route('PUT', '/api/workspace', async ({ body }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const snap = await getDoc(doc(d, 'workspaces', user.id));
  const base = createDefaultCoupleWorkspace(user.id);
  const prev = snap.exists() ? (snap.data() as Partial<CoupleWorkspaceRecord>) : {};
  const next = clean({ ...base, ...prev, ...body, userId: user.id, updatedAt: nowIso() }) as CoupleWorkspaceRecord;
  next.coupleTitle = cleanCoupleTitle(next.coupleTitle) || base.coupleTitle;
  if (JSON.stringify(next).length > 600_000) fail('بيانات مساحة الفرح كبيرة جدًا.');
  await setDoc(doc(d, 'workspaces', user.id), next);
  return { workspace: next };
});

// ----- find your wedding (runs in the browser) -----

route('POST', '/api/find-wedding', async ({ body }) => {
  const governorate = str(body.governorate, 'القاهرة').slice(0, 40);
  const weddingDate = str(body.weddingDate).slice(0, 10);
  const budgetEgp = Math.min(20000000, Math.max(10000, Number(body.budgetEgp) || 150000));
  const guestsCount = Math.min(3000, Math.max(20, Number(body.guestsCount) || 200));
  const valid = ['royal_palace', 'nile_garden', 'modern_chic', 'intimate_boutique', 'classic_heritage'];
  const dreamStyle = (valid.includes(String(body.dreamStyle)) ? body.dreamStyle : 'royal_palace') as never;
  const [venues, photographers, services] = await Promise.all([
    readAll<VenueRecord>('venues', ['status', '==', 'approved']),
    readAll<PhotographerRecord>('photographers', ['status', '==', 'approved']),
    readAll<ServiceRecord>('services', ['status', '==', 'approved']),
  ]);
  const checked = /^\d{4}-\d{2}-\d{2}$/.test(weddingDate);
  const slots = checked ? await slotsOn(weddingDate) : [];
  const reservedVenueIds = slots.filter((s) => s.targetType === 'venue').map((s) => s.targetId);
  const reservedPhotographerIds = slots.filter((s) => s.targetType === 'photographer').map((s) => s.targetId);
  const packages = buildWeddingMatchPackages(
    { governorate, weddingDate, budgetEgp, guestsCount, dreamStyle },
    { venues, photographers, services, reservedVenueIds, reservedPhotographerIds }
  );
  return { packages, availabilityChecked: checked, reservedCount: reservedVenueIds.length + reservedPhotographerIds.length };
});

// ----- subscriptions / payments / reminders (not enabled yet) -----

const PLAN_TIER: Record<string, MembershipFrameTier> = {
  'plan-provider-starter': 'starter',
  'plan-provider-royal': 'royal',
  'plan-provider-platinum': 'platinum',
  'plan-venue-starter': 'starter',
  'plan-venue-royal': 'royal',
  'plan-venue-platinum': 'platinum',
  'plan-photo-starter': 'starter',
  'plan-photo-royal': 'royal',
  'plan-photo-platinum': 'platinum',
  'plan-combo2-starter': 'starter',
  'plan-combo2-royal': 'royal',
  'plan-combo2-platinum': 'platinum',
  'plan-combo3-starter': 'starter',
  'plan-combo3-royal': 'royal',
  'plan-combo3-platinum': 'platinum',
  'plan-client-vip': 'vip_couple',
  'plan-client-premium': 'premium_couple',
};
const CYCLE_DAYS: Record<string, number> = { monthly: 30, quarterly: 91, annual: 365 };

async function readPlans(): Promise<SubscriptionPlanRecord[]> {
  const list = await readAll<SubscriptionPlanRecord>('subscriptionPlans');
  return list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

route('GET', '/api/subscription-plans', async () => ({ plans: (await readPlans()).filter((p) => p.active) }));
route('GET', '/api/subscription-addons', async () => ({ plans: (await readPlans()).filter((p) => p.id.startsWith(ADDON_PREFIX)) }));
route('GET', '/api/subscriptions/mine', async () => {
  const user = await currentUser();
  if (!user) return { subscriptions: [] };
  const list = await readAll<UserSubscriptionRecord>('subscriptions', ['userId', '==', user.id]);
  const out = list.sort(byNewest);
  if (user.role === 'admin') {
    // Verified admin: everything is open, no subscription needed.
    const nowIso = new Date().toISOString();
    out.unshift({
      id: 'admin-all-access', userId: user.id, userName: user.name, userRole: 'admin', planId: 'plan-client-premium',
      planNameAr: 'إدارة VÉLORA · كل الميزات', audience: 'client', billingCycle: 'annual', amountEgp: 0, contactPhone: '',
      businessOrCoupleName: user.name, paymentMethod: 'تفعيل مجاني', paymentReceiptUrl: '', notes: '', status: 'active', adminNote: '',
      startsAt: nowIso, endsAt: new Date(Date.now() + 3650 * 86400000).toISOString(), createdAt: nowIso, updatedAt: nowIso,
    } as UserSubscriptionRecord);
  }
  return { subscriptions: out };
});
route('POST', '/api/subscriptions/request', async ({ body: b }) => {
  const { db: d } = requireDb();
  const user = await needUser();
  const planSnap = await getDoc(doc(d, 'subscriptionPlans', str(b.planId)));
  if (!planSnap.exists()) fail('الباقة غير موجودة.');
  const plan = planSnap.data() as SubscriptionPlanRecord;
  if (!plan.active) fail('هذه الباقة غير متاحة حاليًا.');
  const isCombo = plan.id.startsWith(COMBO_PREFIX);
  let tracks: string[] | undefined;
  if (isCombo) {
    if (!['venue_owner', 'photographer', 'service_provider', 'admin'].includes(user.role)) fail('باقة «الشاملة» لمقدمي الخدمات فقط.');
    const want = plan.id.startsWith('plan-combo3-') ? 3 : 2;
    const all: ProviderTrackKey[] = ['venue', 'photographer', 'services'];
    const picked = Array.isArray(b.tracks) ? all.filter((t) => (b.tracks as unknown[]).includes(t)) : [];
    tracks = want === 3 ? all : picked;
    if (tracks.length !== want) fail(want === 3 ? 'اختر الأنواع الثلاثة.' : 'اختر نوعين بالضبط.');
  } else if (user.role !== 'admin') {
    const pre = ROLE_PLAN_PREFIX[user.role];
    if (!pre || !plan.id.startsWith(pre)) fail('هذه الباقة ليست لنوع حسابك. اختر باقات مسارك فقط، أو باقة «الشاملة» لجمع أكثر من نوع.');
  }
  if (plan.id.startsWith(ADDON_PREFIX) && user.role !== 'admin') {
    const mineSubs = await readAll<UserSubscriptionRecord>('subscriptions', ['userId', '==', user.id]);
    const hasBase = mineSubs.some((x) => x.status === 'active' && x.endsAt && new Date(x.endsAt).getTime() > Date.now() && !x.planId.startsWith(ADDON_PREFIX)
      && (x.planId.startsWith('plan-photo-') || (x.planId.startsWith(COMBO_PREFIX) && (x.tracks || []).includes('photographer'))));
    if (!hasBase) fail('المصور الإضافي يحتاج اشتراك مصور أساسي مفعّل أولًا.');
  }
  const cycle = str(b.billingCycle, 'monthly');
  if (!['monthly', 'quarterly', 'annual'].includes(cycle)) fail('مدة الاشتراك غير صحيحة.');
  const amount = cycle === 'annual' ? plan.annualPriceEgp : cycle === 'quarterly' ? plan.quarterlyPriceEgp : plan.monthlyPriceEgp;
  const payMethod = str(b.paymentMethod);
  const needsProof = amount > 0 && /^(فودافون|انستاباي)/.test(payMethod) && user.role !== 'admin';
  let receipt = '';
  const sender = str(b.paymentSenderNumber).replace(/[^\d+]/g, '').slice(0, 20);
  if (needsProof) {
    const hasImg = str(b.paymentReceiptUrl).startsWith('data:image/');
    if (!hasImg && sender.length < 8) fail('لازم واحد على الأقل: ارفع صورة التحويل أو اكتب الرقم الذي تم التحويل منه.');
    if (hasImg) receipt = await shrinkDataUrl(String(b.paymentReceiptUrl));
  }
  const isFree = amount === 0 && plan.id === 'plan-client-free';
  const now = nowIso();
  const id = newId('sub');
  const rec: UserSubscriptionRecord = clean({
    id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    planId: plan.id,
    planNameAr: plan.nameAr,
    audience: plan.audience,
    billingCycle: cycle as SubscriptionBillingCycle,
    amountEgp: amount,
    contactPhone: str(b.contactPhone).slice(0, 30),
    businessOrCoupleName: str(b.businessOrCoupleName).slice(0, 100),
    paymentMethod: payMethod.slice(0, 80),
    paymentReceiptUrl: receipt,
    ...(sender ? { paymentSenderNumber: sender } : {}),
    notes: str(b.notes).slice(0, 300),
    status: isFree ? 'active' : 'pending',
    adminNote: '',
    startsAt: isFree ? now : '',
    endsAt: isFree ? new Date(Date.now() + 365 * 86400000).toISOString() : '',
    ...(tracks ? { tracks } : {}),
    createdAt: now,
    updatedAt: now,
  });
  await setDoc(doc(d, 'subscriptions', id), rec);
  if (!isFree) {
    await notifyAdmins({
      titleAr: 'طلب اشتراك جديد',
      bodyAr: `"${user.name}" طلب باقة "${plan.nameAr}" (${amount} ج.م). بانتظار تأكيد الدفع والتفعيل.`,
      kind: 'system',
    });
  }
  return { subscription: rec };
});
route('GET', '/api/admin/subscriptions', async () => {
  await needAdmin();
  const [plans, requests] = await Promise.all([readPlans(), readAll<UserSubscriptionRecord>('subscriptions')]);
  return { plans, requests: requests.sort(byNewest) };
});
route('PUT', '/api/admin/subscription-plans/([^/]+)', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const ref = doc(d, 'subscriptionPlans', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('الباقة غير موجودة.');
  const price = (v: unknown, fallback: number) => Math.max(0, Math.round(Number(v) >= 0 ? Number(v) : fallback));
  const cur = snap.data() as SubscriptionPlanRecord;
  const next: Partial<SubscriptionPlanRecord> = clean({
    nameAr: str(b.nameAr, cur.nameAr).slice(0, 80),
    targetRolesAr: str(b.targetRolesAr, cur.targetRolesAr).slice(0, 120),
    taglineAr: str(b.taglineAr, cur.taglineAr).slice(0, 200),
    billingNoteAr: str(b.billingNoteAr, cur.billingNoteAr).slice(0, 200),
    monthlyPriceEgp: price(b.monthlyPriceEgp, cur.monthlyPriceEgp),
    quarterlyPriceEgp: price(b.quarterlyPriceEgp, cur.quarterlyPriceEgp),
    annualPriceEgp: price(b.annualPriceEgp, cur.annualPriceEgp),
    features: strArr(b.features, cur.features).slice(0, 12),
    highlighted: typeof b.highlighted === 'boolean' ? b.highlighted : cur.highlighted,
    active: typeof b.active === 'boolean' ? b.active : cur.active,
  });
  await updateDoc(ref, next as Record<string, unknown>);
  await audit(admin, `تعديل باقة الاشتراك (${params[0]})`, 'subscription_plan', params[0]);
  return { plan: { ...cur, ...next } };
});
route('POST', '/api/admin/subscriptions/([^/]+)/status', async ({ params, body: b }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const status = str(b.status) as SubscriptionRequestStatus;
  if (!['active', 'rejected', 'cancelled', 'pending'].includes(status)) fail('حالة غير صحيحة.');
  const ref = doc(d, 'subscriptions', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('طلب الاشتراك غير موجود.');
  const sub = snap.data() as UserSubscriptionRecord;
  const now = nowIso();
  const patch: Record<string, unknown> = { status, adminNote: str(b.adminNote).slice(0, 300), updatedAt: now };
  if (status === 'active') {
    patch.startsAt = now;
    patch.endsAt = new Date(Date.now() + (sub.planId.startsWith('plan-client-') ? 30 : (CYCLE_DAYS[sub.billingCycle] || 30)) * 86400000).toISOString();
  }
  await updateDoc(ref, patch);
  // The tier frame follows the subscription: set on activation, cleared on stop.
  const tier: MembershipFrameTier = status === 'active' ? PLAN_TIER[sub.planId] || 'none' : 'none';
  const label = status === 'active' ? sub.planNameAr : '';
  const cols = planCols(sub);
  if (sub.planId.startsWith(COMBO_PREFIX)) {
    // Unlock the chosen tracks on the account while the plan is live (rules read these fields).
    await updateDoc(doc(d, 'users', sub.userId), {
      extraTracks: status === 'active' ? sub.tracks || [] : [],
      extraUntilMs: status === 'active' ? new Date(String(patch.endsAt)).getTime() : 0,
    });
  }
  if (sub.planId.startsWith('plan-client-')) {
    await updateDoc(doc(d, 'users', sub.userId), {
      clientUntilMs: status === 'active' ? new Date(String(patch.endsAt)).getTime() : 0,
      premiumUntilMs: status === 'active' && sub.planId === 'plan-client-premium' ? new Date(String(patch.endsAt)).getTime() : 0,
    });
  }
  if (!sub.planId.startsWith('plan-client-') && !sub.planId.startsWith(ADDON_PREFIX)) {
    // Provider plan tier on the profile: rules use it for tier-gated surfaces (e.g. priority support).
    await updateDoc(doc(d, 'users', sub.userId), {
      planTier: status === 'active' ? tier : 'none',
      planUntilMs: status === 'active' ? new Date(String(patch.endsAt)).getTime() : 0,
    });
  }
  for (const col of sub.planId.startsWith(ADDON_PREFIX) ? [] : cols) {
    let mine = await readAll<{ id: string; createdAt?: string }>(col, ['ownerId', '==', sub.userId]);
    // Photographers: the badge/priority tier belongs to the main (first) profile only; add-on profiles get none.
    if (col === 'photographers') mine = [...mine].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).slice(0, 1);
    for (const item of mine) await updateDoc(doc(d, col, item.id), { membershipTier: tier, membershipLabelAr: label, membershipUntil: status === 'active' ? String(patch.endsAt) : '' });
  }
  await audit(admin, `تغيير حالة اشتراك (${params[0]}) إلى ${status}`, 'subscription', params[0]);
  return { subscription: { ...sub, ...patch } };
});
route('GET', '/api/admin/reminders', unavailable('تذكيرات واتساب'));
route('POST', '/api/admin/reminders/run', unavailable('تذكيرات واتساب'));
route('POST', '/api/admin/reminders/test', unavailable('تذكيرات واتساب'));

// ----- admin -----

route('GET', '/api/admin/overview', async () => {
  await needAdmin();
  const [users, venues, photographers, services, requests, bookings, reviews, invitations, auditLogs] =
    await Promise.all([
      readAll<UserProfile>('users'),
      readAll<VenueRecord>('venues'),
      readAll<PhotographerRecord>('photographers'),
      readAll<ServiceRecord>('services'),
      readAll<CustomerRequestRecord>('requests'),
      readAll<BookingRecord>('bookings'),
      readAll<ReviewRecord>('reviews'),
      readAll<ElectronicInvitationRecord>('invitations'),
      readAll<AdminAuditLogRecord>('auditLogs'),
    ]);
  const { db: d } = requireDb();
  const bookingPhones = await Promise.all(
    bookings.map(async (bk) => {
      try {
        const snap = await getDoc(doc(d, 'bookings', bk.id, 'private', 'contact'));
        return snap.exists() ? String((snap.data() as { phone?: string }).phone || '') : '';
      } catch { return ''; }
    })
  );
  const bookingsOut = bookings.map((bk, i) => ({
    ...bk,
    clientPhone: bookingPhones[i] || (bk as BookingRecord & { clientPhone?: string }).clientPhone || '',
  }));
  return {
    users: users.sort(byNewest),
    venues: venues.sort(byNewest),
    photographers: photographers.sort(byNewest),
    services: services.sort(byNewest),
    requests: requests.sort(byNewest),
    bookings: bookingsOut.sort(byNewest),
    reviews: reviews.sort(byNewest),
    invitations: invitations.sort(byNewest),
    auditLogs: auditLogs.sort(byNewest).slice(0, 200),
  };
});

route('PUT', '/api/admin/invitation-pricing', async ({ body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const designId = body.designId as InvitationDesignId;
  if (!designId || !(designId in INVITATION_DESIGNS)) fail('معرف تصميم البطاقة غير صالح.');
  const prices = await getPrices();
  prices[designId] = Math.max(0, Number(body.priceEgp) || 0);
  await setDoc(doc(d, 'config', 'invitationPricing'), { templatePrices: prices });
  await audit(admin, `تحديث سعر كارت الدعوة (${designId}) إلى ${prices[designId]} ج.م`, 'invitation_template', designId);
  return { templatePrices: prices };
});

const LISTING: Record<string, { col: string; label: string; titleKey: string; noun: string }> = {
  venues: { col: 'venues', label: 'القاعة', titleKey: 'titleAr', noun: 'venue' },
  photographers: { col: 'photographers', label: 'المصور', titleKey: 'displayName', noun: 'photographer' },
  services: { col: 'services', label: 'الخدمة', titleKey: 'titleAr', noun: 'service' },
};

route('POST', '/api/admin/(venues|photographers|services)/([^/]+)/status', async ({ params, body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const meta = LISTING[params[0]];
  const status = body.status as ApprovalStatus | undefined;
  if (!status) fail('الحالة مطلوبة.');
  const ref = doc(d, meta.col, params[1]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail(`${meta.label} غير موجودة.`);
  const rec = snap.data() as Record<string, unknown> & { ownerId: string };
  const patch: Record<string, unknown> = { status };
  if (status === 'approved' && rec.pendingEdit && typeof rec.pendingEdit === 'object') {
    Object.assign(patch, rec.pendingEdit as Record<string, unknown>, { pendingEdit: deleteField() });
  }
  if (typeof body.featured === 'boolean') patch.featured = body.featured;
  if (status === 'approved' && !rec.membershipTier && !(meta.col === 'photographers' && (await isAddonProfile(rec.ownerId, params[1]).catch(() => false)))) {
    // A listing approved after the owner subscribed picks up the plan tier right away.
    const t = await tierForOwner(rec.ownerId, meta.col as 'venues' | 'photographers' | 'services').catch(() => null);
    if (t) Object.assign(patch, { membershipTier: t.tier, membershipLabelAr: t.label, membershipUntil: t.until });
  }
  await updateDoc(ref, patch);
  const title = String(rec[meta.titleKey] || '');
  await audit(admin, `تغيير حالة ${meta.label} "${title}" إلى ${status}`, meta.noun, params[1]);
  await notify({
    userId: rec.ownerId,
    titleAr: status === 'approved' ? `تمت الموافقة على ${meta.label === 'القاعة' ? 'قاعتك' : 'ملفك'}` : `تحديث حالة ${meta.label}`,
    bodyAr:
      status === 'approved'
        ? `أصبحت "${title}" منشورة الآن لجميع عملاء VÉLORA.`
        : `تم تحديث حالة "${title}" إلى ${status}.`,
    kind: 'approval',
  });
  return { [meta.noun]: { ...rec, ...patch } };
});

route('POST', '/api/admin/(venues|photographers|services)/([^/]+)/edit-decision', async ({ params, body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const meta = LISTING[params[0]];
  const ref = doc(d, meta.col, params[1]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail(`${meta.label} غير موجودة.`);
  const rec = snap.data() as Record<string, unknown> & { ownerId: string; pendingEdit?: Record<string, unknown> };
  if (!rec.pendingEdit) fail('لا يوجد تعديل معلّق.');
  const approve = body.decision === 'approve';
  const patch: Record<string, unknown> = { pendingEdit: deleteField(), updatedAt: nowIso() };
  if (approve) Object.assign(patch, rec.pendingEdit);
  await updateDoc(ref, patch);
  await audit(admin, `${approve ? 'اعتماد' : 'رفض'} تعديل ${meta.label} "${String(rec[meta.titleKey] || '')}"`, meta.noun, params[1]);
  await notify({
    userId: rec.ownerId,
    titleAr: approve ? 'تم اعتماد تعديلاتك' : 'تم رفض تعديلاتك',
    bodyAr: approve ? 'التعديلات أصبحت ظاهرة للعملاء الآن.' : 'لم يتم اعتماد التعديل. يمكنك تعديله وإعادة الإرسال.',
    kind: 'approval',
  });
  return { ok: true };
});

route('DELETE', '/api/admin/(venues|photographers|services)/([^/]+)', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const meta = LISTING[params[0]];
  await deleteDoc(doc(d, meta.col, params[1]));
  await audit(admin, `حذف ${meta.label} من المنصة`, meta.noun, params[1]);
  return { deleted: true };
});

async function refreshRating(targetType: TargetEntityType, targetId: string) {
  const { db: d } = requireDb();
  const col = targetType === 'venue' ? 'venues' : targetType === 'photographer' ? 'photographers' : 'services';
  const approved = (
    await readAll<ReviewRecord>('reviews', ['targetId', '==', targetId], ['status', '==', 'approved'])
  ).filter((r) => r.targetType === targetType);
  const avg = approved.length ? approved.reduce((s, r) => s + r.rating, 0) / approved.length : 0;
  try {
    await updateDoc(doc(d, col, targetId), { avgRating: Math.round(avg * 10) / 10, reviewsCount: approved.length });
  } catch {
    // target may be gone
  }
}

route('POST', '/api/admin/reviews/([^/]+)/status', async ({ params, body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const status = body.status as ApprovalStatus | undefined;
  if (!status) fail('الحالة مطلوبة.');
  const ref = doc(d, 'reviews', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('التقييم غير موجود.');
  const rec = snap.data() as ReviewRecord;
  await updateDoc(ref, { status });
  await refreshRating(rec.targetType, rec.targetId);
  await audit(admin, `اعتماد/تحديث تقييم إلى ${status}`, 'review', rec.id);
  return { review: { ...rec, status } };
});
route('DELETE', '/api/admin/reviews/([^/]+)', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const ref = doc(d, 'reviews', params[0]);
  const snap = await getDoc(ref);
  await deleteDoc(ref);
  if (snap.exists()) {
    const rec = snap.data() as ReviewRecord;
    await refreshRating(rec.targetType, rec.targetId);
  }
  await audit(admin, 'حذف تقييم', 'review', params[0]);
  return { deleted: true };
});

route('POST', '/api/admin/requests/([^/]+)/status', async ({ params, body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const status = body.status as CustomerRequestRecord['status'] | undefined;
  if (!status) fail('الحالة مطلوبة.');
  const ref = doc(d, 'requests', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('الطلب غير موجود.');
  await updateDoc(ref, { status });
  const rec = snap.data() as CustomerRequestRecord;
  await audit(admin, `تحديث طلب العميل "${rec.titleAr}" إلى ${status}`, 'request', rec.id);
  return { request: { ...rec, status } };
});
route('DELETE', '/api/admin/requests/([^/]+)', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  await deleteDoc(doc(d, 'requests', params[0]));
  await audit(admin, 'حذف طلب عميل', 'request', params[0]);
  return { deleted: true };
});

route('POST', '/api/admin/users/([^/]+)', async ({ params, body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const ref = doc(d, 'users', params[0]);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('المستخدم غير موجود.');
  const target = snap.data() as UserProfile;
  const role = (body.role as UserRole) || target.role;
  const status = (body.status as UserProfile['status']) || target.status;
  await updateDoc(ref, { role, status });
  await audit(admin, `تعديل صلاحية/حالة المستخدم ${target.name}`, 'user', target.id);
  return { user: { ...target, role, status } };
});

/** Admin-only: wipe everything a user owns and block the account from signing in again. */
route('POST', '/api/admin/users/([^/]+)/delete', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const id = params[0];
  if (id === admin.id) fail('لا يمكنك حذف حسابك أنت.');
  const ref = doc(d, 'users', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) fail('المستخدم غير موجود.');
  const target = snap.data() as UserProfile;
  if (target.role === 'admin') fail('لا يمكن حذف حساب مسؤول.');
  const counts: Record<string, number> = {};
  const byField = (col: string, field: string) =>
    getDocs(query(collection(d, col), where(field, '==', id))).then((x) => x.docs);
  // phase 1: every top-level query in parallel
  const [venues, photogs, servs, invs, myReqs, allReqs, bookingsC, bookingsP, reviews, favs, notifs, subs, qtC, qtP, weddings, supportMsgs] =
    await Promise.all([
      byField('venues', 'ownerId'),
      byField('photographers', 'ownerId'),
      byField('services', 'ownerId'),
      byField('invitations', 'ownerId'),
      byField('requests', 'clientId'),
      getDocs(collection(d, 'requests')).then((x) => x.docs),
      byField('bookings', 'clientId'),
      byField('bookings', 'providerOwnerId'),
      byField('reviews', 'authorId'),
      byField('favorites', 'userId'),
      byField('notifications', 'userId'),
      byField('subscriptions', 'userId'),
      byField('quoteThreads', 'clientId'),
      byField('quoteThreads', 'providerId'),
      getDocs(collection(d, 'workspaces', id, 'weddings')).then((x) => x.docs),
      getDocs(collection(d, 'supportChats', id, 'messages')).then((x) => x.docs),
    ]);
  const listings = [...venues, ...photogs, ...servs];
  const bookings = [...bookingsC, ...bookingsP];
  const threads = [...qtC, ...qtP];
  // phase 2: subcollections that needed the parent ids first, still in parallel
  const [galleryDocs, reqSubDocs, slotDocs, qtMsgDocs] = await Promise.all([
    Promise.all(
      listings.flatMap((l) =>
        ['gallery', 'galleryPending'].map((sub) =>
          getDocs(collection(d, l.ref.parent.id, l.id, sub)).then((x) => x.docs)
        )
      )
    ).then((x) => x.flat()),
    Promise.all(
      myReqs.flatMap((r) =>
        ['private', 'replies'].map((sub) => getDocs(collection(d, 'requests', r.id, sub)).then((x) => x.docs))
      )
    ).then((x) => x.flat()),
    Promise.all(
      bookings.map((b) => getDocs(query(collection(d, 'slots'), where('bookingId', '==', b.id))).then((x) => x.docs))
    ).then((x) => x.flat()),
    Promise.all(threads.map((t) => getDocs(collection(d, 'quoteThreads', t.id, 'messages')).then((x) => x.docs))).then((x) => x.flat()),
    // invitations wipe themselves in parallel too (batched inside)
  ]);
  counts.photos = galleryDocs.length;
  counts.requests = reqSubDocs.length + myReqs.length;
  counts.slots = slotDocs.length;
  counts.bookings = bookings.length;
  counts.reviews = reviews.length;
  counts.favorites = favs.length;
  counts.notifications = notifs.length;
  counts.subscriptions = subs.length;
  counts.quotes = qtMsgDocs.length + threads.length;
  counts.weddings = weddings.length;
  counts.support = supportMsgs.length;
  for (const col of ['venues', 'photographers', 'services']) {
    const n = col === 'venues' ? venues.length : col === 'photographers' ? photogs.length : servs.length;
    if (n) counts[col] = n;
  }
  await Promise.all(invs.map((inv) => deleteInvitationDeep(inv.id)));
  if (invs.length) counts.invitations = invs.length;
  // phase 3: one batched wipe (450 ops per commit, one round trip each)
  const seen = new Set<string>();
  const refs = [
    ...galleryDocs, ...listings, ...reqSubDocs, ...myReqs, ...slotDocs, ...bookings,
    ...reviews, ...favs, ...notifs, ...subs, ...qtMsgDocs, ...threads, ...weddings, ...supportMsgs,
  ]
    .map((x) => x.ref)
    .filter((r) => (seen.has(r.path) ? false : (seen.add(r.path), true)));
  // replies the user left on other people's requests (delete is a no-op when absent)
  for (const r of allReqs) {
    const rr = doc(d, 'requests', r.id, 'replies', id);
    if (!seen.has(rr.path)) { seen.add(rr.path); refs.push(rr); }
  }
  for (const lone of [doc(d, 'workspaces', id), doc(d, 'supportChats', id), doc(d, 'pushSubs', id)]) {
    if (!seen.has(lone.path)) { seen.add(lone.path); refs.push(lone); }
  }
  for (let i = 0; i < refs.length; i += 450) {
    const b = writeBatch(d);
    refs.slice(i, i + 450).forEach((r) => b.delete(r));
    await b.commit();
  }
  // keep a bare blocked stub so the account cannot sign back in or re-trial
  await setDoc(ref, { id, name: 'حساب محذوف', email: '', phone: '', role: target.role, status: 'suspended', deleted: true, deletedAt: nowIso() });
  await audit(admin, `حذف المستخدم ${target.name} وكل بياناته`, 'user', id);
  return { deleted: true, counts };
});

route('POST', '/api/admin/invitations/([^/]+)/activate', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  await updateDoc(doc(d, 'invitations', params[0]), { paymentStatus: 'paid', trialCard: deleteField() });
  await audit(admin, `تفعيل دعوة مدفوعة (${params[0]}) بعد استلام الدفع`, 'invitation', params[0]);
  return { ok: true };
});
route('POST', '/api/admin/invitations/([^/]+)/unlock', async ({ params }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  await updateDoc(doc(d, 'invitations', params[0]), { trialCard: deleteField() });
  await audit(admin, `إزالة علامة التجربة عن دعوة (${params[0]})`, 'invitation', params[0]);
  return { ok: true };
});
route('DELETE', '/api/admin/invitations/([^/]+)', async ({ params }) => {
  const admin = await needAdmin();
  await deleteInvitationDeep(decodeURIComponent(params[0]));
  await audit(admin, 'حذف دعوة إلكترونية', 'invitation', params[0]);
  return { deleted: true };
});

route('POST', '/api/admin/notifications/broadcast', async ({ body }) => {
  const { db: d } = requireDb();
  const admin = await needAdmin();
  const titleAr = str(body.titleAr);
  const bodyAr = str(body.bodyAr);
  if (!titleAr || !bodyAr) fail('يرجى كتابة عنوان ونص الإشعار.');
  const users = await readAll<UserProfile>('users');
  for (let i = 0; i < users.length; i += 400) {
    const batch = writeBatch(d);
    users.slice(i, i + 400).forEach((u) => {
      const id = newId('notif');
      batch.set(
        doc(d, 'notifications', id),
        clean({ id, userId: u.id, titleAr, bodyAr, kind: 'system', isRead: false, createdAt: nowIso() })
      );
    });
    await batch.commit();
  }
  await audit(admin, `إرسال إشعار عام: ${titleAr}`, 'notification', 'broadcast');
  return { sentTo: users.length };
});

// ---------- entry point ----------

// Free-quota saver: public catalog reads are kept for 3 minutes per device and per account.
// Any write (POST/PUT/PATCH/DELETE) clears them, so a provider sees their own change at once.
const CACHEABLE = /^\/api\/(venues|photographers|services|subscription-plans)$/;
const CACHE_MS = 3 * 60 * 1000;
function cacheKey(pathname: string, search: string): string {
  let uid = 'anon';
  try {
    uid = requireDb().auth.currentUser?.uid || 'anon';
  } catch {
    /* ignore */
  }
  return `vlc:${pathname}${search}:${uid}`;
}
function cacheClear() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('vlc:')).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export async function clientApiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, window.location.origin);
  if (method !== 'GET') cacheClear();
  const ck = method === 'GET' && CACHEABLE.test(url.pathname) && !url.search ? cacheKey(url.pathname, url.search) : '';
  if (ck && cachedProfile?.role !== 'admin') {
    try {
      const hit = JSON.parse(localStorage.getItem(ck) || 'null') as { t: number; v: T } | null;
      if (hit && Date.now() - hit.t < CACHE_MS) return hit.v;
    } catch {
      /* ignore */
    }
  }
  const out = await clientApiFetchInner<T>(path, options, method, url);
  if (ck && cachedProfile?.role !== 'admin') {
    try {
      localStorage.setItem(ck, JSON.stringify({ t: Date.now(), v: out }));
    } catch {
      /* quota: skip */
    }
  }
  return out;
}

async function clientApiFetchInner<T>(path: string, options: RequestInit, method: string, url: URL): Promise<T> {
  let body: Body = {};
  if (typeof options.body === 'string' && options.body) {
    try {
      body = JSON.parse(options.body) as Body;
    } catch {
      body = {};
    }
  }
  for (const [m, re, handler] of routes) {
    if (m !== method) continue;
    const match = re.exec(url.pathname);
    if (!match) continue;
    try {
      return (await handler({ params: match.slice(1), query: url.searchParams, body, method })) as T;
    } catch (e) {
      const code =
        typeof e === 'object' && e !== null && 'code' in e ? String((e as { code?: string }).code) : '';
      if (code.includes('permission-denied')) throw new Error('ليست لديك صلاحية لتنفيذ هذا الإجراء.');
      throw e;
    }
  }
  throw new Error('هذه الخدمة غير متاحة حاليًا.');
}


/** Live profile: role / trial / plan changes (made here or by the admin) show up without logging out. */
export function watchProfile(uid: string, cb: (p: UserProfile) => void): () => void {
  if (!db) return () => {};
  try {
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      if (!snap.exists()) return;
      const fresh = snap.data() as UserProfile;
      if (!cachedProfile || cachedProfile.id !== uid) return;
      const keys = ['role', 'status', 'name', 'phone', 'trialStartMs', 'extraTracks', 'extraUntilMs', 'clientUntilMs', 'premiumUntilMs'] as const;
      const changed = keys.some((k) => JSON.stringify((fresh as never)[k]) !== JSON.stringify((cachedProfile as never)[k]));
      if (!changed) return;
      cachedProfile = { ...cachedProfile, ...fresh, id: uid };
      cb(cachedProfile);
    }, () => {});
  } catch { return () => {}; }
}
