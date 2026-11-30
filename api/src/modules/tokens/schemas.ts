import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Must be a 24 character hex id.');

export const MOCK_ASSETS = ['MOCK_USDT', 'MOCK_ETH'] as const;
export const LEDGER_TYPES = ['EARN', 'CONVERT', 'WITHDRAW'] as const;
export const CONVERSION_STATUSES = ['PENDING', 'CONFIRMED', 'WITHDRAW_PENDING', 'WITHDRAWN', 'FAILED'] as const;
export const WITHDRAW_NETWORKS = ['ethereum', 'polygon', 'tron'] as const;

export const convertSchema = z.object({
  toAsset: z.enum(MOCK_ASSETS),
  amount: z.coerce
    .number()
    .int('Amount must be a whole number of tokens.')
    .positive('Amount must be greater than zero.'),
});

export const withdrawSchema = z.object({
  conversionId: objectIdSchema,
  network: z.enum(WITHDRAW_NETWORKS).default('ethereum'),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d+)?$/, 'Enter a positive amount, for example 1.00.')
    .max(40, 'Amount is too long.')
    .optional(),
});

export const historyQuerySchema = z.object({
  type: z.enum(LEDGER_TYPES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const conversionsQuerySchema = z.object({
  status: z.enum(CONVERSION_STATUSES).optional(),
  toAsset: z.enum(MOCK_ASSETS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminLedgerQuerySchema = z.object({
  userId: objectIdSchema.optional(),
  type: z.enum(LEDGER_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const conversionIdParamSchema = z.object({ id: objectIdSchema });

export type ConvertInput = z.infer<typeof convertSchema>;
export type WithdrawInput = z.infer<typeof withdrawSchema>;
export type HistoryQuery = z.infer<typeof historyQuerySchema>;
export type ConversionsQuery = z.infer<typeof conversionsQuerySchema>;
export type AdminLedgerQuery = z.infer<typeof adminLedgerQuerySchema>;
