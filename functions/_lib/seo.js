const ORIGIN = 'https://velora-q4w.pages.dev';
const FS = 'https://firestore.googleapis.com/v1/projects/velora-6f788/databases/(default)/documents';

const sv = (f, k) => (f && f[k] && typeof f[k].stringValue === 'string' ? f[k].stringValue : '');

async function getListing(coll, id) {
  try {
    const r = await fetch(`${FS}/${coll}/${encodeURIComponent(id)}`, { cf: { cacheTtl: 300, cacheEverything: true } });
    if (r.status === 404 || r.status === 403) return 'gone'; // missing or not publicly readable (deleted, pending, rejected)
    if (!r.ok) return null;
    const d = await r.json();
    const f = d.fields || {};
    if (sv(f, 'status') !== 'approved') return null;
    const name = coll === 'venues' ? sv(f, 'titleAr') : sv(f, 'displayName');
    const desc = coll === 'venues' ? sv(f, 'descriptionAr') : sv(f, 'bioAr');
    const cover = sv(f, 'coverImage');
    if (!name) return null;
    return { name, desc, city: sv(f, 'city'), cover };
  } catch {
    return null;
  }
}

async function listApproved(coll) {
  const q = { structuredQuery: { from: [{ collectionId: coll }], where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'approved' } } }, limit: 500 } };
  try {
    const r = await fetch(`${FS}:runQuery`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
    const rows = await r.json();
    return rows.filter((x) => x.document).map((x) => x.document.name.split('/').pop());
  } catch {
    return [];
  }
}

const abs = (u) => (!u ? `${ORIGIN}/og-logo-v2.png` : /^https?:/i.test(u) ? u : u.startsWith('data:') ? `${ORIGIN}/og-logo-v2.png` : `${ORIGIN}${u.startsWith('/') ? '' : '/'}${u}`);

// Serves the app shell with the real title / description / preview image for one listing.
export async function renderListing(context, coll, id, canonicalPath) {
  const url = new URL(context.request.url);
  const shellRes = await context.env.ASSETS.fetch(new Request(`${url.origin}/`, { headers: context.request.headers }));
  const l = await getListing(coll, id);
  if (l === 'gone') { // record no longer exists: real 404 (app shell still renders its own not-found view) so search engines drop the URL
    const r404 = new Response(shellRes.body, shellRes);
    return new Response(r404.body, { status: 404, headers: r404.headers });
  }
  if (!l) return shellRes;
  const kind = coll === 'venues' ? 'قاعة أفراح' : 'مصور زفاف';
  const title = `${l.name}${l.city ? ` - ${l.city}` : ''} | VÉLORA`;
  const desc = (l.desc || `${kind} على منصة VÉLORA. شوف الصور واطلب السعر واحجز مباشرة.`).slice(0, 180);
  const canon = `${ORIGIN}${canonicalPath}`;
  const img = abs(l.cover);
  const set = (attr, val) => ({ element(e) { e.setAttribute(attr, val); } });
  const rw = new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(title); } })
    .on('meta[name="description"]', set('content', desc))
    .on('meta[property="og:title"]', set('content', title))
    .on('meta[property="og:description"]', set('content', desc))
    .on('meta[property="og:url"]', set('content', canon))
    .on('meta[property="og:image"]', set('content', img))
    .on('meta[name="twitter:image"]', set('content', img))
    .on('meta[property="og:image:width"]', set('content', '1200'))
    .on('meta[name="twitter:card"]', set('content', 'summary_large_image'))
    .on('link[rel="canonical"]', set('href', canon));
  const res = new Response(shellRes.body, shellRes);
  res.headers.set('Cache-Control', 'public, max-age=300');
  return rw.transform(res);
}

export { ORIGIN, listApproved };
