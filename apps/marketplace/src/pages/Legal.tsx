import { Link, NavLink, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Markdown } from '@/components/Markdown';
import { Empty, Skeleton } from '@/components/ui/misc';

export default function Legal() {
  const { slug } = useParams();
  const list = useQuery({ queryKey: ['legal'], queryFn: () => api<{ documents: { slug: string; title: string }[] }>('/legal').then((r) => r.documents), staleTime: 3600_000 });
  const doc = useQuery({ queryKey: ['legal', slug], queryFn: () => api<{ document: { title: string; body: string; version: string; isReviewed: boolean; updatedAt: string } }>(`/legal/${slug}`).then((r) => r.document) });
  useDocumentTitle(doc.data?.title);
  return (
    <div className="container grid gap-10 pt-8 md:grid-cols-[220px_minmax(0,1fr)]">
      <nav aria-label="Legal documents" className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-col md:gap-0.5 md:px-0">
        {list.data?.map((d) => (
          <NavLink key={d.slug} to={`/legal/${d.slug}`} className={({ isActive }) => cn('shrink-0 rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')}>{d.title}</NavLink>
        ))}
      </nav>
      <article className="max-w-[68ch]">
        {doc.isLoading ? (
          <Skeleton className="h-96" />
        ) : doc.data ? (
          <>
            <h1 className="display text-3xl font-semibold md:text-4xl">{doc.data.title}</h1>
            <p className="mb-6 mt-2 text-sm text-muted-foreground">Version {doc.data.version} · updated {format(new Date(doc.data.updatedAt), 'd MMMM yyyy')}</p>
            <Markdown source={doc.data.body} />
          </>
        ) : (
          <Empty title="Document not found" action={<Link to="/legal/terms" className="font-semibold text-primary">Read the terms</Link>} />
        )}
      </article>
    </div>
  );
}
