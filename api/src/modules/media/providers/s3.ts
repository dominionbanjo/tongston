import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl as presign } from '@aws-sdk/s3-request-presigner';
import crypto from 'node:crypto';
import { env } from '../../../core/config';
import type { StorageProvider, StorageProviderName, StoredObject, UploadInput } from './types';

/**
 * S3 long term driver. The SDK is only instantiated when this driver is chosen,
 * so the mock default needs no AWS package at runtime beyond the import.
 */
export class S3StorageProvider implements StorageProvider {
  readonly name: StorageProviderName = 'S3';
  private readonly client: S3Client;

  constructor() {
    if (!env.AWS_S3_BUCKET) {
      throw new Error('S3 is selected but AWS_S3_BUCKET is empty.');
    }
    this.client = new S3Client({
      region: env.AWS_REGION,
      ...(env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? {
            credentials: {
              accessKeyId: env.AWS_ACCESS_KEY_ID,
              secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
            },
          }
        : {}),
    });
  }

  private urlFor(key: string): string {
    const encoded = key.split('/').map(encodeURIComponent).join('/');
    if (env.S3_PUBLIC_BASE_URL) {
      return `${env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')}/${encoded}`;
    }
    return `https://${env.AWS_S3_BUCKET}.s3.${env.AWS_REGION}.amazonaws.com/${encoded}`;
  }

  async upload(input: UploadInput): Promise<StoredObject> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: input.key,
        Body: input.buffer,
        ContentType: input.mime,
      }),
    );
    return {
      provider: this.name,
      key: input.key,
      url: this.urlFor(input.key),
      bytes: input.buffer.byteLength,
      checksumSha256: crypto.createHash('sha256').update(input.buffer).digest('hex'),
    };
  }

  async read(key: string): Promise<Buffer> {
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }),
    );
    if (!response.Body) throw new Error(`S3 object has no body: ${key}`);
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }));
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    return presign(
      this.client,
      new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }),
      { expiresIn: ttlSeconds },
    );
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
}
