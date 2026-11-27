import { z } from 'zod';

export const MEDIA_STATUSES = ['SHORT_TERM', 'PROMOTING', 'LONG_TERM', 'FAILED'] as const;
export const MEDIA_PROVIDERS = ['CLOUDINARY', 'S3', 'MOCK_S3'] as const;

export const mediaIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.'),
});

export const listMediaQuerySchema = z.object({
  contentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.')
    .optional(),
  status: z.enum(MEDIA_STATUSES).optional(),
  provider: z.enum(MEDIA_PROVIDERS).optional(),
  ownerId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const uploadMetaSchema = z.object({
  contentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.')
    .optional(),
});

export type ListMediaQuery = z.infer<typeof listMediaQuerySchema>;
export type UploadMeta = z.infer<typeof uploadMetaSchema>;
