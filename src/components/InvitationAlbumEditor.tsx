import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { goTo, scrollToId } from '../utils/nav';
import { BASE_ALBUM_PHOTOS, EXTRA_ALBUM_PHOTOS, addAlbumPhoto, deleteAlbumPhoto, loadAlbum, loadAlbumExtra, requestAlbumExtra, type AlbumExtra, type AlbumPhoto } from '../utils/inviteAlbum';

/** Owner tool: wedding album. Upload needs the Premium package; photos stay visible after it ends. */
export const InvitationAlbumEditor: React.FC<{ slug: string; premium: boolean; admin?: boolean }> = ({ slug, premium, admin }) => {
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<AlbumPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [extra, setExtra] = useState<AlbumExtra>({ requested: false, approved: false });
  const MAX_ALBUM_PHOTOS = admin ? BASE_ALBUM_PHOTOS + EXTRA_ALBUM_PHOTOS : BASE_ALBUM_PHOTOS + (extra.approved ? EXTRA_ALBUM_PHOTOS : 0);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const h = (e: Event) => {
      if ((e as CustomEvent<string>).detail === slug) {
        setOpen(true);
        scrollToId(document.getElementById('workspace-album') ? 'workspace-album' : `album-${slug}`, 450);
      }
    };
    window.addEventListener('velora-open-album', h);
    return () => window.removeEventListener('velora-open-album', h);
  }, [slug]);

  useEffect(() => {
    loadAlbum(slug).then(setPhotos);
    loadAlbumExtra(slug).then(setExtra);
  }, [slug]);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setMsg('');
    let cur = photos;
    try {
      for (const f of Array.from(files)) {
        if (cur.length >= MAX_ALBUM_PHOTOS) throw new Error(`وصلت للحد الأقصى (${MAX_ALBUM_PHOTOS} صورة).`);
        const p = await addAlbumPhoto(slug, f, cur.map((x) => x.id), MAX_ALBUM_PHOTOS);
        cur = [...cur, p];
        setPhotos(cur);
      }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'تعذر رفع الصورة.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div id={`album-${slug}`} className="rounded-2xl border border-[#E8DCF3] bg-[#FAF7FD]">
      <button type="button" onClick={() => { setOpen((o) => !o); if (!open) scrollToId(`album-${slug}`, 250); }} className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-bold text-[#5B3278]">
        <span className="inline-flex items-center gap-2">
          <ImageIcon className="w-4 h-4" />
          ألبوم الفرح{photos.length ? ` (${photos.length}/${MAX_ALBUM_PHOTOS})` : ''}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 space-y-3">
          <p className="text-[11px] text-[#7A6A88] leading-relaxed">
            {premium
              ? `ارفع حتى ${MAX_ALBUM_PHOTOS} صورة من فرحك. تظهر للمدعوين في صفحة الدعوة وتبقى ظاهرة حتى بعد انتهاء اشتراكك.`
              : 'رفع الصور متاح لمشتركي باقة بريميوم. الصور المرفوعة تبقى ظاهرة حتى بعد انتهاء الاشتراك.'}
          </p>
          {!premium && (
            <button type="button" onClick={() => goTo('packages', 'plans')} className="px-4 py-2 rounded-xl bg-[#6E1F45] text-white text-xs font-bold">
              اشترك في بريميوم لرفع 50 صورة
            </button>
          )}
          {premium && (
            <>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
              <button
                type="button"
                disabled={busy || photos.length >= MAX_ALBUM_PHOTOS}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#6E1F45] text-white text-sm font-bold disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {busy ? 'جاري الرفع...' : 'رفع صور'}
              </button>
            </>
          )}
          {premium && !admin && photos.length >= BASE_ALBUM_PHOTOS && !extra.approved && (
            extra.requested ? (
              <p className="text-xs font-semibold text-[#8E6F2D] bg-[#FDF7EA] border border-[#EAD6A5] rounded-xl p-2.5">تم إرسال طلب مساحة إضافية. سيتواصل معك فريق VÉLORA للدفع (200 ج) والتفعيل.</p>
            ) : (
              <button
                type="button"
                onClick={() => requestAlbumExtra(slug).then(() => setExtra({ requested: true, approved: false })).catch(() => setMsg('تعذر إرسال الطلب.'))}
                className="px-4 py-2 rounded-xl border border-[#6E1F45] text-[#6E1F45] text-xs font-bold"
              >
                مساحة إضافية: {EXTRA_ALBUM_PHOTOS} صورة بـ 200 ج
              </button>
            )
          )}
          {msg && <p className="text-xs font-semibold text-[#9A2D3C]">{msg}</p>}
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden border border-[#E8DCF3] bg-white">
                  <img src={p.data} alt="" className="w-full h-full object-cover" />
                  {premium && (
                    <button
                      type="button"
                      aria-label="حذف الصورة"
                      onClick={() => {
                        setPhotos((x) => x.filter((y) => y.id !== p.id));
                        deleteAlbumPhoto(slug, p.id).catch(() => {});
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
        </div>
      )}
    </div>
  );
};
