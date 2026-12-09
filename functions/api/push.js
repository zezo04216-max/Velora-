// Free Web Push sender (VAPID, no paid service). Caller must be signed in (Firebase ID token);
// the recipient's subscriptions are read from Firestore with the caller's own token, under the rules.
const PROJECT = 'velora-6f788';
const FS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const VAPID_PUBLIC = 'BBHRkNSW-7iKfJ2TL2kAF2kbuN-ulBcBB9JoSkXXyBjCzi6G34HEULP2bjzvmK_K5g1QNuxZMZ0saSv8q2EbtFY';
const SUBJECT = 'mailto:zezo04216@gmail.com';
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const enc = new TextEncoder();

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

async function vapidHeader(endpoint, env) {
  const aud = new URL(endpoint).origin;
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${VAPID_PUBLIC}`;
}

async function encrypt(sub, payload) {
  const ua = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode('WebPush: info\0'), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = cat(enc.encode(payload), new Uint8Array([2]));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, data));
  const rs = new Uint8Array([0, 0, 0x10, 0]);
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

export async function onRequestPost({ request, env }) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!token || !env.VAPID_PRIVATE_JWK) return new Response('unauthorized', { status: 401 });
  let b;
  try { b = await request.json(); } catch { return new Response('bad', { status: 400 }); }
  const to = String(b.to || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(to)) return new Response('bad', { status: 400 });
  const title = String(b.title || 'VÉLORA').slice(0, 80);
  const body = String(b.body || '').slice(0, 160);
  const url = String(b.url || '/').startsWith('/') ? String(b.url || '/').slice(0, 120) : '/';
  const r = await fetch(`${FS}/pushSubs/${to}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401 || r.status === 403) return new Response('unauthorized', { status: 401 });
  if (!r.ok) return Response.json({ sent: 0 });
  const doc = await r.json();
  const vals = doc.fields?.subs?.arrayValue?.values || [];
  const subs = vals.map((v) => v.mapValue.fields).map((f) => ({ endpoint: f.endpoint?.stringValue, p256dh: f.p256dh?.stringValue, auth: f.auth?.stringValue })).filter((s) => s.endpoint && s.p256dh && s.auth && s.endpoint.startsWith('https://')).slice(0, 5);
  const payload = JSON.stringify({ title, body, url });
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      const res = await fetch(s.endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(s.endpoint, env), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' }, body: await encrypt(s, payload) });
      if (res.ok) sent++;
    } catch { /* dead endpoint */ }
  }));
  return Response.json({ sent });
}
