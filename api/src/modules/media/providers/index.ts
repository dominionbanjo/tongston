import { env } from '../../../core/config';
import { CloudinaryStorageProvider } from './cloudinary';
import { MockStorageProvider } from './mock';
import { S3StorageProvider } from './s3';
import type { StorageProvider } from './types';

export type StorageStack = {
  shortTerm: StorageProvider;
  longTerm: StorageProvider;
  mock: boolean;
  /** Local or mock long-term copies can finish inline; real S3 returns 202. */
  syncPromotion: boolean;
};

let stack: StorageStack | null = null;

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

  if (env.STORAGE_DRIVER === 'mock') {
    stack = {
      shortTerm: new MockStorageProvider('CLOUDINARY', 'mock-cloudinary'),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: true,
      syncPromotion: true,
    };
    return stack;
  }

  if (env.STORAGE_DRIVER === 'cloudinary') {
    stack = {
      shortTerm: new CloudinaryStorageProvider(),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: false,
      syncPromotion: true,
    };
    return stack;
  }

  stack = {
    shortTerm: new CloudinaryStorageProvider(),
    longTerm: new S3StorageProvider(),
    mock: false,
    syncPromotion: false,
  };
  return stack;
}

/** Test hook: drop the cached stack so a new env can be picked up. */
export function resetStorageStack(): void {
  stack = null;
}

export type { StorageProvider } from './types';
