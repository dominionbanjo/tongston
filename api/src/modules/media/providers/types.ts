export type StorageProviderName = 'CLOUDINARY' | 'S3' | 'MOCK_S3';

export type UploadInput = {
  key: string;
  buffer: Buffer;
  mime: string;
  filename: string;
};

export type StoredObject = {
  provider: StorageProviderName;
  key: string;
  url: string;
  bytes: number;
  checksumSha256: string;
};

/**
 * One interface for every storage backend. Cash-like or not, external systems
 * stay behind a seam: the media service never imports a Cloudinary or S3 type.
 */
export interface StorageProvider {
  readonly name: StorageProviderName;
  upload(input: UploadInput): Promise<StoredObject>;
  read(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
  exists(key: string): Promise<boolean>;
}
