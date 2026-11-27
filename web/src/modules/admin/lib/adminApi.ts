import { queryString, request } from '@/lib/api-client';
import type { Envelope, LedgerRow, Paged, ReconcileReport, UserRow } from '@/types/api';

export type UsersParams = { page?: number; limit?: number; q?: string; role?: string };

export const adminApi = {
  users: (params: UsersParams = {}) =>
    request<Paged<UserRow>>(`/admin/users${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  grant: (userId: string, amount: number, note: string | undefined, idempotencyKey: string) =>
    request<Envelope<{ user: UserRow; balance: number; replayed: boolean }>>(
      `/admin/users/${userId}/tokens`,
      { method: 'POST', body: { amount, note }, idempotencyKey },
    ).then((response) => response.data),

  ledger: (params: { page?: number; limit?: number; userId?: string; type?: string } = {}) =>
    request<Paged<LedgerRow>>(`/admin/tokens/ledger${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  reconcile: () =>
    request<Envelope<ReconcileReport>>('/admin/tokens/reconcile', { method: 'POST' }).then(
      (response) => response.data,
    ),
};
