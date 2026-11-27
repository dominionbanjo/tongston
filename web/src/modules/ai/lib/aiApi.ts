import { queryString, request } from '@/lib/api-client';
import type { AiRun, Envelope, Paged, SummarizeResult } from '@/types/api';

export type RunListParams = {
  page?: number;
  limit?: number;
  status?: string;
  contentId?: string;
  userId?: string;
};

export const aiApi = {
  summarize: (contentId: string, body: { tone: string; length: string }, idempotencyKey?: string) =>
    request<Envelope<SummarizeResult>>(`/content/${contentId}/ai/summarize`, {
      method: 'POST',
      body,
      idempotencyKey,
    }).then((response) => response.data),

  runs: (params: RunListParams = {}) =>
    request<Paged<AiRun>>(`/ai/runs${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  run: (id: string) => request<Envelope<AiRun>>(`/ai/runs/${id}`).then((response) => response.data),
};
