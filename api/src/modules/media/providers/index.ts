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
 * s3 / cloudinary: real Cloudinary short term to real S3 long term
 * mock:            disk backed simulation, the offline demo switch
 *
 * The default is real storage. Set STORAGE_DRIVER=mock for the self-contained
 * demo with no cloud keys.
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
