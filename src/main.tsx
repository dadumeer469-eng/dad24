import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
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
      <App />
      <AppToastBridge />
    </ErrorBoundary>
  </StrictMode>,
);
