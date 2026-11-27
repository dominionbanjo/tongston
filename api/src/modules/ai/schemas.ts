import { z } from 'zod';

export const AI_TONES = ['neutral', 'formal', 'casual', 'persuasive'] as const;
export const AI_LENGTHS = ['short', 'medium', 'long'] as const;
export const AI_RUN_STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FALLBACK', 'TIMEOUT', 'FAILED'] as const;

export const summarizeSchema = z.object({
  tone: z.enum(AI_TONES).default('neutral'),
  length: z.enum(AI_LENGTHS).default('short'),
});

export const contentIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.'),
});

export const runIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.'),
});

export const listRunsQuerySchema = z.object({
  status: z.enum(AI_RUN_STATUSES).optional(),
  contentId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.')
    .optional(),
  userId: z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type SummarizeInput = z.infer<typeof summarizeSchema>;
export type ListRunsQuery = z.infer<typeof listRunsQuerySchema>;
