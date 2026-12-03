import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyThemeToDocument, readStoredTheme } from './context/theme-context';
import './index.css';
import App from './App';

applyThemeToDocument(readStoredTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal: app operates normally without offline service worker caching
    });
  });
}
