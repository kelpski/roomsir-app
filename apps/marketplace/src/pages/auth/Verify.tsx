import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { buttonVariants } from '@/components/ui/button';
import { Notice, Spinner } from '@/components/ui/misc';
import { AuthShell } from './shared';

export default function Verify() {
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const [state, setState] = useState<'busy' | 'ok' | string>('busy');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    api('/auth/verify-email/confirm', { body: { token: sp.get('token') } })
      .then(() => {
        setState('ok');
        qc.invalidateQueries({ queryKey: ['me'] });
      })
      .catch((e) => setState(errorMessage(e)));
  }, [sp, qc]);
  return (
    <AuthShell title="Confirm your email">
      {state === 'busy' ? (
        <Spinner />
      ) : state === 'ok' ? (
        <div>
          <p className="flex items-center gap-2 font-semibold text-success"><CheckCircle2 className="size-5" /> Your email is confirmed.</p>
          <Link to="/" className={buttonVariants({ className: 'mt-6' })}>Continue to Roomsir</Link>
        </div>
      ) : (
        <Notice tone="danger">{state}</Notice>
      )}
    </AuthShell>
  );
}
