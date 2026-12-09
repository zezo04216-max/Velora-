/** Navigate from anywhere and optionally ask the next screen to scroll to a section. */
export function goTo(route: string, focus?: string): void {
  try {
    if (focus) sessionStorage.setItem('velora-focus', focus);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent('velora-navigate', { detail: route }));
}
export function takeFocus(key: string): boolean {
  try {
    if (sessionStorage.getItem('velora-focus') === key) {
      sessionStorage.removeItem('velora-focus');
      return true;
    }
  } catch {
    /* ignore */
  }
  return false;
}
export function scrollToId(id: string, delay = 120): void {
  window.setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, delay);
}
