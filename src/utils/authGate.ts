/** Guests can browse; contact and gallery photos need an account. App publishes the auth state here. */
let signedIn = false;
let pending = true;
export const setAuthState = (u: boolean, p: boolean) => { signedIn = u; pending = p; };
/** True when the action may go ahead. For guests it opens the signup page and returns false. */
export function requireAccount(): boolean {
  if (signedIn || pending) return true;
  window.dispatchEvent(new Event('velora-need-auth'));
  return false;
}
