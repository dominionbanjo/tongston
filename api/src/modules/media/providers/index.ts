import { env } from '../../../core/config';
import { CloudinaryStorageProvider } from './cloudinary';
import { MockStorageProvider } from './mock';
import { S3StorageProvider } from './s3';
import type { StorageProvider } from './types';

export type StorageStack = {
  shortTerm: StorageProvider;
  longTerm: StorageProvider;
  mock: boolean;
};

let stack: StorageStack | null = null;

/**
 * Resolves the two ends of the storage flow from one env key.
 *
 * mock:       disk backed "Cloudinary" to disk backed "MOCK_S3", no keys needed
 * cloudinary: real Cloudinary to disk backed S3 simulation
 * s3:         real Cloudinary to real S3
 *
 * The provider values recorded on the asset are the honest simulation names, so
 * the UI can show CLOUDINARY -> MOCK_S3 with no cloud account.
 */
export function getStorageStack(): StorageStack {
  if (stack) return stack;

  if (env.STORAGE_DRIVER === 'mock') {
    stack = {
      shortTerm: new MockStorageProvider('CLOUDINARY', 'mock-cloudinary'),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: true,
    };
    return stack;
  }

  if (env.STORAGE_DRIVER === 'cloudinary') {
    stack = {
      shortTerm: new CloudinaryStorageProvider(),
      longTerm: new MockStorageProvider('MOCK_S3', 'mock-s3'),
      mock: false,
    };
    return stack;
  }

  stack = {
    shortTerm: new CloudinaryStorageProvider(),
    longTerm: new S3StorageProvider(),
    mock: false,
  };
  return stack;
}

/** Test hook: drop the cached stack so a new env can be picked up. */
export function resetStorageStack(): void {
  stack = null;
}

export type { StorageProvider } from './types';
