import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import './themes.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // A new deploy takes over the open page: reload once so nobody keeps an old build.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => reg.update().catch(() => {});
      window.setInterval(check, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}

const inviteSlug = (() => {
  try {
    const v = new URLSearchParams(window.location.search).get('invite');
    return v && v.trim() ? v.trim() : null;
  } catch {
    return null;
  }
})();

const mount = async () => {
  const root = createRoot(document.getElementById('root')!);
  if (inviteSlug) {
    const { default: GuestApp } = await import('./GuestApp.tsx');
    root.render(
      <StrictMode>
        <GuestApp slug={inviteSlug} />
      </StrictMode>
    );
  } else {
    const { default: App } = await import('./App.tsx');
    root.render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  }
};
void mount();
