/**
 * Storage mode resolution. The stack is chosen from one env key, but a deploy
 * often has only half the keys it asked for, so the resolver degrades to a mode
 * that still works instead of throwing a 500 on the first upload.
 */
type Providers = typeof import('../../src/modules/media/providers');

const CLOUDINARY = {
  CLOUDINARY_CLOUD_NAME: 'demo-cloud',
  CLOUDINARY_API_KEY: 'demo-key',
  CLOUDINARY_API_SECRET: 'demo-secret',
} as const;

const EMPTY_STORAGE = {
  CLOUDINARY_CLOUD_NAME: '',
  CLOUDINARY_API_KEY: '',
  CLOUDINARY_API_SECRET: '',
  AWS_S3_BUCKET: '',
} as const;

function resolveWith(overrides: Record<string, string>): string {
  const saved = { ...process.env };
  Object.assign(process.env, overrides);
  try {
    let mode = 'unset';
    jest.isolateModules(() => {
      const providers = require('../../src/modules/media/providers') as Providers;
      mode = providers.resolveStorageMode();
    });
    return mode;
  } finally {
    process.env = saved;
    jest.resetModules();
  }
}

describe('storage mode resolution', () => {
  it('keeps the explicit mock driver', () => {
    expect(resolveWith({ ...EMPTY_STORAGE, STORAGE_DRIVER: 'mock' })).toBe('mock');
  });

  it('uses Cloudinary-only mode when the driver asks for it and the keys exist', () => {
    expect(resolveWith({ ...EMPTY_STORAGE, ...CLOUDINARY, STORAGE_DRIVER: 'cloudinary' })).toBe('cloudinary');
  });

  it('uses full s3 mode when the bucket is set', () => {
    expect(resolveWith({ ...CLOUDINARY, STORAGE_DRIVER: 's3', AWS_S3_BUCKET: 'tworld-media' })).toBe('s3');
  });

  it('falls back to Cloudinary-only when s3 is requested without a bucket', () => {
    expect(resolveWith({ ...EMPTY_STORAGE, ...CLOUDINARY, STORAGE_DRIVER: 's3' })).toBe('cloudinary');
  });

  it('falls back to the disk mock when no cloud keys are set at all', () => {
    expect(resolveWith({ ...EMPTY_STORAGE, STORAGE_DRIVER: 's3' })).toBe('mock');
  });

  it('falls back to the disk mock when Cloudinary is requested unconfigured', () => {
    expect(resolveWith({ ...EMPTY_STORAGE, STORAGE_DRIVER: 'cloudinary' })).toBe('mock');
  });

  it('builds a stack that promotes inline for both local modes', () => {
    const saved = { ...process.env };
    Object.assign(process.env, EMPTY_STORAGE, CLOUDINARY, { STORAGE_DRIVER: 'cloudinary' });
    try {
      jest.isolateModules(() => {
        const providers = require('../../src/modules/media/providers') as Providers;
        const stack = providers.getStorageStack();
        expect(stack.syncPromotion).toBe(true);
        expect(stack.shortTerm.name).toBe('CLOUDINARY');
        expect(stack.longTerm.name).toBe('MOCK_S3');
      });
    } finally {
      process.env = saved;
      jest.resetModules();
    }
  });
});
