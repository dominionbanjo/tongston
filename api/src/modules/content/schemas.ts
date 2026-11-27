import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.');

const tagSchema = z.string().trim().min(1, 'A tag cannot be empty.').max(32, 'A tag must be at most 32 characters.');

export const createContentSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters.')
    .max(160, 'Title must be at most 160 characters.'),
  body: z.string().min(1, 'Body is required.').max(50_000, 'Body must be at most 50000 characters.'),
  tags: z.array(tagSchema).max(12, 'At most 12 tags are allowed.').default([]),
});

export const updateContentSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters.')
      .max(160, 'Title must be at most 160 characters.')
      .optional(),
    body: z.string().min(1, 'Body is required.').max(50_000, 'Body must be at most 50000 characters.').optional(),
    tags: z.array(tagSchema).max(12, 'At most 12 tags are allowed.').optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one of title, body or tags.',
  });

export const contentIdParamSchema = z.object({ id: objectIdSchema });

export const SORT_OPTIONS = ['-createdAt', 'createdAt', '-updatedAt', 'updatedAt', 'title', '-title'] as const;

export const listContentQuerySchema = z.object({
  q: z.string().trim().max(200, 'Search text must be at most 200 characters.').optional(),
  tag: z.string().trim().max(32, 'Tag filter must be at most 32 characters.').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORT_OPTIONS).default('-createdAt'),
});

export type CreateContentInput = z.infer<typeof createContentSchema>;
export type UpdateContentInput = z.infer<typeof updateContentSchema>;
export type ListContentQuery = z.infer<typeof listContentQuerySchema>;
