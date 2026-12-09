import { getAuth } from 'firebase/auth';

/**
 * Referral codes + discount wheel client. All decisions happen server-side in
 * /api/referral; this file only calls it and shows what comes back.
 */

export type ReferralState = {
  code: string;
  referredBy: string | null;
  invites: number;
  invitesPerSpin: number;
  canSpin: boolean;
  spunThisCycle: boolean;
  frozenUntil: string | null;
  discount: { pct: number; expiresAt: string; scope: string } | null;
};

async function call<T>(action: string, body?: unknown): Promise<T> {
  const u = getAuth().currentUser;
  if (!u) throw new Error('login');
  const t = await u.getIdToken();
  const r = await fetch(`/api/referral?action=${action}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const d = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(String(d.error || r.status));
  return d as T;
}

export const refStatus = () => call<{ state: ReferralState | null }>('status');
export const refInit = () => call<{ code: string; fresh: boolean }>('init', {});
export const refApply = (code: string) => call<{ applied: boolean }>('apply', { code });
export const refSpin = () => call<{ pct: number; scope: string; expiresAt: string; need?: number; frozen?: boolean; until?: string }>('spin', {});

/** Popup shows once per account per browser. */
const seenKey = (uid: string) => `velora_ref_welcome_${uid}`;
export const welcomeSeen = (uid: string) => {
  try { return localStorage.getItem(seenKey(uid)) === '1'; } catch { return true; }
};
export const markWelcomeSeen = (uid: string) => {
  try { localStorage.setItem(seenKey(uid), '1'); } catch { /* ignore */ }
};
