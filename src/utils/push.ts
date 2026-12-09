import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

const VAPID_PUBLIC = 'BBHRkNSW-7iKfJ2TL2kAF2kbuN-ulBcBB9JoSkXXyBjCzi6G34HEULP2bjzvmK_K5g1QNuxZMZ0saSv8q2EbtFY';
const ADMIN_EMAIL = 'zezo04216@gmail.com';

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
export function pushPermission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported';
}
const keyId = () => {
  const u = auth?.currentUser;
  if (!u) return null;
  return u.email === ADMIN_EMAIL ? 'admin' : u.uid;
};
const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Call only from a user tap: asks permission, subscribes this device, saves it for the signed-in account. */
export async function enablePush(): Promise<'ok' | 'denied' | 'unsupported' | 'error'> {
  if (!pushSupported() || !db) return 'unsupported';
  const id = keyId();
  if (!id) return 'error';
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'denied';
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(VAPID_PUBLIC) }));
    const j = sub.toJSON();
    const entry = { endpoint: j.endpoint || '', p256dh: j.keys?.p256dh || '', auth: j.keys?.auth || '' };
    const ref = doc(db, 'pushSubs', id);
    const cur = await getDoc(ref).then((s) => ((s.data()?.subs as typeof entry[]) || [])).catch(() => []);
    const subs = [entry, ...cur.filter((x) => x.endpoint !== entry.endpoint)].slice(0, 5);
    await setDoc(ref, { subs, updatedAt: new Date().toISOString() });
    return 'ok';
  } catch {
    return 'error';
  }
}

/** Fire-and-forget phone push to a user id ('admin' for the admin). Never blocks or throws. */
export function pushTo(to: string, title: string, body: string, url = '/'): void {
  try {
    const u = auth?.currentUser;
    if (!u || !to) return;
    void u.getIdToken().then((t) =>
      fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ to, title, body, url }), keepalive: true }).catch(() => {}),
    ).catch(() => {});
  } catch { /* best effort */ }
}
