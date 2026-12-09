// Listing photos in a private R2 bucket (binding PHOTOS). The bucket is never public: every read goes through here.
// Public read: only photos that have an approved doc in the public gallery. Pending photos: owner or admin only.
// Writes: the signed-in owner (pending) or the admin (public). Firestore stays the source of truth and its rules decide access.
const PROJECT = 'velora-6f788';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const ADMIN_UID = 'MPopbY4XntM3MZeaEFJhv1Eu2Dx1';
const MAX_BYTES = 1_800_000;
const COLS = ['venues', 'photographers', 'services'];

const bad = (s = 400, m = 'bad') => new Response(m, { status: s });
const uidOf = (token) => {
  try { const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return String(p.user_id || p.sub || ''); } catch { return ''; }
};
function parse(url) {
  const col = url.searchParams.get('col') || '', id = url.searchParams.get('id') || '';
  const n = url.searchParams.get('n') || '';
  if (!COLS.includes(col) || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || !/^([0-9]|[1-9][0-9]|1[0-9][0-9])$/.test(n)) return null;
  return { col, id, n, pending: url.searchParams.get('pending') === '1' };
}
// Firestore validates the token itself: a 200 on the listing doc with the caller's token proves they may read it.
async function mayWrite(token, col, id) {
  if (!token) return false;
  const uid = uidOf(token);
  if (!uid) return false;
  const r = await fetch(`${FS}/${col}/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return false;
  if (uid === ADMIN_UID) return true;
  const d = await r.json();
  return d.fields?.ownerId?.stringValue === uid;
}
const keyOf = (col, id, n, pending) => `${col}/${id}/${pending ? 'p' : 'g'}/${n}`;
const tokenOf = (request) => (request.headers.get('Authorization') || '').replace(/^Bearer /, '');

export async function onRequestGet({ request, env }) {
  if (!env.PHOTOS) return bad(503, 'off');
  const url = new URL(request.url);
  const p = parse(url);
  if (!p) return bad();
  const token = tokenOf(request);
  if (!token) return bad(401, 'login');
  const sub = p.pending ? 'galleryPending' : 'gallery';
  const r = await fetch(`${FS}/${p.col}/${p.id}/${sub}/${p.n}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return bad(404, 'none');
  const d = await r.json();
  if (d.fields?.r2?.booleanValue !== true) return bad(404, 'none');
  const o = await env.PHOTOS.get(keyOf(p.col, p.id, p.n, p.pending));
  if (!o) return bad(404, 'none');
  return new Response(o.body, { headers: {
    'Content-Type': o.httpMetadata?.contentType || 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': p.pending ? 'private, no-store' : 'private, max-age=604800',
  } });
}

export async function onRequestPost({ request, env }) {
  if (!env.PHOTOS) return bad(503, 'off');
  const url = new URL(request.url);
  const token = tokenOf(request);
  if (url.searchParams.get('action') === 'publish') {
    const col = url.searchParams.get('col') || '', id = url.searchParams.get('id') || '';
    const from = url.searchParams.get('from') || '', to = url.searchParams.get('to') || '';
    const re = /^([0-9]|[1-9][0-9]|1[0-9][0-9])$/;
    if (!COLS.includes(col) || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || !re.test(from) || !re.test(to)) return bad();
    if (uidOf(token) !== ADMIN_UID || !(await mayWrite(token, col, id))) return bad(403, 'no');
    const o = await env.PHOTOS.get(keyOf(col, id, from, true));
    if (!o) return bad(404, 'none');
    await env.PHOTOS.put(keyOf(col, id, to, false), o.body, { httpMetadata: o.httpMetadata });
    await env.PHOTOS.delete(keyOf(col, id, from, true));
    return Response.json({ ok: true });
  }
  const p = parse(url);
  if (!p) return bad();
  // Only the admin writes straight to the public gallery; owners write pending photos.
  if (!p.pending && uidOf(token) !== ADMIN_UID) return bad(403, 'no');
  if (!(await mayWrite(token, p.col, p.id))) return bad(403, 'no');
  const type = (request.headers.get('Content-Type') || '').split(';')[0];
  if (type !== 'image/jpeg' && type !== 'image/webp') return bad(415, 'type');
  const buf = await request.arrayBuffer();
  if (buf.byteLength < 100 || buf.byteLength > MAX_BYTES) return bad(413, 'size');
  const h = new Uint8Array(buf.slice(0, 12));
  const jpeg = h[0] === 0xff && h[1] === 0xd8;
  const webp = h[0] === 0x52 && h[1] === 0x49 && h[8] === 0x57 && h[9] === 0x45;
  if (!(type === 'image/jpeg' ? jpeg : webp)) return bad(415, 'type');
  await env.PHOTOS.put(keyOf(p.col, p.id, p.n, p.pending), buf, { httpMetadata: { contentType: type } });
  return Response.json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  if (!env.PHOTOS) return bad(503, 'off');
  const url = new URL(request.url);
  const p = parse(url);
  if (!p) return bad();
  if (!(await mayWrite(tokenOf(request), p.col, p.id))) return bad(403, 'no');
  await env.PHOTOS.delete(keyOf(p.col, p.id, p.n, p.pending));
  return Response.json({ ok: true });
}
