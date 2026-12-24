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

// Register PWA service worker with auto-update checks
try {
  const updateSW = registerSW({ // Update aaye to site EK bar khud refresh ho (naya version foran lage)
    immediate: true,
    // Naya deploy aate hi page khud fresh ho jaye — purana cached version
    // (purane checkout sections waghera) user ko na dikhe.
    onNeedRefresh() { if (/^\/(admin|restaurant|rider)(\/|$)/.test(window.location.pathname)) return; try { const last = Number(sessionStorage.getItem('dadu-sw-refresh') || 0); if (Date.now() - last < 60000) return; sessionStorage.setItem('dadu-sw-refresh', String(Date.now())); } catch {} void updateSW(true); // ek bar auto refresh, loop guard 60s
    }
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => { if (/^\/(admin|restaurant|rider)(\/|$)/.test(window.location.pathname)) return;
        registration.update().catch(() => {});
      };
      checkUpdate();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkUpdate();
      });
      window.setInterval(checkUpdate, 30 * 60 * 1000);
    },
  });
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
