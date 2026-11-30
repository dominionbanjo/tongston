import { queryString, request } from '@/lib/api-client';
import type { Balance, Conversion, ConversionResult, Envelope, LedgerRow, Paged, WithdrawResult } from '@/types/api';

export type LedgerParams = { page?: number; limit?: number; type?: string; from?: string; to?: string };
export type ConversionParams = { page?: number; limit?: number; status?: string; toAsset?: string };

export const tokensApi = {
  balance: () => request<Envelope<Balance>>('/tokens/balance').then((response) => response.data),

  history: (params: LedgerParams = {}) =>
    request<Paged<LedgerRow>>(`/tokens/history${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  conversions: (params: ConversionParams = {}) =>
    request<Paged<Conversion>>(`/tokens/conversions${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  convert: (body: { toAsset: string; amount: number }, idempotencyKey?: string) =>
    request<Envelope<ConversionResult>>('/tokens/convert', { method: 'POST', body, idempotencyKey }).then(
      (response) => response.data,
    ),

  withdraw: (body: { conversionId: string; network: string; amount?: string }) =>
    request<Envelope<WithdrawResult>>('/tokens/withdraw', { method: 'POST', body }).then(
      (response) => response.data,
    ),
};
