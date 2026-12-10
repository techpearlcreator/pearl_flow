import { createRoot } from 'react-dom/client';
import { ShowcaseApp } from './ShowcaseApp';
import '../index.css';

// Force stale PWA Service Worker caches from earlier releases to refresh immediately
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  let refreshed = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshed) {
      refreshed = true;
      window.location.reload();
    }
  });
  navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) {
      reg.update().catch(() => undefined);
    }
  });
}

createRoot(document.getElementById('root')!).render(<ShowcaseApp />);
