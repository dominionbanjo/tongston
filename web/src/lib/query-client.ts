import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => {
        const status = (error as ApiError)?.status;
        if (status && status < 500) return false;
        return count < 1;
      },
    },
    mutations: { retry: false },
  },
});

/** Query keys in one place so a mutation invalidates exactly what it changed. */
export const queryKeys = {
  me: ['me'] as const,
  balance: ['balance'] as const,
  content: (params?: unknown) => ['content', params ?? {}] as const,
  contentDetail: (id: string) => ['content', id] as const,
  runs: (params?: unknown) => ['runs', params ?? {}] as const,
  run: (id: string) => ['runs', id] as const,
  ledger: (params?: unknown) => ['ledger', params ?? {}] as const,
  conversions: (params?: unknown) => ['conversions', params ?? {}] as const,
  media: (params?: unknown) => ['media', params ?? {}] as const,
  users: (params?: unknown) => ['users', params ?? {}] as const,
  adminLedger: (params?: unknown) => ['admin-ledger', params ?? {}] as const,
};
