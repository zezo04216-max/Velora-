// Referral codes + discount wheel. The spin result is decided HERE on the server only;
// the client just shows what this endpoint returns. Odds never leave the server.
//
// Firestore access uses the caller's own Firebase ID token, and Firestore rules decide
// access (same pattern as /api/photo). Writes that a user must not do directly carry a
// `seal` field that only this function knows; the rules require it, so direct client
// writes to referral state are rejected. The seal lives in this file + the rules, and
// neither is shipped to browsers.
//
// Data:
//   referralAccounts/{uid}  { code, referredBy?, cycle, count, spinUsedCycle?,
//                             discountPct?, discountExpiresAt?, discountPlanScope?, updatedAt, seal }
//   referralCodes/{code}    { uid, createdAt, seal }          (code -> owner lookup)
//   referrals/{referredUid} { referrerUid, code, createdAt, counted, seal }  (admin reads)
//   config/referral         { invitesPerSpin, expiryDays }    (public read, admin write)
// Weights are hardcoded below (server-side only, per owner's instruction).

const PROJECT = 'velora-6f788';
const fsBase = (env) => (env && env.FS_BASE) || `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
const SEAL = 'velora-ref-seal-9c27d4e1a6f3';

// Weighted odds per 10,000 (server-side secret). P(15-25%) = 333/10000 ≈ 1 in 30 spins.
// <=12% discount applies to 3-month plans; >12% applies to yearly plans.
const WHEEL = [
  { pct: 5, w: 3000, scope: 'باقات الـ 3 شهور' },
  { pct: 7, w: 2600, scope: 'باقات الـ 3 شهور' },
  { pct: 10, w: 2200, scope: 'باقات الـ 3 شهور' },
  { pct: 12, w: 1367, scope: 'باقات الـ 3 شهور' },
  { pct: 15, w: 200, scope: 'الباقات السنوية' },
  { pct: 20, w: 100, scope: 'الباقات السنوية' },
  { pct: 25, w: 33, scope: 'الباقات السنوية' },
];
const DEFAULT_CFG = { invitesPerSpin: 8, expiryDays: 30 };

const bad = (s = 400, m = 'bad') => new Response(JSON.stringify({ error: m }), { status: s, headers: { 'Content-Type': 'application/json' } });
const ok = (o) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } });
const tokenOf = (request) => (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
const uidOf = (token) => {
  try { const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return String(p.user_id || p.sub || ''); } catch { return ''; }
};
const s = (v) => ({ stringValue: v });
const i = (v) => ({ integerValue: String(v) });
const b = (v) => ({ booleanValue: !!v });

async function getDoc(base, path, token) {
  const r = await fetch(`${base}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  return (await r.json()).fields || {};
}
async function putDoc(base, path, fields, token) {
  const r = await fetch(`${base}/${path}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  return r.ok;
}
const sv = (f, k) => (f && f[k] && typeof f[k].stringValue === 'string' ? f[k].stringValue : '');
const iv = (f, k) => (f && f[k] && f[k].integerValue != null ? Number(f[k].integerValue) : 0);

// Cairo month cycle: invites reset every month.
const cycleNow = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit' }).format(new Date());

// Arabic -> rough latin for the code base; falls back to email prefix, then 'velora'.
const AR2LAT = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 's', ج: 'g', ح: 'h', خ: 'kh', د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w', ؤ: 'w', ي: 'y', ى: 'a', ئ: 'y', ة: 'a', ' ': '-', '-': '-' };
function codeBase(name, email) {
  let out = '';
  for (const ch of String(name || '')) out += AR2LAT[ch] != null ? AR2LAT[ch] : (/[a-z0-9]/i.test(ch) ? ch : '');
  out = out.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
  if (out.length < 3) out = String(email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
  return out.length >= 3 ? out : 'velora';
}

function pick() {
  const total = WHEEL.reduce((a, x) => a + x.w, 0);
  let r = Math.floor(Math.random() * total);
  for (const x of WHEEL) { if ((r -= x.w) < 0) return x; }
  return WHEEL[0];
}

async function cfg(base, token) {
  const f = await getDoc(base, 'config/referral', token).catch(() => null);
  return {
    invitesPerSpin: iv(f, 'invitesPerSpin') || DEFAULT_CFG.invitesPerSpin,
    expiryDays: iv(f, 'expiryDays') || DEFAULT_CFG.expiryDays,
  };
}

// A live paid subscription freezes invites + discount until it ends (owner's rule).
async function subscribedUntil(base, token, uid) {
  const q = {
    structuredQuery: {
      from: [{ collectionId: 'subscriptions' }],
      where: { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: uid } } },
      limit: 25,
    },
  };
  try {
    const r = await fetch(`${base}:runQuery`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(q) });
    if (!r.ok) return '';
    const rows = await r.json();
    const now = new Date().toISOString();
    let until = '';
    for (const row of rows) {
      const f = row.document && row.document.fields;
      if (!f) continue;
      const u = sv(f, 'membershipUntil') || sv(f, 'endsAt') || '';
      if (u && u > now && u > until) until = u;
    }
    return until;
  } catch { return ''; }
}

async function ensureAccount(base, token, uid) {
  let f = await getDoc(base, `referralAccounts/${uid}`, token);
  if (f && sv(f, 'code')) return { f, fresh: false };
  const u = await getDoc(base, `users/${uid}`, token);
  const baseCode = codeBase(sv(u, 'name'), sv(u, 'email'));
  let code = baseCode;
  for (let n = 2; ; n++) {
    const owner = await getDoc(base, `referralCodes/${code}`, token);
    if (!owner) break;
    if (sv(owner, 'uid') === uid) return { f: f || { code: s(code) }, fresh: false };
    code = `${baseCode}-${n}`;
  }
  const now = new Date().toISOString();
  if (!(await putDoc(base, `referralCodes/${code}`, { uid: s(uid), createdAt: s(now), seal: s(SEAL) }, token))) return null;
  const acct = { code: s(code), cycle: s(cycleNow()), count: i(0), updatedAt: s(now), seal: s(SEAL) };
  if (!(await putDoc(base, `referralAccounts/${uid}`, acct, token))) return null;
  return { f: acct, fresh: true };
}

function state(f, c, sub) {
  const cycle = cycleNow();
  const count = sv(f, 'cycle') === cycle ? iv(f, 'count') : 0;
  const spun = sv(f, 'spinUsedCycle') === cycle;
  const exp = sv(f, 'discountExpiresAt');
  const discount = iv(f, 'discountPct') && exp > new Date().toISOString()
    ? { pct: iv(f, 'discountPct'), expiresAt: exp, scope: sv(f, 'discountPlanScope') }
    : null;
  return {
    code: sv(f, 'code'),
    referredBy: sv(f, 'referredBy') || null,
    invites: count,
    invitesPerSpin: c.invitesPerSpin,
    canSpin: !spun && !sub && count >= c.invitesPerSpin,
    spunThisCycle: spun,
    frozenUntil: sub || null,
    discount,
  };
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const base = fsBase(env);
  const token = tokenOf(request);
  const uid = uidOf(token);
  if (!uid) return bad(401, 'login');
  const url = new URL(request.url);
  if (url.searchParams.get('action') !== 'status') return bad();
  const c = await cfg(base, token);
  const f = await getDoc(base, `referralAccounts/${uid}`, token);
  if (!f) return ok({ state: null });
  const sub = await subscribedUntil(base, token, uid);
  return ok({ state: state(f, c, sub) });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const base = fsBase(env);
  const token = tokenOf(request);
  const uid = uidOf(token);
  if (!uid) return bad(401, 'login');
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || '';
  const body = await request.json().catch(() => ({}));
  const now = new Date().toISOString();
  const c = await cfg(base, token);

  if (action === 'init') {
    const r = await ensureAccount(base, token, uid);
    if (!r) return bad(500, 'init');
    return ok({ code: sv(r.f, 'code'), fresh: r.fresh });
  }

  if (action === 'apply') {
    const code = String(body.code || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (code.length < 3) return bad(400, 'code');
    const mine = await ensureAccount(base, token, uid);
    if (!mine) return bad(500, 'init');
    if (sv(mine.f, 'referredBy')) return bad(409, 'already');
    if (sv(mine.f, 'code') === code) return bad(400, 'self');
    const owner = await getDoc(base, `referralCodes/${code}`, token);
    const referrerUid = sv(owner, 'uid');
    if (!referrerUid || referrerUid === uid) return bad(404, 'no-code');
    // The invited account is brand new (one apply ever) -> counted as a real invite.
    if (!(await putDoc(base, `referrals/${uid}`, { referrerUid: s(referrerUid), code: s(code), createdAt: s(now), counted: b(true), seal: s(SEAL) }, token))) return bad(500, 'ref');
    const cycle = cycleNow();
    const refAcct = await getDoc(base, `referralAccounts/${referrerUid}`, token);
    const prev = sv(refAcct, 'cycle') === cycle ? iv(refAcct, 'count') : 0;
    const merged = {
      code: s(sv(refAcct, 'code') || code), cycle: s(cycle), count: i(prev + 1), updatedAt: s(now), seal: s(SEAL),
      ...(sv(refAcct, 'spinUsedCycle') ? { spinUsedCycle: s(sv(refAcct, 'spinUsedCycle')) } : {}),
      ...(iv(refAcct, 'discountPct') ? { discountPct: i(iv(refAcct, 'discountPct')) } : {}),
      ...(sv(refAcct, 'discountExpiresAt') ? { discountExpiresAt: s(sv(refAcct, 'discountExpiresAt')) } : {}),
      ...(sv(refAcct, 'discountPlanScope') ? { discountPlanScope: s(sv(refAcct, 'discountPlanScope')) } : {}),
      ...(sv(refAcct, 'referredBy') ? { referredBy: s(sv(refAcct, 'referredBy')) } : {}),
    };
    await putDoc(base, `referralAccounts/${referrerUid}`, merged, token);
    await putDoc(base, `referralAccounts/${uid}`, { ...mine.f, referredBy: s(code), updatedAt: s(now), seal: s(SEAL) }, token);
    return ok({ applied: true });
  }

  if (action === 'spin') {
    const f = await getDoc(base, `referralAccounts/${uid}`, token);
    if (!f) return bad(409, 'init');
    const sub = await subscribedUntil(base, token, uid);
    if (sub) return ok({ frozen: true, until: sub });
    const cycle = cycleNow();
    const count = sv(f, 'cycle') === cycle ? iv(f, 'count') : 0;
    if (sv(f, 'spinUsedCycle') === cycle) return bad(409, 'spun');
    if (count < c.invitesPerSpin) return ok({ need: c.invitesPerSpin - count });
    const win = pick();
    const expires = new Date(Date.now() + c.expiryDays * 86400000).toISOString();
    const merged = {
      code: s(sv(f, 'code')), cycle: s(cycle), count: i(count),
      spinUsedCycle: s(cycle), discountPct: i(win.pct), discountExpiresAt: s(expires), discountPlanScope: s(win.scope),
      ...(sv(f, 'referredBy') ? { referredBy: s(sv(f, 'referredBy')) } : {}),
      updatedAt: s(now), seal: s(SEAL),
    };
    if (!(await putDoc(base, `referralAccounts/${uid}`, merged, token))) return bad(500, 'spin');
    return ok({ pct: win.pct, scope: win.scope, expiresAt: expires });
  }

  return bad();
}
