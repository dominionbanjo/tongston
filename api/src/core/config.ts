import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env from the repo root (or the api folder when the app is started there).
// Values already present in the environment always win, which is what Docker and CI need.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  MONGODB_URI: z
    .string()
    .min(1)
    .refine((uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'), {
      message: 'MONGODB_URI must be a mongodb:// or mongodb+srv:// connection string',
    }),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('30m'),
  REFRESH_TOKEN_TTL: z.string().default('7d'),

  FIREBASE_PROJECT_ID: z.string().optional().default(''),
  FIREBASE_CLIENT_EMAIL: z.string().optional().default(''),
  FIREBASE_PRIVATE_KEY: z.string().optional().default(''),

  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  BODY_LIMIT: z.string().default('1mb'),
  RATE_LIMIT_ENABLED: booleanString.default('true'),
  TRUST_PROXY: booleanString.default('false'),

  AI_PROVIDER: z.enum(['mock', 'openai']).default('mock'),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  AI_TOKENS_PER_RUN: z.coerce.number().int().nonnegative().default(5),
  AI_HOURLY_QUOTA: z.coerce.number().int().positive().default(20),
  AI_MOCK_LATENCY_MS: z.coerce.number().int().nonnegative().default(300),
  AI_AWARD_SWEEP_MS: z.coerce.number().int().nonnegative().default(60_000),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),

  STORAGE_DRIVER: z.enum(['mock', 'cloudinary', 's3']).default('s3'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  AWS_REGION: z.string().default('eu-west-1'),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  S3_PUBLIC_BASE_URL: z.string().optional().default(''),
  MEDIA_PURGE_SOURCE: booleanString.default('false'),
  MEDIA_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MEDIA_PURGE_AFTER_DAYS: z.coerce.number().int().positive().default(7),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:4000'),

  TOKENS_PER_USDT: z.coerce.number().int().positive().default(100),
  TOKENS_PER_ETH: z.coerce.number().int().positive().default(20000),
  MIN_CONVERSION_TOKENS: z.coerce.number().int().positive().default(100),
  CONVERSION_SETTLE_MS: z.coerce.number().int().nonnegative().default(1000),
  WEB3_NONCE_TTL_MS: z.coerce.number().int().positive().default(5 * 60 * 1000),

  DEMO_ADMIN_EMAIL: z.string().email().default('admin@tworld.test'),
  DEMO_ADMIN_PASSWORD: z.string().min(8).default('change-me'),
  DEMO_ADMIN_NAME: z.string().default('Ada'),
  DEMO_USER_EMAIL: z.string().email().default('tunde@tworld.test'),
  DEMO_USER_PASSWORD: z.string().min(8).default('change-me'),
  DEMO_USER_NAME: z.string().default('Tunde'),
});

export type Env = z.infer<typeof envSchema>;

function parseEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    // Fail fast and loudly: a boot with half a config is worse than no boot.
    throw new Error(`Invalid environment configuration: ${problems}`);
  }
  return parsed.data;
}

export const env: Env = parseEnv();

export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

export const corsOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const exchangeRates: Record<'MOCK_USDT' | 'MOCK_ETH', number> = {
  MOCK_USDT: env.TOKENS_PER_USDT,
  MOCK_ETH: env.TOKENS_PER_ETH,
};
