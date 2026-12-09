import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, deleteDoc, writeBatch } from 'firebase/firestore';
import { db, auth } from './firebase';
import { pushTo } from './push';

export type TrialRequest = { id: string; userId: string; name: string; phone: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string };

/** Egyptian mobile in any common form -> 201XXXXXXXXX (the document id), or '' when it is not a valid mobile. */
export function normalizeEgPhone(raw: string): string {
  const d = String(raw || '').replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/\D/g, '');
  let n = d;
  if (n.startsWith('0020')) n = n.slice(2);
  if (n.startsWith('0') && n.length === 11) n = '2' + n;
  if (n.length === 10 && n.startsWith('1')) n = '20' + n;
  return /^201[0125][0-9]{8}$/.test(n) ? n : '';
}

async function notifyDoc(userId: string, titleAr: string, bodyAr: string, route: string) {
  if (!db) return;
  const id = `notif_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'notifications', id), { id, userId, titleAr, bodyAr, kind: 'system', relatedRoute: route.replace(/^\//, ''), isRead: false, createdAt: new Date().toISOString() });
    pushTo(userId, titleAr, bodyAr, route);
  } catch { /* best effort */ }
}

export async function myTrialRequest(uid: string): Promise<TrialRequest | null> {
  if (!db) return null;
  const s = await getDocs(query(collection(db, 'trialRequests'), where('userId', '==', uid)));
  const rows = s.docs.map((x) => x.data() as TrialRequest);
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] || null;
}

export async function submitTrialRequest(user: { id: string; name: string }, rawPhone: string): Promise<'ok' | 'bad_phone' | 'taken' | 'error'> {
  if (!db || !auth?.currentUser) return 'error';
  const phone = normalizeEgPhone(rawPhone);
  if (!phone) return 'bad_phone';
  try {
    await setDoc(doc(db, 'trialRequests', phone), { userId: user.id, name: (user.name || '').slice(0, 100), phone, status: 'pending', createdAt: new Date().toISOString() });
  } catch {
    return 'taken';
  }
  await notifyDoc('admin', 'طلب تجربة مجانية جديد', `${user.name || 'عميل'} طلب تجربة يومين على الرقم ${phone}`, '/admin');
  return 'ok';
}

export async function pendingTrialRequests(): Promise<TrialRequest[]> {
  if (!db) return [];
  const s = await getDocs(collection(db, 'trialRequests'));
  return s.docs.map((x) => x.data() as TrialRequest).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function decideTrial(r: TrialRequest, approve: boolean): Promise<string> {
  if (!db) return 'error';
  if (approve) {
    const u = await getDoc(doc(db, 'users', r.userId));
    if (!u.exists()) return 'الحساب غير موجود';
    if (Number((u.data() as { trialStartMs?: number }).trialStartMs || 0) > 0) return 'هذا الحساب أخذ تجربة قبل كده';
    await updateDoc(doc(db, 'users', r.userId), { trialStartMs: Date.now() });
    await updateDoc(doc(db, 'trialRequests', r.id), { status: 'approved' });
    {
      const role = String((u.data() as { role?: string }).role || 'client');
      if (role === 'client') await notifyDoc(r.userId, 'تم تفعيل تجربتك المجانية', 'عندك يومين تصمم فيهم دعوتك. ابدأ من صفحة الدعوات.', '/invitations');
      else await notifyDoc(r.userId, 'تم تفعيل تجربتك المجانية', 'عندك 30 يوم تجرب فيهم كل مميزات الموقع لإعلانك. بعدها تختار باقة تكمل بيها، وهنوضحلك الأسعار في حسابك.', '/profile');
    }
  } else {
    await updateDoc(doc(db, 'trialRequests', r.id), { status: 'rejected' });
    await notifyDoc(r.userId, 'طلب التجربة المجانية', 'تعذر تفعيل التجربة. تواصل معنا على واتساب لو محتاج مساعدة.', '/invitations');
  }
  return '';
}

export async function freeTrialNumber(r: TrialRequest): Promise<void> {
  if (db) await deleteDoc(doc(db, 'trialRequests', r.id));
}

/** Admin: adds 2 days to a provider's trial on top of whatever remains, then sends the approval message. */
export async function extendProviderTrial(userId: string): Promise<string> {
  if (!db) return 'error';
  const ref = doc(db, 'users', userId);
  const u = await getDoc(ref);
  if (!u.exists()) return 'الحساب غير موجود';
  const d = u.data() as { role?: string; trialStartMs?: number };
  if (!['venue_owner', 'photographer', 'service_provider'].includes(String(d.role))) return 'التمديد لمقدمي الخدمة فقط';
  if (!(Number(d.trialStartMs) > 0)) return 'الحساب ليس عليه تجربة';
  await updateDoc(ref, { trialStartMs: Number(d.trialStartMs) + 2 * 86400000 });
  await notifyDoc(userId, 'تم تمديد فترتك التجريبية يومين', 'وافقنا على طلبك وأضفنا يومين لفترتك التجريبية. إحنا مش بنضغط عليك تشترك، المهم عندنا إنك تجرّب وترتاح، والعميل عندنا أهم من الفلوس.', '/profile');
  return 'تم التمديد يومين';
}

export async function trialUserInfo(userId: string): Promise<{ role: string; trialStartMs: number } | null> {
  if (!db) return null;
  const u = await getDoc(doc(db, 'users', userId));
  if (!u.exists()) return null;
  const d = u.data() as { role?: string; trialStartMs?: number };
  return { role: String(d.role || ''), trialStartMs: Number(d.trialStartMs || 0) };
}

/** Provider free month: starts once per account and once per phone number (the phone is the trialRequests doc id), no renewal. */
export async function startProviderTrial(userId: string, rawPhone?: string): Promise<'started' | 'skip' | 'bad_phone' | 'taken' | 'error'> {
  if (!db || !auth?.currentUser || auth.currentUser.uid !== userId) return 'error';
  try {
    const u = await getDoc(doc(db, 'users', userId));
    if (!u.exists()) return 'error';
    const d = u.data() as { role?: string; name?: string; phone?: string; trialStartMs?: number };
    if (!['venue_owner', 'photographer', 'service_provider'].includes(String(d.role))) return 'skip';
    if (Number(d.trialStartMs || 0) > 0) return 'skip';
    const phone = normalizeEgPhone(rawPhone || d.phone || '');
    if (!phone) return 'bad_phone';
    const now = Date.now();
    const b = writeBatch(db);
    b.set(doc(db, 'trialRequests', phone), { userId, name: String(d.name || '').slice(0, 100), phone, status: 'approved', createdAt: new Date(now).toISOString() });
    b.update(doc(db, 'users', userId), { trialStartMs: now, trialPhone: phone });
    await b.commit();
    await notifyDoc(userId, 'تم تفعيل شهرك المجاني', 'عندك 30 يوم تجرب فيهم كل مميزات الموقع لإعلانك. بعدها تختار باقة تكمل بيها أو لا، ومفيش تجديد تلقائي.', '/profile');
    return 'started';
  } catch {
    return 'taken';
  }
}
