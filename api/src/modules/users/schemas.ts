import { z } from 'zod';

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  role: z.enum(['admin', 'user']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const userIdParamSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.'),
});

export const grantTokensSchema = z.object({
  amount: z.coerce
    .number()
    .int('Amount must be a whole number of tokens.')
    .min(1, 'Grant at least 1 token.')
    .max(1_000_000, 'Grant at most 1000000 tokens at once.'),
  note: z.string().trim().max(200).optional(),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type GrantTokensInput = z.infer<typeof grantTokensSchema>;
