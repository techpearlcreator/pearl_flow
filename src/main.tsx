import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DesktopOverlay } from './components/DesktopOverlay.tsx';
import './index.css';

const params = new URLSearchParams(window.location.search);
const isOverlayWindow = params.get('window') === 'overlay';

if (isOverlayWindow) {
  document.documentElement.style.background = 'transparent';
  document.body.className = 'bg-transparent overflow-hidden select-none antialiased';
}

createRoot(document.getElementById('root')!).render(
  isOverlayWindow ? <DesktopOverlay /> : <App />
);
