/**
 * Photo gallery for halls and photographers, stored in Firestore under {venues|photographers}/{id}/gallery/{n}
 * as resized JPEG data URLs (no paid storage). The plan limit is checked here; rules cap the index range.
 */
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, setDoc, startAfter } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { db } from './firebase';
import { apiFetch } from './api';

export type GalleryCol = 'venues' | 'photographers' | 'services';
export const MAX_GALLERY_INDEX = 200; // rules allow indexes 0..199
const MAX_CHARS = 480_000; // ~360 KB per photo: sharper than before, still well under the 1 MiB document limit
export type GalleryPhoto = { id: string; data: string; pending?: boolean; r2?: boolean };

/** New photos live in a private R2 bucket behind /api/photo (Firestore keeps only a small doc). Old data-URL photos still work. */
const photoUrl = (col: string, id: string, n: string, v: string) => `/api/photo?col=${col}&id=${id}&n=${n}&v=${encodeURIComponent(v)}`;
async function idToken(): Promise<string> {
  try { return (await getAuth().currentUser?.getIdToken()) || ''; } catch { return ''; }
}
async function pendingBlobUrl(col: string, id: string, n: string, pending = true, v = ''): Promise<string> {
  try {
    const r = await fetch(pending ? `/api/photo?col=${col}&id=${id}&n=${n}&pending=1` : photoUrl(col, id, n, v), { headers: { Authorization: `Bearer ${await idToken()}` } });
    if (!r.ok) return '';
    return URL.createObjectURL(await r.blob());
  } catch { return ''; }
}
export async function pendingSrc(col: string, id: string, pid: string, x: { data?: string; r2?: boolean }): Promise<string> {
  return x.r2 === true ? pendingBlobUrl(col, id, pid) : String(x.data || '');
}
type RawDoc = { id: string; data: () => unknown };
async function toPhoto(col: string, id: string, d: RawDoc, pending: boolean): Promise<(GalleryPhoto & { i: number }) | null> {
  const x = d.data() as { i?: number; data?: string; r2?: boolean; createdAt?: string };
  const i = Number(x.i ?? d.id);
  if (x.r2 === true) {
    const data = await pendingBlobUrl(col, id, d.id, pending, x.createdAt || '');
    return data ? { id: d.id, i, data, r2: true, pending } : null;
  }
  const data = String(x.data || '');
  return data.startsWith('data:image/') ? { id: d.id, i, data, pending } : null;
}
const clean = (a: ((GalleryPhoto & { i: number }) | null)[]) => a.filter((x): x is GalleryPhoto & { i: number } => !!x);
async function callPhoto(method: string, qs: string, body?: Blob): Promise<boolean> {
  try {
    const r = await fetch(`/api/photo?${qs}`, { method, headers: { Authorization: `Bearer ${await idToken()}`, ...(body ? { 'Content-Type': body.type } : {}) }, body });
    return r.ok;
  } catch { return false; }
}

/** Photos the owner uploaded that wait for admin approval (owner and admin can read them). */
export async function loadPendingGallery(col: GalleryCol, id: string): Promise<GalleryPhoto[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, col, id, 'galleryPending'));
    const all = clean(await Promise.all(snap.docs.map((d) => toPhoto(col, id, d, true))));
    return all.sort((a, b) => a.i - b.i).map(({ id: k, data, r2 }) => ({ id: k, data, pending: true, r2 }));
  } catch {
    return [];
  }
}

export const GALLERY_PAGE = 12;
/** Visitors: one batch of public photos at a time (each photo is one read and its full size is downloaded). */
export async function loadGalleryPage(col: GalleryCol, id: string, afterI: number | null): Promise<{ photos: (GalleryPhoto & { i: number })[]; more: boolean }> {
  if (!db) return { photos: [], more: false };
  try {
    const q = afterI === null
      ? query(collection(db, col, id, 'gallery'), orderBy('i'), limit(GALLERY_PAGE))
      : query(collection(db, col, id, 'gallery'), orderBy('i'), startAfter(afterI), limit(GALLERY_PAGE));
    const snap = await getDocs(q);
    const photos = clean(await Promise.all(snap.docs.map((d) => toPhoto(col, id, d, false))));
    return { photos, more: snap.docs.length === GALLERY_PAGE };
  } catch {
    return { photos: [], more: false };
  }
}

export async function loadGallery(col: GalleryCol, id: string): Promise<GalleryPhoto[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, col, id, 'gallery'));
    const all = clean(await Promise.all(snap.docs.map((d) => toPhoto(col, id, d, false))));
    return all.sort((a, b) => a.i - b.i).map(({ id: k, data, r2 }) => ({ id: k, data, r2 }));
  } catch {
    return [];
  }
}

async function shrinkBlob(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  for (const q of [0.88, 0.8, 0.7, 0.6]) {
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
    if (b && b.size <= 1_500_000) return b;
  }
  throw new Error('الصورة كبيرة جدًا حتى بعد التصغير.');
}

async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  let max = 1800;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.86, 0.8, 0.72, 0.64, 0.56]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length <= MAX_CHARS) return url;
    }
    max = Math.round(max * 0.8);
  }
  throw new Error('الصورة كبيرة جدًا حتى بعد التصغير.');
}

export async function addGalleryPhoto(col: GalleryCol, id: string, file: File, used: string[], limit: number, isAdmin = false, usedPending: string[] = []): Promise<GalleryPhoto> {
  if (!db) throw new Error('الخدمة غير متاحة حاليًا.');
  if (!file.type.startsWith('image/')) throw new Error('اختر صورة فقط.');
  if (used.length + usedPending.length >= limit) throw new Error(`وصلت للحد الأقصى في باقتك (${limit} صورة). رقّ باقتك أو احذف صورة.`);
  const live = isAdmin; // owner photos wait for review (owner's final decision); the admin is notified of each one
  const taken = live ? used : usedPending;
  const free = Array.from({ length: MAX_GALLERY_INDEX }, (_, i) => String(i)).find((k) => !taken.includes(k));
  if (free === undefined) throw new Error('وصلت للحد الأقصى.');
  const now = new Date().toISOString();
  const sub = live ? 'gallery' : 'galleryPending';
  try {
    const blob = await shrinkBlob(file);
    if (await callPhoto('POST', `col=${col}&id=${id}&n=${free}&pending=${live ? 0 : 1}`, blob)) {
      await setDoc(doc(db, col, id, sub, free), { i: Number(free), r2: true, createdAt: now });
      if (!isAdmin && col === 'photographers') void apiFetch(`/api/photographers/${id}/gallery-notice`, { method: 'POST', body: '{}' }).catch(() => {});
      return { id: free, data: URL.createObjectURL(blob), pending: !live, r2: true };
    }
  } catch { /* fall back to the old way below */ }
  const data = await shrink(file);
  // Owner uploads wait for admin approval; only the admin writes to the public gallery.
  await setDoc(doc(db, col, id, sub, free), { i: Number(free), data, createdAt: new Date().toISOString() });
  if (!isAdmin && col === 'photographers') void apiFetch(`/api/photographers/${id}/gallery-notice`, { method: 'POST', body: '{}' }).catch(() => {});
  return { id: free, data, pending: !live };
}

export async function deleteGalleryPhoto(col: GalleryCol, id: string, photoId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, col, id, 'gallery', photoId));
  void callPhoto('DELETE', `col=${col}&id=${id}&n=${photoId}&pending=0`);
}

export async function deletePendingPhoto(col: GalleryCol, id: string, photoId: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, col, id, 'galleryPending', photoId));
  void callPhoto('DELETE', `col=${col}&id=${id}&n=${photoId}&pending=1`);
}

/** Admin: publish a pending photo (copies it to the public gallery at the first free slot, then removes the pending copy). */
export async function approvePendingPhoto(col: GalleryCol, id: string, photoId: string): Promise<void> {
  if (!db) return;
  const live = await loadGallery(col, id);
  const used = live.map((p) => p.id);
  const free = Array.from({ length: MAX_GALLERY_INDEX }, (_, i) => String(i)).find((k) => !used.includes(k));
  if (free === undefined) throw new Error('المعرض ممتلئ.');
  const pend = (await loadPendingGallery(col, id)).find((p) => p.id === photoId);
  if (!pend) return;
  if (pend.r2) {
    if (!(await callPhoto('POST', `action=publish&col=${col}&id=${id}&from=${photoId}&to=${free}`))) throw new Error('تعذر نشر الصورة.');
    await setDoc(doc(db, col, id, 'gallery', free), { i: Number(free), r2: true, createdAt: new Date().toISOString() });
  } else {
    await setDoc(doc(db, col, id, 'gallery', free), { i: Number(free), data: pend.data, createdAt: new Date().toISOString() });
  }
  await deleteDoc(doc(db, col, id, 'galleryPending', photoId));
}
