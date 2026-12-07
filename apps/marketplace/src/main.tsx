import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ApiError } from './lib/api';
import { TripProvider } from './state/trip';
import { App } from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e) => !(e instanceof ApiError && e.status >= 400 && e.status < 500) && n < 2,
      refetchOnWindowFocus: false,
    },
  },
});

async function start() {
  let Bar: (() => JSX.Element) | null = null;
  if (import.meta.env.VITE_DEMO) {
    try {
      const [{ installDemo }, { DemoBar }] = await Promise.all([import('./demo/install'), import('./demo/DemoBar')]);
      await installDemo();
      Bar = DemoBar;
    } catch (e) {
      console.error(e);
      document.getElementById('root')!.innerHTML =
        '<p style="font:15px system-ui;max-width:32rem;margin:20vh auto;padding:0 1rem">The demo couldn’t start in this browser. It needs a recent Chrome, Edge, Firefox or Safari with storage enabled (private windows may block it).</p>';
      return;
    }
  }
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        {Bar && <Bar />}
        <TripProvider>
          <App />
          <Toaster position="top-center" richColors closeButton toastOptions={{ className: 'font-sans' }} />
        </TripProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
  );
}
void start();
