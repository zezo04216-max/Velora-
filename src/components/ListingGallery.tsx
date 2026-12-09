import { requireAccount } from '../utils/authGate';
import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { galleryLimit, PLAN_LIMITS } from '../utils/clientApi';
import { TierTag } from './TierFrame';
import { TrialNoticeModal, noticeSeen, markNotice } from './TrialNoticeModal';
import { SwipeLightbox } from './SwipeLightbox';
import { addGalleryPhoto, approvePendingPhoto, deleteGalleryPhoto, deletePendingPhoto, loadGallery, loadGalleryPage, loadPendingGallery, type GalleryCol, type GalleryPhoto } from '../utils/listingGallery';

/** Extra photos for a listing. Visitors load them on tap (saves reads); the owner/admin can upload up to the plan limit. */
export const ListingGallery: React.FC<{ col: GalleryCol; id: string; ownerId: string; canEdit: boolean; isAdmin?: boolean; trial?: boolean }> = ({ col, id, ownerId, canEdit, isAdmin, trial }) => {
  const [photos, setPhotos] = useState<GalleryPhoto[] | null>(null);
  const [pending, setPending] = useState<GalleryPhoto[]>([]);
  const [note, setNote] = useState(false);
  const [limit, setLimit] = useState(10);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [bigIdx, setBigIdx] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [lastI, setLastI] = useState<number | null>(null);
  const [paging, setPaging] = useState(false);
  const nextPage = async () => {
    setPaging(true);
    const r = await loadGalleryPage(col, id, lastI);
    setPhotos((x) => [...(x || []), ...r.photos.map(({ id: k, data }) => ({ id: k, data }))]);
    if (r.photos.length) setLastI(r.photos[r.photos.length - 1].i);
    setMore(r.more);
    setPaging(false);
  };
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotos(null);
    if (canEdit) {
      loadGallery(col, id).then(setPhotos);
      loadPendingGallery(col, id).then(setPending);
      if (isAdmin) setLimit(120);
      else galleryLimit(col, ownerId, id).then(setLimit).catch(() => {});
    }
  }, [col, id, canEdit, isAdmin, ownerId]);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setMsg('');
    let cur = photos || [];
    let curP = pending;
    try {
      for (const f of Array.from(files)) {
        const p = await addGalleryPhoto(col, id, f, cur.map((x) => x.id), limit, !!isAdmin, curP.map((x) => x.id));
        if (p.pending) { curP = [...curP, p]; setPending(curP); } else { cur = [...cur, p]; setPhotos(cur); }
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذر رفع الصورة.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section dir="rtl" className="velora-card rounded-3xl p-5 space-y-3" data-testid="listing-gallery">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#24172E] inline-flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#5B3278]" />
          معرض الصور{photos ? ` (${photos.length}${canEdit ? `/${limit}` : ''})` : ''}
        </h2>
        {photos === null && (
          <button type="button" onClick={() => { if (!canEdit && !requireAccount()) return; if (canEdit) void loadGallery(col, id).then(setPhotos); else void nextPage(); }} className="px-3 py-1.5 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-xs font-bold">
            عرض الصور
          </button>
        )}
      </div>
      {note && <TrialNoticeModal tier="platinum" feature="معرض صور موسّع حتى 120 صورة" onClose={() => { setNote(false); fileRef.current?.click(); }} />}
      {canEdit && (
        <>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
          <button type="button" disabled={busy || (photos?.length || 0) + pending.length >= limit} onClick={() => { if (trial && !noticeSeen('gallery')) { markNotice('gallery'); setNote(true); } else fileRef.current?.click(); }} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#5B3278] text-white text-sm font-bold disabled:opacity-50">
            <Upload className="w-4 h-4" />
            {busy ? 'جاري الرفع...' : 'رفع صور للمعرض'}
          </button>
          <p className="text-[11px] text-[#7A6A88]">الحد الأقصى حسب باقتك: {limit} صورة.</p>
          {!isAdmin && (() => {
            const L = PLAN_LIMITS[col];
            const owner = (['starter', 'royal', 'platinum'] as const).find((t) => L[t].photos === limit);
            const up = (['royal', 'platinum'] as const).filter((t) => L[t].photos > limit);
            return (
              <div className="flex flex-wrap items-center gap-1.5" data-testid="gallery-tier-tags">
                {trial && owner && <TierTag tier={owner} open={trial} />}
                {!trial && up.map((t) => (<span key={t} className="text-[11px] text-[#7A6A88]">حتى {L[t].photos} صورة <TierTag tier={t} /></span>))}
              </div>
            );
          })()}
        </>
      )}
      {msg && <p className="text-xs font-semibold text-[#9A2D3C]">{msg}</p>}
      {canEdit && pending.length > 0 && (
        <div className="space-y-2" data-testid="gallery-pending">
          <p className="text-xs font-bold text-[#8E6F2D]">{isAdmin ? 'صور بانتظار اعتمادك' : 'قيد المراجعة: هذه الصور لن تظهر للعملاء حتى يعتمدها الأدمن'}</p>
          <div className="grid grid-cols-3 gap-2">
            {pending.map((p) => (
              <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden border-2 border-dashed border-[#E9D9A8]">
                <img src={p.data} alt="" className="w-full h-full object-cover opacity-80" />
                <div className="absolute bottom-1 inset-x-1 flex gap-1">
                  {isAdmin && (
                    <button type="button" className="flex-1 py-1 rounded-md bg-[#5B3278] text-white text-[10px] font-bold"
                      onClick={() => { approvePendingPhoto(col, id, p.id).then(() => { setPending((x) => x.filter((y) => y.id !== p.id)); loadGallery(col, id).then(setPhotos); }).catch((e) => setMsg(e instanceof Error ? e.message : 'تعذر الاعتماد.')); }}>اعتماد</button>
                  )}
                  <button type="button" className="flex-1 py-1 rounded-md bg-white/90 text-[#9A2D3C] text-[10px] font-bold"
                    onClick={() => { setPending((x) => x.filter((y) => y.id !== p.id)); deletePendingPhoto(col, id, p.id).catch(() => {}); }}>{isAdmin ? 'رفض' : 'حذف'}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {photos && photos.length === 0 && <p className="text-xs text-[#7A6A88]">لا توجد صور إضافية بعد.</p>}
      {photos && photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p, i) => (
            <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden border border-[#E8DCF3] bg-white">
              <button type="button" onClick={() => setBigIdx(i)} className="w-full h-full">
                <img src={p.data} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              </button>
              {canEdit && (
                <button
                  type="button"
                  aria-label="حذف الصورة"
                  onClick={() => {
                    setPhotos((x) => (x || []).filter((y) => y.id !== p.id));
                    deleteGalleryPhoto(col, id, p.id).catch(() => {});
                  }}
                  className="absolute top-1 left-1 p-1.5 rounded-lg bg-white/90 text-[#9A2D3C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {!canEdit && photos && photos.length > 0 && more && (
        <button type="button" disabled={paging} onClick={() => void nextPage()} className="w-full py-2 rounded-xl bg-[#F3ECF9] text-[#5B3278] text-xs font-bold disabled:opacity-60">
          {paging ? '...' : 'عرض المزيد'}
        </button>
      )}
      {bigIdx !== null && photos && (
        <SwipeLightbox photos={photos.map((p) => p.data)} index={bigIdx} onIndex={setBigIdx} onClose={() => setBigIdx(null)} />
      )}
    </section>
  );
};
