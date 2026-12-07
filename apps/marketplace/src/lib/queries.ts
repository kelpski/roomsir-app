import { useQuery } from '@tanstack/react-query';
import { api, qs } from './api';
import type { Card, Category } from './types';

export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api<{ categories: Category[] }>('/categories').then((r) => r.categories), staleTime: 10 * 60_000 });

export type ProductQuery = Record<string, string | number | boolean | undefined>;
export const useProducts = (params: ProductQuery, enabled = true) =>
  useQuery({
    queryKey: ['products', params],
    queryFn: ({ signal }) => api<{ products: Card[]; total: number; page: number; pageSize: number; hasMore: boolean }>(`/products${qs(params)}`, { signal }),
    enabled,
    placeholderData: (prev) => prev,
  });
