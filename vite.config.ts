import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'velora-html-tweaks',
        transformIndexHtml: {
          order: 'post' as const,
          handler(html: string, ctx: { bundle?: Record<string, { type: string; fileName: string; isEntry?: boolean; name?: string; imports?: string[]; dynamicImports?: string[]; facadeModuleId?: string | null }> }) {
            const key = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'firebase-applet-config.json'), 'utf8')).apiKey;
            let out = html.replace('__FB_KEY__', key);
            const b = ctx.bundle;
            if (b) {
              // The app chunk and everything it needs start downloading with the page, not after the first file runs.
              const app = Object.values(b).find((c) => c.type === 'chunk' && /^assets\/App-/.test(c.fileName));
              if (app) {
                const names = new Set<string>([app.fileName, ...(app.imports || [])]);
                const links = [...names].map((n) => `<link rel="modulepreload" crossorigin href="/${n}">`).join('');
                out = out.replace('</head>', links + '</head>');
              }
            }
            return out;
          },
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        devOptions: {
          enabled: true,
        },
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'VÉLORA — كل تفاصيل فرحتك تبدأ من هنا',
          short_name: 'VÉLORA',
          description:
            'منصة VÉLORA الاحترافية لتنظيم حفلات الزفاف، القاعات، المصورين، الخدمات المتكاملة، والدعوات الإلكترونية الفاخرة.',
          lang: 'ar',
          dir: 'rtl',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait-primary',
          theme_color: '#5B3278',
          background_color: '#FAF7FD',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,svg}'],
          globIgnores: ['demo/**', 'cards/**', 'assets/AdminDashboardView-*', 'assets/InvitationCardRenderer-*', 'assets/InvitationsView-*', 'assets/StandaloneInvitationView-*'],
          cleanupOutdatedCaches: true,
          importScripts: ['/push-sw.js'],
          skipWaiting: true,
          clientsClaim: true,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/cards/') || url.pathname.startsWith('/demo/'),
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'velora-art-cache', expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 14 } },
            },
            {
              urlPattern: ({ url }) =>
                url.pathname.startsWith('/api/venues') ||
                url.pathname.startsWith('/api/photographers') ||
                url.pathname.startsWith('/api/services'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'velora-catalog-cache',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 3,
                },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
