import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import type { ServiceWorkerRegistrationLike } from './lib/pwa/updateManager';
import { pwaUpdateManager } from './lib/pwa/updateManager';

const isNativeAndroidWebView =
  typeof window !== 'undefined' &&
  window.navigator.userAgent.includes('ThriftedAndroidWebView');

if (!isNativeAndroidWebView) {
  pwaUpdateManager.bindLifecycleListeners();
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pwaUpdateManager.handleNeedRefresh();
    },
    onNeedReload() {
      pwaUpdateManager.handleNeedReload();
    },
    onOfflineReady() {
      pwaUpdateManager.handleOfflineReady();
    },
    onRegisteredSW(_swUrl, registration) {
      pwaUpdateManager.handleRegistered(
        registration as unknown as ServiceWorkerRegistrationLike | undefined
      );
    },
    onRegisterError(error) {
      pwaUpdateManager.handleRegisterError(error);
    },
  });
  pwaUpdateManager.setUpdateTrigger(updateSW);
}

createRoot(document.getElementById('root')!).render(<App />);
