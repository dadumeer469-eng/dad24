import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import daduLogo from './assets/images/dadu_food_logo_new_1782333467889.jpg';

// Koi location gate nahi (user, 22 Dec 2026): site khulte hi seedha menu
// khulta hai, Facebook in-app browser ho ya Chrome. Location sirf order
// ke waqt optional pin ke liye li jati hai (src/utils/orderLocation.ts).
// App lazy hi rehti hai taake pehla paint halka rahe; Firebase load kam
// wala kaam (catalog/settings cache) waisa hi qaim hai.
const App = lazy(() => import('./App.tsx'));
import AppToastBridge, { installAlertToastBridge } from './components/AppToastBridge.tsx';
import './index.css';import { preloadVoices } from './utils/voiceGuide';

installAlertToastBridge(); preloadVoices(); if(window.location.pathname.startsWith('/admin')){ document.title='Dadu Food Admin'; const m=document.querySelector('link[rel="manifest"]') as HTMLLinkElement|null; if(m) m.href='/manifest-admin.webmanifest'; }

// Auto-update & cache refresh: existing users automatically receive new deploys
const isStaffRoute = () => /^\/(admin|restaurant|rider)(\/|$)/.test(window.location.pathname);

const triggerGuardedReload = async (clearNonAssetCaches = false) => {
  if (isStaffRoute()) return;
  try {
    const last = Number(sessionStorage.getItem('dadu-auto-refresh') || 0);
    if (Date.now() - last < 60_000) return;
    sessionStorage.setItem('dadu-auto-refresh', String(Date.now()));
  } catch {
    // ignore storage errors
  }

  if (clearNonAssetCaches && 'caches' in window) {
    try {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name !== 'dadu-images' && !name.includes('fonts'))
          .map((name) => caches.delete(name)),
      );
    } catch {
      // non-fatal
    }
  }

  window.location.reload();
};

const currentBuildId = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : '';
let buildCheckInFlight = false;
const checkBuildVersion = async (swReg?: ServiceWorkerRegistration) => {
  if (import.meta.env.DEV || !currentBuildId || buildCheckInFlight || isStaffRoute()) return;
  buildCheckInFlight = true;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { buildId?: string };
    if (data?.buildId && data.buildId !== currentBuildId) {
      if (swReg) {
        await swReg.update().catch(() => {});
      }
      await triggerGuardedReload(true);
    }
  } catch {
    // offline or transient failure — retry on next check
  } finally {
    buildCheckInFlight = false;
  }
};

// Register PWA service worker with immediate auto-update
try {
  let controllerChangedOnce = false;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (controllerChangedOnce || import.meta.env.DEV) return;
      controllerChangedOnce = true;
      void triggerGuardedReload(false);
    });
  }

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      if (isStaffRoute()) return;
      try {
        const last = Number(sessionStorage.getItem('dadu-sw-refresh') || 0);
        if (Date.now() - last < 60_000) return;
        sessionStorage.setItem('dadu-sw-refresh', String(Date.now()));
      } catch {}
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        if (isStaffRoute()) return;
        registration.update().catch(() => {});
        void checkBuildVersion(registration);
      };
      checkUpdate();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkUpdate();
      });
      window.addEventListener('focus', checkUpdate);
      window.addEventListener('online', checkUpdate);
      window.setInterval(checkUpdate, 5 * 60 * 1000);
    },
  });

  // Fallback check even if service worker registration is blocked (e.g., restricted WebView)
  if (import.meta.env.PROD) {
    window.setTimeout(() => void checkBuildVersion(), 4000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void checkBuildVersion();
    });
  }
} catch {
  // Non-fatal in restricted browser contexts
}

// Tier 1 Google Maps Platform Quota & Auth Failure Defense
(window as any).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense
        fallback={
          // Asal logo animation hi pehli screen hai (user 24 Dec):
          // "Dadu Food khul raha hai" wali text screen hata di, taake
          // App load hote hi OpeningSplash se bina jhatke mile.
          <div
            style={{
              minHeight: '100dvh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#E21B70',
              color: '#fff',
            }}
          >
            <style>{`@keyframes daduPop{from{opacity:0;transform:scale(.88)}to{opacity:1;transform:scale(1)}}`}</style>
            <div style={{ animation: 'daduPop .35s ease-out both', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 24px', textAlign: 'center' }}>
              <img src={daduLogo} alt="Dadu Food" style={{ width: 128, height: 128, borderRadius: '9999px', objectFit: 'cover', border: '4px solid #fff', boxShadow: '0 20px 25px rgba(0,0,0,.18)' }} />
              <div style={{ marginTop: 20, fontSize: 30, fontWeight: 900, letterSpacing: '0.18em', textTransform: 'uppercase' }}>Dadu Food</div>
              <div style={{ marginTop: 8, fontSize: 11, fontWeight: 700, letterSpacing: '0.26em', textTransform: 'uppercase', color: 'rgba(255,255,255,.9)' }}>Fresh Food · Dadu City</div>
            </div>
          </div>
        }
      >
        <App />
      </Suspense>
      <AppToastBridge />
    </ErrorBoundary>
  </StrictMode>,
);
