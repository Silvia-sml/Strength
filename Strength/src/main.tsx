import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => {
    const worker = new URL('./sw.js', document.baseURI);
    navigator.serviceWorker.register(worker).catch(error => console.warn('Offline setup failed:', error));
  });
}
