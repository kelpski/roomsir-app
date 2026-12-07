import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Integrations, Me } from '@/lib/types';

export function useMe() {
  const q = useQuery({
    queryKey: ['me'],
    queryFn: () => api<{ user: Me | null; integrations: Integrations }>('/auth/me'),
    staleTime: 60_000,
  });
  return { user: q.data?.user ?? null, integrations: q.data?.integrations, loading: q.isLoading, refetch: q.refetch };
}

export function useAuthActions() {
  const qc = useQueryClient();
  const refresh = async () => {
    await qc.invalidateQueries();
  };
  const signOut = async () => {
    await api('/auth/sign-out', { method: 'POST' });
    qc.clear();
    await qc.invalidateQueries({ queryKey: ['me'] });
  };
  return { refresh, signOut };
}
