import { collection, doc, getDocs, increment, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from './firebase';

export type ClickKind = 'venue' | 'photographer' | 'service';
export interface ClickCount { id: string; kind: ClickKind; targetId: string; ownerId: string; title: string; count: number }

/** Services that go straight to the provider's own WhatsApp. Halls, photographers, cars, makeup and hair stay with Velora. */
export const DIRECT_CONTACT_CATEGORIES = ['decor', 'planning', 'flowers', 'kosha', 'dresses', 'suits', 'barber', 'music', 'catering', 'extras', 'other'];
/** Egyptian mobile typed in any common way -> 01xxxxxxxxx, or '' when it is not one. */
export function egyptMobile(raw: string): string {
  const d = (raw || '').replace(/[\s\-()]/g, '').replace(/^\+?20/, '0').replace(/^(1[0125]\d{8})$/, '0$1');
  return /^01[0125]\d{8}$/.test(d) ? d : '';
}

/** Adds 1 to the listing's counter. Keeps no user data: just a number per listing. Never blocks the contact. */
export async function countContactClick(kind: ClickKind, targetId: string, ownerId: string, title: string) {
  try {
    if (!db || !targetId) return;
    const k = `ck_${kind}_${targetId}`;
    const day = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem(k) === day) return; localStorage.setItem(k, day); } catch { /* ignore */ }
    const ref = doc(db, 'contactClicks', `${kind}_${targetId}`);
    try { await updateDoc(ref, { count: increment(1) }); }
    catch { await setDoc(ref, { kind, targetId, ownerId: ownerId || '', title: title.slice(0, 120), count: 1 }); }
  } catch { /* ignore */ }
}
export async function loadClickCounts(): Promise<ClickCount[]> {
  if (!db) return [];
  const s = await getDocs(collection(db, 'contactClicks'));
  return s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ClickCount, 'id'>) })).sort((a, b) => b.count - a.count);
}
export async function loadMyClicks(ownerId: string): Promise<Record<string, number>> {
  if (!db) return {};
  const s = await getDocs(query(collection(db, 'contactClicks'), where('ownerId', '==', ownerId)));
  const out: Record<string, number> = {};
  s.docs.forEach((d) => { const x = d.data() as { targetId?: string; count?: number }; if (x.targetId) out[x.targetId] = x.count || 0; });
  return out;
}
