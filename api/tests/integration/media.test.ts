import request from 'supertest';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { ContentModel } from '../../src/modules/content/model';
import { UserModel } from '../../src/modules/users/model';
import { MediaAssetModel } from '../../src/modules/media/model';
import { getStorageStack } from '../../src/modules/media/providers';
import { purgeExpiredMedia } from '../../src/modules/media/service';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

async function reset(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    ContentModel.deleteMany({}),
    MediaAssetModel.deleteMany({}),
  ]);
}

function upload(
  token: string,
  buffer: Buffer,
  filename: string,
  contentType: string,
  fields: Record<string, string> = {},
) {
  let pending = request(app).post('/api/v1/media/upload').set('Authorization', bearer(token));
  for (const [key, value] of Object.entries(fields)) {
    pending = pending.field(key, value);
  }
  return pending.attach('file', buffer, { filename, contentType });
}

describe('media storage flow and promote', () => {
  beforeEach(reset);

  it('uploads a PNG through the short term driver and records a real checksum', async () => {
    const user = await createTestUser({ email: 'media@example.test' });
    const token = await login('media@example.test');
    const stack = getStorageStack();

    const response = await upload(token, PNG, 'pixel.png', 'image/png');

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      provider: 'CLOUDINARY',
      status: 'SHORT_TERM',
      mime: 'image/png',
      bytes: PNG.byteLength,
    });
    expect(response.body.data.url).toContain('/mock-media/mock-cloudinary/');
    expect(response.body.data.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(await stack.shortTerm.exists(response.body.data.publicId)).toBe(true);
    expect((await MediaAssetModel.findById(response.body.data.id).lean())?.ownerId.toString()).toBe(user.id);
  });

  it('accepts PDF and plain text, and rejects a MIME type outside the allowlist', async () => {
    await createTestUser({ email: 'types@example.test' });
    const token = await login('types@example.test');

    const pdf = await upload(token, PDF, 'notes.pdf', 'application/pdf');
    expect(pdf.status).toBe(201);

    const text = await upload(token, Buffer.from('hello world'), 'notes.txt', 'text/plain');
    expect(text.status).toBe(201);

    const zip = await upload(token, Buffer.from('PK\u0003\u0004'), 'archive.zip', 'application/zip');
    expect(zip.status).toBe(415);
    expect(zip.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('rejects a file over the 10 MB limit with 413 MEDIA_TOO_LARGE', async () => {
    await createTestUser({ email: 'big@example.test' });
    const token = await login('big@example.test');

    const response = await upload(token, Buffer.alloc(10 * 1024 * 1024 + 1, 1), 'big.png', 'image/png');

    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('MEDIA_TOO_LARGE');
  });

  it('promotes short term to long term, verifies the checksum and is safe to repeat', async () => {
    await createTestUser({ email: 'promoter@example.test', role: 'admin' });
    await createTestUser({ email: 'uploader@example.test' });
    const adminToken = await login('promoter@example.test');
    const uploaderToken = await login('uploader@example.test');
    const stack = getStorageStack();

    const uploaded = await upload(uploaderToken, PNG, 'pixel.png', 'image/png');
    const originalUrl = uploaded.body.data.url;
    const originalKey = uploaded.body.data.publicId;
    const assetId = uploaded.body.data.id;

    const promoted = await request(app)
      .post(`/api/v1/media/${assetId}/promote`)
      .set('Authorization', bearer(adminToken));

    expect(promoted.status).toBe(200);
    expect(promoted.body.data).toMatchObject({
      status: 'LONG_TERM',
      provider: 'MOCK_S3',
      promotionCompleted: true,
      checksumSha256: uploaded.body.data.checksumSha256,
    });
    expect(promoted.body.data.url).toContain('/mock-media/mock-s3/');
    expect(promoted.body.data.url).not.toBe(originalUrl);
    expect(promoted.body.data.promotedAt).toBeTruthy();
    expect(promoted.body.data.purgeAfter).toBeTruthy();
    expect(await stack.longTerm.exists(promoted.body.data.publicId)).toBe(true);
    expect(await stack.shortTerm.exists(originalKey)).toBe(true);

    const again = await request(app)
      .post(`/api/v1/media/${assetId}/promote`)
      .set('Authorization', bearer(adminToken));
    expect(again.status).toBe(200);
    expect(again.body.data.status).toBe('LONG_TERM');
    expect(again.body.data.publicId).toBe(promoted.body.data.publicId);
  });

  it('blocks a normal user from promoting', async () => {
    await createTestUser({ email: 'nopromote@example.test' });
    const token = await login('nopromote@example.test');
    const uploaded = await upload(token, PNG, 'pixel.png', 'image/png');

    const response = await request(app)
      .post(`/api/v1/media/${uploaded.body.data.id}/promote`)
      .set('Authorization', bearer(token));

    expect(response.status).toBe(403);
  });

  it('fails the asset with CHECKSUM_MISMATCH when the copied bytes do not match', async () => {
    await createTestUser({ email: 'checksumadmin@example.test', role: 'admin' });
    await createTestUser({ email: 'checksumuser@example.test' });
    const adminToken = await login('checksumadmin@example.test');
    const userToken = await login('checksumuser@example.test');

    const uploaded = await upload(userToken, PNG, 'pixel.png', 'image/png');
    await MediaAssetModel.updateOne(
      { _id: uploaded.body.data.id },
      { $set: { checksumSha256: 'a'.repeat(64) } },
    );

    const response = await request(app)
      .post(`/api/v1/media/${uploaded.body.data.id}/promote`)
      .set('Authorization', bearer(adminToken));

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('CHECKSUM_MISMATCH');

    const stored = await MediaAssetModel.findById(uploaded.body.data.id).lean();
    expect(stored?.status).toBe('FAILED');
    expect(stored?.errorCode).toBe('CHECKSUM_MISMATCH');
  });

  it('scopes reads to the owner and lets an admin read any asset', async () => {
    await createTestUser({ email: 'mediaadmin@example.test', role: 'admin' });
    const owner = await createTestUser({ email: 'mediaowner@example.test' });
    await createTestUser({ email: 'mediathief@example.test' });
    const ownerToken = await login('mediaowner@example.test');
    const thiefToken = await login('mediathief@example.test');
    const adminToken = await login('mediaadmin@example.test');

    const content = await ContentModel.create({
      title: 'Media target',
      body: 'Body for a media link that is long enough to be plausible.',
      tags: ['modules'],
      createdBy: owner.id,
    });

    const uploaded = await upload(ownerToken, PDF, 'notes.pdf', 'application/pdf', {
      contentId: String(content._id),
    });
    expect(uploaded.status).toBe(201);

    const forbidden = await request(app)
      .get(`/api/v1/media/${uploaded.body.data.id}`)
      .set('Authorization', bearer(thiefToken));
    expect(forbidden.status).toBe(403);

    const adminRead = await request(app)
      .get(`/api/v1/media/${uploaded.body.data.id}`)
      .set('Authorization', bearer(adminToken));
    expect(adminRead.status).toBe(200);

    const list = await request(app)
      .get(`/api/v1/media?contentId=${String(content._id)}`)
      .set('Authorization', bearer(ownerToken));
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
  });

  it('purges the short term copy when the retention date passes', async () => {
    await createTestUser({ email: 'retentionadmin@example.test', role: 'admin' });
    const adminToken = await login('retentionadmin@example.test');
    const stack = getStorageStack();

    const uploaded = await upload(adminToken, PNG, 'pixel.png', 'image/png');
    const sourceKey = uploaded.body.data.publicId;
    const promoted = await request(app)
      .post(`/api/v1/media/${uploaded.body.data.id}/promote`)
      .set('Authorization', bearer(adminToken));
    expect(promoted.body.data.status).toBe('LONG_TERM');

    await MediaAssetModel.updateOne(
      { _id: uploaded.body.data.id },
      { $set: { purgeAfter: new Date(Date.now() - 1000) } },
    );

    const purged = await purgeExpiredMedia();
    expect(purged).toBe(1);
    expect(await stack.shortTerm.exists(sourceKey)).toBe(false);

    const stored = await MediaAssetModel.findById(uploaded.body.data.id).lean();
    expect(stored?.sourcePublicId).toBeNull();
    expect(stored?.purgeAfter).toBeNull();
  });
});
