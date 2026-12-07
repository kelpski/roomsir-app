import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Cart } from '@/lib/types';

export const useCart = () => useQuery({ queryKey: ['cart'], queryFn: () => api<Cart>('/cart'), staleTime: 15_000 });

export function useCartMutation<V>(fn: (v: V) => Promise<any>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      if (data && Array.isArray(data.items)) qc.setQueryData(['cart'], data);
      else qc.invalidateQueries({ queryKey: ['cart'] });
    },
  });
}
