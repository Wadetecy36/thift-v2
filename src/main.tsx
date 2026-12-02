import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const isNativeAndroidWebView =
  typeof window !== 'undefined' &&
  window.navigator.userAgent.includes('ThriftedAndroidWebView');

if (!isNativeAndroidWebView) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(<App />);
