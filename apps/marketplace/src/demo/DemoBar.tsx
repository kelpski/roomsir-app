import { useState } from 'react';
import { resetDemo } from './install';

/** Thin strip that makes clear this is the self-contained demo, with a reset. */
export function DemoBar() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="bg-primary px-4 py-1.5 text-center text-[12.5px] leading-snug text-primary-foreground">
      <span className="font-semibold">Demo.</span>{' '}
      <span className="hidden sm:inline">Everything runs in your browser and your changes stay on this device. Payments are simulated. Sign in as customer@roomsir.test or vendor@roomsir.test, password roomsir-demo-1.</span>
      <span className="sm:hidden">Data stays on this device. Sign in as customer@ or vendor@roomsir.test, password roomsir-demo-1.</span>{' '}
      <button
        className="font-semibold underline underline-offset-2 disabled:opacity-60"
        disabled={busy}
        onClick={() => {
          if (!confirm('Reset the demo? Your orders, favourites and changes on this device will be deleted.')) return;
          setBusy(true);
          void resetDemo();
        }}
      >
        {busy ? 'Resetting…' : 'Reset demo'}
      </button>
    </div>
  );
}
