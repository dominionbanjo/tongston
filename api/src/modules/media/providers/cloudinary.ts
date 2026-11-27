import crypto from 'node:crypto';
import { env } from '../../../core/config';
import type { StorageProvider, StorageProviderName, StoredObject, UploadInput } from './types';

function signature(params: Record<string, string>): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${toSign}${env.CLOUDINARY_API_SECRET}`).digest('hex');
}

function deliveryBase(): string {
  return `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}`;
}

/**
 * Cloudinary short term driver. Upload uses the unsigned-style REST endpoint
 * with a sha1 signature; read tries the image, video and raw delivery paths so
 * PDFs and plain text are readable without a provider type leaking upwards.
 */
export class CloudinaryStorageProvider implements StorageProvider {
  readonly name: StorageProviderName = 'CLOUDINARY';

  private assertConfigured(): void {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      throw new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.');
    }
  }

  private deliveryUrl(key: string, resourceType = 'image'): string {
    return `${deliveryBase()}/${resourceType}/upload/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  async upload(input: UploadInput): Promise<StoredObject> {
    this.assertConfigured();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const folder = 't-world/short-term';
    const publicId = input.key.replace(/^short-term\//, '');
    const params = { folder, public_id: publicId, timestamp };
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(input.buffer)], { type: input.mime }), input.filename);
    form.append('api_key', env.CLOUDINARY_API_KEY);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('public_id', publicId);
    form.append('signature', signature(params));

    const response = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/auto/upload`, {
      method: 'POST',
      body: form,
    });
    const payload = (await response.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      bytes?: number;
      error?: { message?: string };
    };
    if (!response.ok || !payload.secure_url || !payload.public_id) {
      throw new Error(payload.error?.message ?? `Cloudinary upload failed with ${response.status}.`);
    }

    return {
      provider: this.name,
      key: payload.public_id,
      url: payload.secure_url,
      bytes: payload.bytes ?? input.buffer.byteLength,
      checksumSha256: crypto.createHash('sha256').update(input.buffer).digest('hex'),
    };
  }

  async read(key: string): Promise<Buffer> {
    this.assertConfigured();
    for (const resourceType of ['image', 'raw', 'video']) {
      const response = await fetch(this.deliveryUrl(key, resourceType));
      if (response.ok) {
        return Buffer.from(await response.arrayBuffer());
      }
    }
    throw new Error(`Cloudinary object not found: ${key}`);
  }

  async remove(key: string): Promise<void> {
    this.assertConfigured();
    for (const resourceType of ['image', 'raw', 'video']) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const form = new FormData();
      form.append('public_ids[]', key);
      form.append('api_key', env.CLOUDINARY_API_KEY);
      form.append('timestamp', timestamp);
      form.append('signature', signature({ public_ids: key, timestamp }));
      await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/resources/${resourceType}/upload`, {
        method: 'DELETE',
        body: form,
      }).catch(() => undefined);
    }
  }

  async signedUrl(key: string, ttlSeconds: number): Promise<string> {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    return `${this.deliveryUrl(key)}?expires=${expires}`;
  }

  async exists(key: string): Promise<boolean> {
    this.assertConfigured();
    const response = await fetch(this.deliveryUrl(key), { method: 'HEAD' });
    return response.ok;
  }
}
