/** Scroll to the thing an action just produced and ring it with a rotating light so the user sees "this is it". */
export function spotlight(key: string, opts: { ms?: number } = {}): void {
  if (typeof document === 'undefined') return;
  const ms = opts.ms ?? 4200;
  let tries = 0;
  const find = () => {
    const el = document.querySelector<HTMLElement>(`[data-spot="${key}"]`);
    if (!el) {
      if (tries++ < 60) window.setTimeout(find, 50);
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      el.classList.add('velora-spot');
      window.setTimeout(() => el.classList.add('velora-spot-out'), ms - 500);
      window.setTimeout(() => el.classList.remove('velora-spot', 'velora-spot-out'), ms);
    }, 350);
  };
  find();
}
