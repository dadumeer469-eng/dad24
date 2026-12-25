import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {prerenderPlugin} from './scripts/prerender-plugin.mjs';

function versionManifestPlugin(buildId: string): Plugin {
  const payload = JSON.stringify({
    buildId,
    builtAt: new Date().toISOString(),
  });
  return {
    name: 'dadu-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.end(payload);
      });
    },
  };
}

export default defineConfig(() => {
  const appBuildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  // Self-healing: if .env is missing, recreate it from process.env
  const envPath = path.resolve(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    console.log('Detected missing .env file. Recreating from system process environment...');
    let envContent = '';
    const keys = [
      'VITE_FIREBASE_API_KEY',
      'VITE_FIREBASE_AUTH_DOMAIN',
      'VITE_FIREBASE_PROJECT_ID',
      'VITE_FIREBASE_STORAGE_BUCKET',
      'VITE_FIREBASE_MESSAGING_SENDER_ID',
      'VITE_FIREBASE_APP_ID',
      'VITE_FIREBASE_DATABASE_ID',
      'VITE_GOOGLE_MAPS_API_KEY'
    ];
    for (const key of keys) {
      if (process.env[key]) {
        envContent += `${key}=${process.env[key]}\n`;
      }
    }
    if (!process.env.VITE_GOOGLE_MAPS_API_KEY && process.env.GOOGLE_MAPS_API_KEY) {
      envContent += `VITE_GOOGLE_MAPS_API_KEY=${process.env.GOOGLE_MAPS_API_KEY}\n`;
    }
    if (envContent) {
      fs.writeFileSync(envPath, envContent, 'utf-8');
      console.log('Successfully self-healed .env configuration!');
    } else {
      console.warn('Warning: Could not find system Firebase environment variables to write to .env');
    }
  }

  const mapsApiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    '';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        filename: 'sw.js',
        manifestFilename: 'manifest.json',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'logo.svg', 'logo-192.png'],
        manifest: {
          id: '/',
          name: 'Dadu Food — Fast Delivery',
          short_name: 'Dadu Food',
          description: 'Food, grocery & medicine delivery in Dadu City, Sindh — delivered hot in 20–35 minutes.',
          theme_color: '#E21B70',
          background_color: '#0B0B0F',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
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
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/AdminPanel-*.js','**/RiderPanel-*.js','**/leaflet-*.js','**/leaflet-*.css','**/AdminVoucherManager-*.js','**/UserVoucherInspectorModal-*.js','**/version.json'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          // /downloads/ (restaurant APK) navigation fallback se bahar:
          // warna service worker APK ki jagah index.html de deta tha
          // aur phone par "Page Not Found" aa jata tha.
          navigateFallbackDenylist: [/^\/api\//, /^\/__\//, /^\/downloads\//, /^\/version\.json$/, /\.apk$/, /\.mp3$/],
          runtimeCaching: [
            {
              // Dish/restaurant images: pehli dafa ke baad cache se, slow net par dobara download nahi
              urlPattern: /\/images\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'dadu-images',
                expiration: { maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      prerenderPlugin(),
      versionManifestPlugin(appBuildId),
    ],
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
      ...(mapsApiKey
        ? {
            'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': JSON.stringify(mapsApiKey),
          }
        : {}),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      // Split heavy vendor libs out of the first-paint chunk (perf audit
      // 2026-11-27: main bundle was 2.17 MB raw / ~585 KB gzip, single
      // chunk; Vite warned about chunks over 500 kB). Each vendor chunk is
      // cached independently and only downloaded when actually imported.
      chunkSizeWarningLimit: 500,
      // manualChunks nahi: natural splitting se leaflet/database sirf
      // lazy chunks (map/admin) me jate hain, first load par nahi.
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
