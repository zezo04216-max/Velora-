import React, { useEffect, useState } from 'react';
import { collectionGroup, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../utils/firebase';
import { approvePendingPhoto, deletePendingPhoto, pendingSrc, type GalleryCol } from '../utils/listingGallery';

/** Approve every waiting gallery photo across venues, photographers and services (loops the per-photo approve). */
export async function approveAllPendingPhotos(): Promise<number> {
  if (!db) return 0;
  const s = await getDocs(query(collectionGroup(db, 'galleryPending'), limit(500)));
  let n = 0;
  for (const d of s.docs) {
    const [col, id, , pid] = d.ref.path.split('/');
    await approvePendingPhoto(col as GalleryCol, id, pid);
    n++;
  }
  window.dispatchEvent(new Event('velora-photos-changed'));
  return n;
}

type Item = { path: string; col: GalleryCol; id: string; pid: string; data: string };

/** Admin queue: gallery photos uploaded by owners that are waiting for approval. */
export const AdminPendingPhotos: React.FC = () => {
  const [items, setItems] = useState<Item[] | null>(null);
  const [msg, setMsg] = useState('');
  const load = async () => {
    if (!db) return setItems([]);
    try {
      const s = await getDocs(query(collectionGroup(db, 'galleryPending'), limit(60)));
      setItems(await Promise.all(s.docs.map(async (d) => {
        const [col, id, , pid] = d.ref.path.split('/');
        return { path: d.ref.path, col: col as GalleryCol, id, pid, data: await pendingSrc(col, id, pid, d.data() as { data?: string; r2?: boolean }) };
      })));
    } catch { setItems([]); }
  };
  useEffect(() => { void load(); const h = () => void load(); window.addEventListener('velora-photos-changed', h); return () => window.removeEventListener('velora-photos-changed', h); }, []);
  const [busy, setBusy] = useState(false);
  const approveMany = async (list: Item[]) => {
    setBusy(true); setMsg('');
    let ok = 0;
    for (const it of list) {
      try { await approvePendingPhoto(it.col, it.id, it.pid); ok++; } catch (e) { setMsg((e instanceof Error ? e.message : 'تعذر الاعتماد.') + ` (اتعتمد ${ok} من ${list.length})`); break; }
    }
    setBusy(false); await load();
  };
  if (!items || items.length === 0) return null;
  return (
    <div className="p-4 rounded-2xl bg-[#FDF7EA] border border-[#E9D9A8] space-y-3" data-testid="admin-pending-photos">
      <p className="text-sm font-bold text-[#8E6F2D]">صور بانتظار الاعتماد ({items.length})</p>
      <button type="button" disabled={busy} data-testid="approve-all-photos" onClick={() => approveMany(items)}
        className="w-full py-2.5 rounded-xl bg-[#5B3278] text-white text-xs font-bold disabled:opacity-60">{busy ? 'جاري الاعتماد...' : `اعتماد كل الصور (${items.length})`}</button>
      {msg && <p className="text-xs font-semibold text-[#9A2D3C]">{msg}</p>}
      {[...new Set(items.map((i) => i.col + '/' + i.id))].map((key) => {
        const group = items.filter((i) => i.col + '/' + i.id === key);
        return (
          <div key={key} className="space-y-2 p-2 rounded-xl bg-white/60 border border-[#E9D9A8]" data-testid="pending-group">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-[#5B3278]" dir="ltr">{key.split('/')[0]} · {key.split('/')[1].slice(-6)} ({group.length})</p>
              <button type="button" disabled={busy} data-testid="approve-listing-photos" onClick={() => approveMany(group)}
                className="px-3 py-1.5 rounded-lg bg-[#5B3278] text-white text-[11px] font-bold disabled:opacity-60">اعتماد كل صور الإعلان</button>
            </div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {group.map((it) => (
          <div key={it.path} className="space-y-1">
            <img src={it.data} alt="" className="w-full aspect-square object-cover rounded-lg" />
            <p className="text-[9px] text-[#6B5A78] truncate" dir="ltr">{it.col}/{it.id.slice(-6)}</p>
            <div className="flex gap-1">
              <button type="button" className="flex-1 py-1 rounded bg-[#5B3278] text-white text-[10px] font-bold"
                onClick={() => approvePendingPhoto(it.col, it.id, it.pid).then(load).catch((e) => setMsg(e instanceof Error ? e.message : 'تعذر الاعتماد.'))}>اعتماد</button>
              <button type="button" className="flex-1 py-1 rounded border border-[#E8DCF3] text-[#9A2D3C] text-[10px] font-bold"
                onClick={() => deletePendingPhoto(it.col, it.id, it.pid).then(load).catch(() => setMsg('تعذر الرفض.'))}>رفض</button>
            </div>
          </div>
        ))}
      </div>
          </div>
        );
      })}
    </div>
  );
};
