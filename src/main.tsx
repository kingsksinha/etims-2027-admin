import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import {lazy,Suspense} from 'react';
const App = location.pathname.replace(/\/+$/, '')==='/demo' ? lazy(()=>import('./Presentation')) : lazy(()=>import('./App'));
import { ToastProvider } from './context/ToastContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}><ToastProvider>
      <App />
    </ToastProvider></Suspense>
  </StrictMode>
);
