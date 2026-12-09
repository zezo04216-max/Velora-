/**
 * Wedding album, stored in Firestore under invitations/{slug}/album/{0..99} as resized JPEG data URLs
 * (no paid storage). Reads stay public after the subscription ends; only the owner writes.
 */
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export const BASE_ALBUM_PHOTOS = 50;
export const EXTRA_ALBUM_PHOTOS = 50;
export const MAX_ALBUM_PHOTOS = 50; // legacy alias for the base limit
const MAX_CHARS = 260_000; // per photo (~190 KB) so 50 photos stay near 10 MB per album

export type AlbumPhoto = { id: string; data: string };

export async function loadAlbum(slug: string): Promise<AlbumPhoto[]> {
  if (!db) return [];
  try {
    const snap = await getDocs(collection(db, 'invitations', slug, 'album'));
    return snap.docs
      .map((d) => ({ id: d.id, i: Number((d.data() as { i?: number }).i ?? d.id), data: String((d.data() as { data?: string }).data || '') }))
      .filter((x) => x.data.startsWith('data:image/'))
      .sort((a, b) => a.i - b.i)
      .map(({ id, data }) => ({ id, data }));
  } catch {
    return [];
  }
}

async function shrink(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  let max = 1100;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.72, 0.6, 0.5]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.length <= MAX_CHARS) return url;
    }
    max = Math.round(max * 0.8);
  }
  throw new Error('الصورة كبيرة جدًا حتى بعد التصغير.');
}

export type AlbumExtra = { requested: boolean; approved: boolean };
export async function loadAlbumExtra(slug: string): Promise<AlbumExtra> {
  if (!db) return { requested: false, approved: false };
  try {
    const d = await getDoc(doc(db, 'invitations', slug, 'prefs', 'albumExtra'));
    const x = (d.data() || {}) as { requested?: boolean; approved?: boolean };
    return { requested: !!x.requested, approved: !!x.approved };
  } catch {
    return { requested: false, approved: false };
  }
}
export async function requestAlbumExtra(slug: string): Promise<void> {
  if (!db) throw new Error('الخدمة غير متاحة حاليًا.');
  await setDoc(doc(db, 'invitations', slug, 'prefs', 'albumExtra'), { requested: true, requestedAt: new Date().toISOString() });
}

export async function addAlbumPhoto(slug: string, file: File, used: string[], limit = BASE_ALBUM_PHOTOS): Promise<AlbumPhoto> {
  if (!db) throw new Error('الخدمة غير متاحة حاليًا.');
  if (!file.type.startsWith('image/')) throw new Error('اختر صورة فقط.');
  const free = Array.from({ length: limit }, (_, i) => String(i)).find((k) => !used.includes(k));
  if (free === undefined) throw new Error(`وصلت للحد الأقصى (${limit} صورة). احذف صورة لإضافة غيرها.`);
  const data = await shrink(file);
  await setDoc(doc(db, 'invitations', slug, 'album', free), { i: Number(free), data, createdAt: new Date().toISOString() });
  return { id: free, data };
}

export async function deleteAlbumPhoto(slug: string, id: string): Promise<void> {
  if (!db) return;
  await deleteDoc(doc(db, 'invitations', slug, 'album', id));
}
