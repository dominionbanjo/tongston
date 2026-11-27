import { queryString, request, uploadFile } from '@/lib/api-client';
import type { Envelope, MediaAsset, Paged } from '@/types/api';

export type MediaListParams = {
  page?: number;
  limit?: number;
  contentId?: string;
  status?: string;
  ownerId?: string;
};

export const mediaApi = {
  list: (params: MediaListParams = {}) =>
    request<Paged<MediaAsset>>(`/media${queryString(params)}`).then((response) => ({
      items: response.data,
      meta: response.meta,
    })),

  get: (id: string) => request<Envelope<MediaAsset>>(`/media/${id}`).then((response) => response.data),

  upload: (file: File, contentId?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (contentId) form.append('contentId', contentId);
    return uploadFile<Envelope<MediaAsset>>('/media/upload', form).then((response) => response.data);
  },

  promote: (id: string) =>
    request<Envelope<MediaAsset>>(`/media/${id}/promote`, { method: 'POST' }).then((response) => response.data),
};
