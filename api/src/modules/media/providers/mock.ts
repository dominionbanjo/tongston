import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../../core/config';
import type { StorageProvider, StorageProviderName, StoredObject, UploadInput } from './types';

/** Both mock drivers share this root, and /mock-media serves it. */
export function mockMediaRoot(): string {
  return path.resolve(process.cwd(), '.data');
}

function bucketRoot(bucket: string): string {
  return path.join(mockMediaRoot(), bucket);
}

function safeRelativePath(key: string): string {
  const clean = key
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .join(path.sep);
  if (!clean) throw new Error('A storage key is required.');
  return clean;
}

function publicUrl(bucket: string, key: string): string {
  const encoded = key.split('/').map(encodeURIComponent).join('/');
  return `${env.PUBLIC_BASE_URL.replace(/\/$/, '')}/mock-media/${bucket}/${encoded}`;
}

/**
 * Disk backed mock driver. It writes and reads real bytes, computes a real
 * sha256 and exercises the same service path as the cloud adapters, so upload,
 * promote and checksum verification work with no cloud keys at all.
 */
export class MockStorageProvider implements StorageProvider {
  readonly name: StorageProviderName;

  constructor(
    name: StorageProviderName,
    private readonly bucket: string,
  ) {
    this.name = name;
  }

  private filePath(key: string): string {
    return path.join(bucketRoot(this.bucket), safeRelativePath(key));
  }

  async upload(input: UploadInput): Promise<StoredObject> {
    const target = this.filePath(input.key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, input.buffer);
    return {
      provider: this.name,
      key: input.key,
      url: publicUrl(this.bucket, input.key),
      bytes: input.buffer.byteLength,
      checksumSha256: crypto.createHash('sha256').update(input.buffer).digest('hex'),
    };
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(this.filePath(key));
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.filePath(key), { force: true });
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    const expires = Date.now() + ttlSeconds * 1000;
    return `${publicUrl(this.bucket, key)}?expires=${expires}`;
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.filePath(key));
      return true;
    } catch {
      return false;
    }
  }
}
