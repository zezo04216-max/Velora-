import { collection, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';

export type QuoteTarget = 'venue' | 'photographer' | 'service';
export interface QuoteThread {
  id: string;
  weddingId?: string;
  clientId: string;
  clientName: string;
  providerId: string;
  targetType: QuoteTarget;
  targetId: string;
  targetTitle: string;
  eventDate: string;
  details: string;
  status: 'open' | 'accepted' | 'declined' | 'closed';
  providerPhone: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  lastFrom: string;
}
export interface QuoteMessage {
  id: string;
  from: string;
  text: string;
  createdAt: string;
}

export const MAX_QUOTE_TEXT = 500;
export const MAX_THREAD_MESSAGES = 200;
const AR = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

/** Arabic message when the text looks like a phone number, email or outside contact link. */
export function contactLeak(text: string): string {
  const latin = text.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/[۰-۹]/g, (c) => String(PERSIAN.indexOf(c)));
  const squeezed = latin.replace(/(\d)[\s\-.()_+/\\|,]+(?=\d)/g, '$1');
  if (/\d{7,}/.test(squeezed)) return 'لا يمكن إرسال أرقام هاتف في المحادثة. أرقام التواصل تظهر بعد تأكيد الحجز.';
  if (/@|https?:|www\.|wa\.me|t\.me|whats|واتس|تيليجرام|تليجرام|تلجرام|telegram|instagram|انستجرام|إنستجرام|انستا|فيسبوك|facebook|messenger|ماسنجر/i.test(latin)) return 'لا يمكن إرسال روابط أو بريد إلكتروني أو حسابات تواصل خارج المنصة. التواصل يتم هنا حتى تأكيد الحجز.';
  return '';
}

const nowIso = () => new Date().toISOString();
const need = () => {
  if (!db) throw new Error('الخدمة غير متاحة الآن.');
  return db;
};

async function ping(userId: string, titleAr: string, bodyAr: string) {
  try {
    const id = `notif-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(need(), 'notifications', id), { id, userId, titleAr, bodyAr, kind: 'booking', relatedRoute: 'quotes', isRead: false, createdAt: nowIso() });
  } catch {
    /* best effort */
  }
}

export const activeWeddingId = (): string => { try { return localStorage.getItem('velora_active_wedding') || ''; } catch { return ''; } };

export async function createQuote(input: {
  clientId: string;
  clientName: string;
  providerId: string;
  targetType: QuoteTarget;
  targetId: string;
  targetTitle: string;
  eventDate: string;
  details: string;
}): Promise<string> {
  const bad = contactLeak(input.details);
  if (bad) throw new Error(bad);
  if (!input.details.trim()) throw new Error('اكتب تفاصيل طلبك.');
  const id = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const t = nowIso();
  const rec: QuoteThread = {
    id,
    ...(activeWeddingId() ? { weddingId: activeWeddingId() } : {}),
    clientId: input.clientId,
    clientName: input.clientName.slice(0, 100),
    providerId: input.providerId,
    targetType: input.targetType,
    targetId: input.targetId,
    targetTitle: input.targetTitle.slice(0, 150),
    eventDate: input.eventDate.slice(0, 20),
    details: input.details.trim().slice(0, MAX_QUOTE_TEXT),
    status: 'open',
    providerPhone: '',
    createdAt: t,
    updatedAt: t,
    lastMessageAt: t,
    lastFrom: input.clientId,
  };
  await setDoc(doc(need(), 'quoteThreads', id), rec);
  await ping(input.providerId, 'طلب عرض سعر جديد', `${input.clientName} يطلب عرض سعر على «${input.targetTitle}».`);
  return id;
}

/** One list read per side, only when the page opens. */
export async function loadMyThreads(uid: string): Promise<QuoteThread[]> {
  const d = need();
  const [a, b] = await Promise.all([
    getDocs(query(collection(d, 'quoteThreads'), where('clientId', '==', uid))),
    getDocs(query(collection(d, 'quoteThreads'), where('providerId', '==', uid))),
  ]);
  const map = new Map<string, QuoteThread>();
  [...a.docs, ...b.docs].forEach((x) => map.set(x.id, x.data() as QuoteThread));
  return [...map.values()].sort((x, y) => y.lastMessageAt.localeCompare(x.lastMessageAt));
}

/** Messages are fetched only when a thread is opened. */
export async function loadMessages(threadId: string): Promise<QuoteMessage[]> {
  const s = await getDocs(query(collection(need(), 'quoteThreads', threadId, 'messages'), orderBy('createdAt')));
  return s.docs.map((x) => ({ id: x.id, ...(x.data() as Omit<QuoteMessage, 'id'>) }));
}

export async function sendMessage(t: QuoteThread, uid: string, text: string, existing: QuoteMessage[]): Promise<QuoteMessage> {
  const clean = text.trim();
  if (!clean) throw new Error('اكتب رسالتك.');
  const bad = contactLeak(clean);
  if (bad) throw new Error(bad);
  if (existing.length >= MAX_THREAD_MESSAGES) throw new Error('وصلت المحادثة للحد الأقصى من الرسائل.');
  const d = need();
  let n = existing.reduce((m, x) => Math.max(m, Number(x.id) + 1), 0);
  const createdAt = nowIso();
  for (let tries = 0; tries < 3; tries++, n++) {
    const id = String(n).padStart(3, '0');
    try {
      await setDoc(doc(d, 'quoteThreads', t.id, 'messages', id), { from: uid, text: clean.slice(0, MAX_QUOTE_TEXT), createdAt });
      await updateDoc(doc(d, 'quoteThreads', t.id), { lastMessageAt: createdAt, updatedAt: createdAt, lastFrom: uid });
      const other = uid === t.clientId ? t.providerId : t.clientId;
      await ping(other, 'رسالة جديدة في طلب عرض السعر', `«${t.targetTitle}»: ${clean.slice(0, 60)}`);
      return { id, from: uid, text: clean, createdAt };
    } catch (e) {
      if (tries === 2) throw e;
    }
  }
  throw new Error('تعذر الإرسال.');
}

export async function decide(t: QuoteThread, status: 'accepted' | 'declined' | 'closed', byProvider: boolean): Promise<Partial<QuoteThread>> {
  const d = need();
  const patch: Partial<QuoteThread> = { status, updatedAt: nowIso() };
  await updateDoc(doc(d, 'quoteThreads', t.id), patch as Record<string, unknown>);
  const other = byProvider ? t.clientId : t.providerId;
  const label = status === 'accepted' ? 'قبل طلبك' : status === 'declined' ? 'اعتذر عن الطلب' : 'أغلق الطلب';
  await ping(other, 'تحديث على طلب عرض السعر', `«${t.targetTitle}»: ${label}.`);
  return patch;
}
