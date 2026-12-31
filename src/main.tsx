import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import App from '@/App';
import '@/index.css';

// Best-effort status bar styling when running inside Capacitor Android
if (Capacitor.isNativePlatform()) {
  void StatusBar.setStyle({ style: Style.Light }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: '#115e59' }).catch(() => {});
} else if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Register lightweight app-shell service worker for web PWA ("Add to Home Screen")
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
