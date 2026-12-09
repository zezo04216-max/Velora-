import { collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

export type RentalKind = 'dress' | 'suit';
export interface RentalItem { id: string; ownerId: string; serviceId: string; kind: RentalKind; titleAr: string; descriptionAr: string; photos: string[]; status: 'pending' | 'approved'; createdAt: string }
export interface RentalBooking {
  id: string; customerId: string; customerName: string; customerPhone: string; itemId: string; itemTitle: string; providerName: string;
  kind: RentalKind; eventDate: string; depositEgp: number; status: 'pending_confirm' | 'confirmed' | 'cancelled'; proofImage: string; senderNumber: string; createdAt: string;
}
export const DEPOSIT_EGP = 200;
export const POLICY_AR = 'العربون 200 جنيه غير مسترد، إلا إذا تم إلغاء الطلب قبل موعد الحجز بـ 10 أيام أو أكثر.';
export const kindWord = (k: RentalKind) => (k === 'dress' ? 'الفستان' : 'البدلة');
export const todayIso = () => new Date().toISOString().slice(0, 10);

export async function loadItems(serviceId: string, viewer?: { id: string; admin: boolean; owner: boolean }): Promise<RentalItem[]> {
  if (!db) return [];
  const c = collection(db, 'rentalItems');
  const q = viewer?.admin ? query(c, where('serviceId', '==', serviceId))
    : viewer?.owner ? query(c, where('serviceId', '==', serviceId), where('ownerId', '==', viewer.id))
    : query(c, where('serviceId', '==', serviceId), where('status', '==', 'approved'));
  const s = await getDocs(q);
  return s.docs.map((d) => d.data() as RentalItem).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
export async function isTaken(itemId: string, date: string): Promise<boolean> {
  if (!db || !date) return false;
  return (await getDoc(doc(db, 'rentalDates', `${itemId}_${date}`))).exists();
}
export async function saveItem(it: RentalItem) { if (db) await setDoc(doc(db, 'rentalItems', it.id), it); }
export async function updateItemPhotos(id: string, photos: string[]) { if (db) await updateDoc(doc(db, 'rentalItems', id), { photos }); }
export async function loadPendingItems(): Promise<RentalItem[]> {
  if (!db) return [];
  const s = await getDocs(query(collection(db, 'rentalItems'), where('status', '==', 'pending')));
  return s.docs.map((d) => d.data() as RentalItem);
}
export async function approveItem(id: string) { if (db) await updateDoc(doc(db, 'rentalItems', id), { status: 'approved' }); }
export async function removeItem(id: string) { if (db) await deleteDoc(doc(db, 'rentalItems', id)); }

/** Saves the booking and holds the day in one atomic write. Fails if someone else already holds that day. */
export async function submitRental(r: RentalBooking) {
  if (!db) throw new Error('offline');
  const b = writeBatch(db);
  b.set(doc(db, 'rentals', r.id), r);
  b.set(doc(db, 'rentalDates', `${r.itemId}_${r.eventDate}`), { itemId: r.itemId, date: r.eventDate, rentalId: r.id });
  await b.commit();
}
export async function loadAllRentals(): Promise<RentalBooking[]> {
  if (!db) return [];
  const s = await getDocs(query(collection(db, 'rentals'), orderBy('createdAt', 'desc')));
  return s.docs.map((d) => d.data() as RentalBooking);
}
export async function setRentalStatus(r: RentalBooking, status: 'confirmed' | 'cancelled') {
  if (!db) return;
  const b = writeBatch(db);
  b.update(doc(db, 'rentals', r.id), { status });
  if (status === 'cancelled') b.delete(doc(db, 'rentalDates', `${r.itemId}_${r.eventDate}`));
  await b.commit();
}
/** Shrinks a photo to a small JPEG so the proof fits in the private booking record. */
export function shrinkImage(file: File, max = 1100, q = 0.72): Promise<string> {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => rej(new Error('bad image'));
    img.src = url;
  });
}
