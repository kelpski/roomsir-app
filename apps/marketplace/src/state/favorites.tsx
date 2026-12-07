import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { track } from '@/lib/analytics';
import { useMe } from './auth';

/** Favorites live in localStorage for guests and on the server for members.
 * On sign-in the local list is merged into the account once. */
const KEY = 'rs.favorites';
const readLocal = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
};
const writeLocal = (ids: string[]) => localStorage.setItem(KEY, JSON.stringify(ids));

export function useFavoriteIds() {
  const { user } = useMe();
  return useQuery({
    queryKey: ['favorites', 'ids', user?.id ?? 'guest'],
    queryFn: async () => (user ? (await api<{ ids: string[] }>('/favorites/ids')).ids : readLocal()),
    staleTime: 30_000,
  });
}

export function useToggleFavorite() {
  const { user } = useMe();
  const qc = useQueryClient();
  const key = ['favorites', 'ids', user?.id ?? 'guest'];
  return useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      if (!user) {
        const ids = new Set(readLocal());
        on ? ids.add(id) : ids.delete(id);
        writeLocal([...ids]);
        return;
      }
      await api(`/favorites/${id}`, { method: on ? 'PUT' : 'DELETE' });
    },
    onMutate: async ({ id, on }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<string[]>(key) ?? [];
      qc.setQueryData<string[]>(key, on ? [...new Set([...prev, id])] : prev.filter((x) => x !== id));
      if (on) track('favorite_added', { productId: id });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      qc.setQueryData(key, ctx?.prev);
      toast.error('Could not update your favorites. Try again.');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['favorites'] }),
  });
}

export function useFavoriteMerge() {
  const { user } = useMe();
  const qc = useQueryClient();
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!user || done.current === user.id) return;
    done.current = user.id;
    const local = readLocal();
    if (!local.length) return;
    api('/favorites/merge', { body: { ids: local } })
      .then(() => {
        writeLocal([]);
        qc.invalidateQueries({ queryKey: ['favorites'] });
      })
      .catch(() => {});
  }, [user, qc]);
}
