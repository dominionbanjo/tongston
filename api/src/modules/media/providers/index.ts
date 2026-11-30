import { env, isProduction } from '../../../core/config';
import { logger } from '../../../core/logger';
import { CloudinaryStorageProvider } from './cloudinary';
import { MockStorageProvider } from './mock';
import { S3StorageProvider } from './s3';
import type { StorageProvider } from './types';

export type StorageMode = 'mock' | 'cloudinary' | 's3';

export type StorageStack = {
  shortTerm: StorageProvider;
  longTerm: StorageProvider;
  mock: boolean;
  /** Local or mock long-term copies can finish inline; real S3 returns 202. */
  syncPromotion: boolean;
};

let stack: StorageStack | null = null;

function hasCloudinary(): boolean {
  return Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
}

function hasS3(): boolean {
  return Boolean(env.AWS_S3_BUCKET);
}

/**
 * Picks the mode this process can actually run in, and says so in the log when
 * the requested mode cannot be honoured. A deployment that sets Cloudinary keys
 * but forgets STORAGE_DRIVER should upload to Cloudinary, not fail with a 500
 * because AWS_S3_BUCKET is empty.
 */
export function resolveStorageMode(): StorageMode {
  if (env.STORAGE_DRIVER === 'mock') return 'mock';

  if (env.STORAGE_DRIVER === 'cloudinary') {
    if (hasCloudinary()) return 'cloudinary';
    logger.warn(
      'STORAGE_DRIVER=cloudinary but the Cloudinary credentials are incomplete; media falls back to the disk mock driver',
    );
    return 'mock';
  }

  if (!hasS3()) {
    if (hasCloudinary()) {
      logger.warn(
        'STORAGE_DRIVER=s3 but AWS_S3_BUCKET is empty; using Cloudinary-only mode with a local long-term copy',
      );
      return 'cloudinary';
    }
    logger.warn(
      'STORAGE_DRIVER=s3 but neither AWS_S3_BUCKET nor the Cloudinary credentials are set; media falls back to the disk mock driver',
    );
    return 'mock';
  }

  return 's3';
}

/**
 * Resolves the two ends of the storage flow from one env key.
 *
 * s3 (default): real Cloudinary short term -> real S3 long term
 * cloudinary:   real Cloudinary short term -> local mock S3 long term
 *               (for a Cloudinary-only environment; promote still works)
 * mock:         disk backed simulation for the fully offline demo
 *
 * The default is real Cloudinary + S3. Set STORAGE_DRIVER=cloudinary when only
 * Cloudinary credentials are available, or mock for no cloud keys at all.
 */
export function getStorageStack(): StorageStack {
  if (stack) return stack;

  const mode = resolveStorageMode();

  if (mode === 'mock') {
    stack = {
      shortTerm: new MockStorageProvider('CLOUDINARY', 'mock-cloudinary'),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: true,
      syncPromotion: true,
    };
  } else if (mode === 'cloudinary') {
    stack = {
      shortTerm: new CloudinaryStorageProvider(),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: false,
      syncPromotion: true,
    };
  } else {
    stack = {
      shortTerm: new CloudinaryStorageProvider(),
      longTerm: new S3StorageProvider(),
      mock: false,
      syncPromotion: false,
    };
  }

  logger.info(
    {
      storageMode: mode,
      requestedMode: env.STORAGE_DRIVER,
      shortTerm: stack.shortTerm.name,
      longTerm: stack.longTerm.name,
    },
    'storage stack resolved',
  );

  // The mock long-term driver builds public URLs from PUBLIC_BASE_URL, and the
  // real S3 driver ignores it, so this only matters for the two local modes.
  if (mode !== 's3' && isProduction && /localhost|127\.0\.0\.1/.test(env.PUBLIC_BASE_URL)) {
    logger.warn(
      { publicBaseUrl: env.PUBLIC_BASE_URL },
      'PUBLIC_BASE_URL still points at localhost; promoted media links will be unreachable',
    );
  }

  return stack;
}

/** Test hook: drop the cached stack so a new env can be picked up. */
export function resetStorageStack(): void {
  stack = null;
}

export type { StorageProvider } from './types';
