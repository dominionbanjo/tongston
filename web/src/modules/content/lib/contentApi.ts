import { queryString, request } from '@/lib/api-client';
import type { Content, Envelope, Paged } from '@/types/api';

export type ContentListParams = {
  page?: number;
  limit?: number;
  q?: string;
  tag?: string;
  sort?: string;
};

export const contentApi = {
  list: (params: ContentListParams = {}) =>
    request<Paged<Content>>(`/content${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  get: (id: string) => request<Envelope<Content>>(`/content/${id}`).then((response) => response.data),

  create: (body: { title: string; body: string; tags: string[] }) =>
    request<Envelope<Content>>('/content', { method: 'POST', body }).then((response) => response.data),

  update: (id: string, body: { title?: string; body?: string; tags?: string[] }) =>
    request<Envelope<Content>>(`/content/${id}`, { method: 'PATCH', body }).then((response) => response.data),

  remove: (id: string) => request<Envelope<{ id: string; deletedAt: string }>>(`/content/${id}`, { method: 'DELETE' }),
};
