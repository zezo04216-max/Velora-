// Free invitation period, per account: 2 days from the account's own creation (profile.trialStartMs).
// Server side (firestore.rules): cards made in the period carry trialCard=true and stop working for guests once the
// owner's period ends (unless the owner has a live subscription). Switch off new free cards: set config/invitationTrial.enabled=false
// (see /tmp/trial_off.py) and TRIAL_ENABLED=false here.
export const TRIAL_ENABLED = true;
export const TRIAL_MS = 2 * 24 * 60 * 60 * 1000;
export const PROVIDER_TRIAL_MS = 30 * 24 * 60 * 60 * 1000;
export const providerTrialEndOf = (startMs?: number): number => (startMs && startMs > 0 ? startMs + PROVIDER_TRIAL_MS : 0);
export const isProviderTrialLive = (startMs: number | undefined, now = Date.now()): boolean =>
  TRIAL_ENABLED && providerTrialEndOf(startMs) > now;
export const trialEndOf = (startMs?: number): number => (startMs && startMs > 0 ? startMs + TRIAL_MS : 0);
export const isTrialLive = (startMs: number | undefined, now = Date.now()): boolean =>
  TRIAL_ENABLED && trialEndOf(startMs) > now;
