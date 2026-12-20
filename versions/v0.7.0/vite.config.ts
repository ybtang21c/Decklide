import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Applied to production builds only: Vite's dev server needs its HMR
// websocket and module evaluation paths. Remote images are permitted in the
// policy so the global allow switch can work, while the app still blocks them
// by default at the rendering layer.
const APP_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: http: https:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  // Approved Gate 0 CSP option A: remote image bytes can only be fetched
  // through the explicit FR-16 preparation pipeline; remote scripts/styles
  // remain blocked by default-src/script-src. The HTML export keeps
  // connect-src none.
  "connect-src 'self' http: https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const deckupCspPlugin = {
  name: 'deckup-csp',
  apply: 'build' as const,
  transformIndexHtml(html: string): string {
    const meta = `<meta http-equiv="Content-Security-Policy" content="${APP_CSP}" />`;
    return html.replace('</title>', `</title>\n    ${meta}`);
  },
};

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    deckupCspPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/favicon.svg', 'icons/favicon.png'],
      manifest: {
        name: 'Decklide — 只读幻灯片查看器',
        short_name: 'Decklide',
        description:
          'Decklide — 本地优先、可离线的只读 Markdown/Deckset 幻灯片查看器，支持实时刷新、主题与导出。',
        lang: 'zh-Hans',
        theme_color: '#ffffff',
        background_color: '#f5f5f7',
        display: 'standalone',
        orientation: 'landscape',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: [
          '**/*.{js,mjs,css,html,woff2,woff,ttf,otf,svg,png,ico,json,webmanifest,txt,md,mp4,webm,gif,pdf,bcmap,pfb,icc}',
          'LICENSE',
          'NOTICE',
        ],
        globIgnores: ['**/*.map'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    sourcemap: true,
    target: 'es2022',
  },
});
