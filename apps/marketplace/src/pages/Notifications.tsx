import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '@/lib/api';
import { useMe } from '@/state/auth';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Empty, PageTitle, Skeleton } from '@/components/ui/misc';
import { SignInPrompt } from './auth/SignIn';

export type Notif = { id: string; kind: string; title: string; body: string | null; link: string | null; readAt: string | null; createdAt: string };

export function NotificationList({ audience }: { audience: 'customer' | 'vendor' }) {
  const qc = useQueryClient();
  const n = useQuery({ queryKey: ['notifications', audience], queryFn: () => api<{ notifications: Notif[] }>(`/account/notifications?audience=${audience}`).then((r) => r.notifications) });
  useEffect(() => {
    if (n.data?.some((x) => !x.readAt)) {
      const t = setTimeout(() => api('/account/notifications/read', { body: { audience } }).then(() => qc.invalidateQueries({ queryKey: ['notifications', 'unread'] })), 1200);
      return () => clearTimeout(t);
    }
  }, [n.data, audience, qc]);
  if (n.isLoading) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>;
  if (!n.data?.length) return <Empty icon={Bell} title="No notifications yet">Booking updates, delivery reminders and messages show up here.</Empty>;
  return (
    <ul className="divide-y rounded-2xl border bg-surface">
      {n.data.map((x) => {
        const inner = (
          <div className="flex gap-3 px-4 py-3.5">
            <span className={cn('mt-2 size-2 shrink-0 rounded-full', x.readAt ? 'bg-transparent' : 'bg-primary')} aria-label={x.readAt ? undefined : 'Unread'} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{x.title}</p>
              {x.body && <p className="text-sm text-muted-foreground">{x.body}</p>}
              <p className="mt-1 text-[12px] text-muted-foreground">{formatDistanceToNow(new Date(x.createdAt), { addSuffix: true })}</p>
            </div>
          </div>
        );
        return <li key={x.id}>{x.link ? <Link to={x.link} className="block hover:bg-surface-2">{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}

export default function Notifications() {
  useDocumentTitle('Notifications');
  const { user, loading } = useMe();
  if (loading) return null;
  if (!user) return <SignInPrompt title="Notifications" next="/notifications">Sign in to see updates about your rentals.</SignInPrompt>;
  return (
    <div className="container max-w-3xl pt-8">
      <PageTitle title="Notifications" />
      <NotificationList audience="customer" />
    </div>
  );
}
