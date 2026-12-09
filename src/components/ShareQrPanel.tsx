import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, QrCode, Share2 } from 'lucide-react';
import qrcode from 'qrcode-generator';

/** Short link + QR for a hall or photographer profile. Shown to the owner and admin. */
export const ShareQrPanel: React.FC<{ path: string; title: string }> = ({ path, title }) => {
  const url = `${window.location.origin}${path}`;
  const ref = useRef<HTMLCanvasElement>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const n = qr.getModuleCount();
    const cell = 8;
    const pad = 3 * cell;
    const size = n * cell + pad * 2;
    const c = ref.current;
    if (!c) return;
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#3B1D52';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) g.fillRect(pad + k * cell, pad + r * cell, cell, cell);
  }, [url]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMsg('تم نسخ الرابط');
    } catch {
      setMsg(url);
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* cancelled */
      }
    }
    void copy();
  };
  const download = () => {
    const c = ref.current;
    if (!c) return;
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = 'velora-qr.png';
    a.click();
  };

  return (
    <div className="velora-card rounded-3xl p-5 flex flex-col sm:flex-row items-center gap-4" data-testid="share-qr">
      <canvas ref={ref} className="w-32 h-32 rounded-xl border border-[#E8DCF3] shrink-0" />
      <div className="space-y-2 min-w-0 w-full">
        <div className="flex items-center gap-2 text-sm font-bold text-[#24172E]">
          <QrCode className="w-4 h-4 text-[#5B3278]" />
          <span>رابط مختصر وQR للصفحة</span>
        </div>
        <p className="text-xs text-[#6B5A78]">اطبع الكود أو شاركه، وكل من يمسحه يفتح صفحتك مباشرة.</p>
        <div className="text-[11px] font-semibold text-[#5B3278] bg-[#FAF7FD] border border-[#E8DCF3] rounded-lg px-2.5 py-1.5 truncate" dir="ltr">{url}</div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B3278] text-white text-xs font-bold"><Copy className="w-3.5 h-3.5" />نسخ الرابط</button>
          <button type="button" onClick={share} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E8DCF3] text-[#5B3278] text-xs font-bold"><Share2 className="w-3.5 h-3.5" />مشاركة</button>
          <button type="button" onClick={download} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E8DCF3] text-[#5B3278] text-xs font-bold"><Download className="w-3.5 h-3.5" />تحميل QR</button>
        </div>
        {msg && <p className="text-[11px] text-[#2F7A4B] font-semibold" dir="ltr">{msg}</p>}
      </div>
    </div>
  );
};
