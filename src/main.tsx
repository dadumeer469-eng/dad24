import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import ErrorBoundary from './components/ErrorBoundary.tsx';

// Koi location gate nahi (user, 22 Dec 2026): site khulte hi seedha menu
// khulta hai, Facebook in-app browser ho ya Chrome. Location sirf order
// ke waqt optional pin ke liye li jati hai (src/utils/orderLocation.ts).
// App lazy hi rehti hai taake pehla paint halka rahe; Firebase load kam
// wala kaam (catalog/settings cache) waisa hi qaim hai.
const App = lazy(() => import('./App.tsx'));
import AppToastBridge, { installAlertToastBridge } from './components/AppToastBridge.tsx';
import './index.css';

installAlertToastBridge();

// Register PWA service worker with auto-update checks
try {
  const updateSW = registerSW({
    immediate: true,
    // Naya deploy aate hi page khud fresh ho jaye — purana cached version
    // (purane checkout sections waghera) user ko na dikhe.
    onNeedRefresh() {
      updateSW(true).catch(() => window.location.reload());
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        registration.update().catch(() => {});
      };
      checkUpdate();
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkUpdate();
      });
      window.setInterval(checkUpdate, 60 * 1000);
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
          <div
            style={{
              minHeight: '100dvh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#fff7fa',
              color: '#E21B70',
              fontWeight: 800,
              fontSize: 17,
            }}
          >
            Dadu Food khul raha hai…
          </div>
        }
      >
        <App />
      </Suspense>
      <AppToastBridge />
    </ErrorBoundary>
  </StrictMode>,
);
