export type Occasion = 'wedding' | 'engagement';
export type OccasionChoice = Occasion | 'both';

const KEY = 'velora_occasion';
/** Service categories that belong to the engagement tab. */
export const ENGAGEMENT_CATS = ['kosha', 'cars', 'session_location', 'music'];

export function getOccasion(): Occasion | null {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === 'wedding' || v === 'engagement' ? v : null;
  } catch {
    return null;
  }
}
export function setOccasion(o: Occasion): void {
  try { sessionStorage.setItem(KEY, o); } catch { /* ignore */ }
}
export function clearOccasion(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
}
/** Listings saved before this feature have no occasions and count as both. */
export function matchesOccasion(occasions: string[] | undefined, occ: Occasion | null): boolean {
  if (!occ || !occasions || occasions.length === 0) return true;
  return occasions.includes(occ);
}
export function occasionsFromChoice(c: OccasionChoice): Occasion[] {
  return c === 'both' ? ['wedding', 'engagement'] : [c];
}
