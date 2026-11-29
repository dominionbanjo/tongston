import { z } from 'zod';

export const ethereumAddressSchema = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/, 'Enter a 0x-prefixed 20 byte Ethereum address.');

export const verifySignatureSchema = z.object({
  address: ethereumAddressSchema,
  message: z.string().min(1, 'A signed message is required.').max(2000),
  signature: z.string().min(10, 'A signature is required.').max(500),
  nonce: z.string().trim().min(8, 'A nonce is required.').max(128),
});

export type VerifySignatureInput = z.infer<typeof verifySignatureSchema>;
