import request from 'supertest';
import { Types } from 'mongoose';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { ContentModel } from '../../src/modules/content/model';
import { AiRunModel } from '../../src/modules/ai/model';
import { UserModel } from '../../src/modules/users/model';

type Fixture = {
  adminId: string;
  userId: string;
  adminToken: string;
  userToken: string;
};

async function fixture(): Promise<Fixture> {
  const admin = await createTestUser({ email: 'ada@example.test', role: 'admin', tokenBalance: 100, name: 'Ada' });
  const user = await createTestUser({ email: 'tunde@example.test', role: 'user', tokenBalance: 25, name: 'Tunde' });
  return {
    adminId: admin.id,
    userId: user.id,
    adminToken: await login('ada@example.test'),
    userToken: await login('tunde@example.test'),
  };
}

async function insertContent(
  createdBy: string,
  items: Array<{ title: string; body: string; tags?: string[]; createdAt?: Date }>,
): Promise<Array<{ id: string; title: string }>> {
  const docs = await ContentModel.insertMany(
    items.map((item) => ({
      title: item.title,
      body: item.body,
      tags: item.tags ?? [],
      createdBy,
      ...(item.createdAt ? { createdAt: item.createdAt } : {}),
    })),
  );
  return docs.map((doc) => ({ id: String(doc._id), title: doc.title }));
}

describe('content CRUD', () => {
  let f: Fixture;

  beforeEach(async () => {
    await Promise.all([UserModel.deleteMany({}), ContentModel.deleteMany({}), AiRunModel.deleteMany({})]);
    f = await fixture();
  });

  it('creates content as an admin and normalises the tags', async () => {
    const response = await request(app)
      .post('/api/v1/content')
      .set('Authorization', bearer(f.adminToken))
      .send({
        title: '  Ledger Design  ',
        body: 'The ledger is append only and every movement writes a row.',
        tags: ['Engineering', ' engineering ', 'Product'],
      });

    expect(response.status).toBe(201);
    expect(response.body.data.title).toBe('Ledger Design');
    expect(response.body.data.tags).toEqual(['engineering', 'product']);
    expect(response.body.data.createdBy).toMatchObject({ id: f.adminId, email: 'ada@example.test' });
    expect(response.body.data.deletedAt).toBeNull();
    expect(response.body.meta.requestId).toBeDefined();
  });

  it('refuses content creation by a normal user', async () => {
    const response = await request(app)
      .post('/api/v1/content')
      .set('Authorization', bearer(f.userToken))
      .send({ title: 'Should fail', body: 'A normal user may not create content.' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('returns field level details for invalid content', async () => {
    const response = await request(app)
      .post('/api/v1/content')
      .set('Authorization', bearer(f.adminToken))
      .send({ title: 'ab', body: '', tags: Array.from({ length: 13 }, (_, i) => `tag-${i}`) });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const paths = response.body.error.details.map((detail: { path: string }) => detail.path);
    expect(paths).toEqual(expect.arrayContaining(['title', 'body', 'tags']));
  });

  it('paginates with meta totals', async () => {
    await insertContent(
      f.adminId,
      Array.from({ length: 5 }, (_, index) => ({
        title: `Content item ${index + 1}`,
        body: `Body number ${index + 1} about modules and tokens.`,
        tags: ['modules'],
        createdAt: new Date(Date.UTC(2026, 0, index + 1)),
      })),
    );

    const first = await request(app)
      .get('/api/v1/content?page=1&limit=2')
      .set('Authorization', bearer(f.userToken));

    expect(first.status).toBe(200);
    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta).toMatchObject({ page: 1, limit: 2, total: 5, totalPages: 3 });

    const last = await request(app)
      .get('/api/v1/content?page=3&limit=2')
      .set('Authorization', bearer(f.userToken));

    expect(last.body.data).toHaveLength(1);
    expect(last.body.meta.page).toBe(3);
    expect(last.body.meta.total).toBe(5);

    const beyond = await request(app)
      .get('/api/v1/content?page=4&limit=2')
      .set('Authorization', bearer(f.userToken));
    expect(beyond.body.data).toHaveLength(0);
    expect(beyond.body.meta.total).toBe(5);
  });

  it('orders newest first with the id as a deterministic tiebreaker', async () => {
    const sameDate = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    const inserted = await insertContent(f.adminId, [
      { title: 'Tiebreak alpha', body: 'Same timestamp.', createdAt: sameDate },
      { title: 'Tiebreak beta', body: 'Same timestamp.', createdAt: sameDate },
      { title: 'Tiebreak gamma', body: 'Same timestamp.', createdAt: sameDate },
    ]);

    const response = await request(app)
      .get('/api/v1/content?sort=-createdAt')
      .set('Authorization', bearer(f.userToken));

    const returned = response.body.data.map((row: { id: string }) => row.id);
    const expected = [...inserted]
      .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
      .map((row) => row.id);
    expect(returned).toEqual(expected);
  });

  it('searches title and body through the text index', async () => {
    await insertContent(f.adminId, [
      { title: 'Ledger rules', body: 'Append only token movements.', tags: ['engineering'] },
      { title: 'Storage flow', body: 'Cloudinary then S3 with a checksum.', tags: ['engineering'] },
      { title: 'Product notes', body: 'The reviewer demo follows a ledger example.', tags: ['product'] },
    ]);

    const byBody = await request(app)
      .get('/api/v1/content?q=checksum')
      .set('Authorization', bearer(f.userToken));
    expect(byBody.status).toBe(200);
    expect(byBody.body.meta.total).toBe(1);
    expect(byBody.body.data[0].title).toBe('Storage flow');

    const byTitleAndBody = await request(app)
      .get('/api/v1/content?q=ledger')
      .set('Authorization', bearer(f.userToken));
    expect(byTitleAndBody.body.meta.total).toBe(2);
  });

  it('filters by tag, case insensitively, and combines it with search', async () => {
    await insertContent(f.adminId, [
      { title: 'Ledger rules', body: 'Append only token movements.', tags: ['engineering'] },
      { title: 'Storage flow', body: 'Cloudinary then S3 with a checksum.', tags: ['engineering'] },
      { title: 'Product notes', body: 'The reviewer demo follows a ledger example.', tags: ['product'] },
    ]);

    const tagged = await request(app)
      .get('/api/v1/content?tag=ENGINEERING')
      .set('Authorization', bearer(f.userToken));
    expect(tagged.status).toBe(200);
    expect(tagged.body.meta.total).toBe(2);

    const combined = await request(app)
      .get('/api/v1/content?tag=product&q=reviewer')
      .set('Authorization', bearer(f.userToken));
    expect(combined.body.meta.total).toBe(1);
    expect(combined.body.data[0].title).toBe('Product notes');
  });

  it('supports an explicit title sort', async () => {
    await insertContent(f.adminId, [
      { title: 'Zebra notes', body: 'Last alphabetically.' },
      { title: 'Alpha notes', body: 'First alphabetically.' },
      { title: 'Middle notes', body: 'In between.' },
    ]);

    const response = await request(app)
      .get('/api/v1/content?sort=title')
      .set('Authorization', bearer(f.userToken));

    expect(response.body.data.map((row: { title: string }) => row.title)).toEqual([
      'Alpha notes',
      'Middle notes',
      'Zebra notes',
    ]);
  });

  it('rejects an out of range page or limit', async () => {
    const badLimit = await request(app)
      .get('/api/v1/content?limit=500')
      .set('Authorization', bearer(f.userToken));
    expect(badLimit.status).toBe(422);
    expect(badLimit.body.error.details[0].path).toBe('limit');

    const badPage = await request(app)
      .get('/api/v1/content?page=0')
      .set('Authorization', bearer(f.userToken));
    expect(badPage.status).toBe(422);
    expect(badPage.body.error.details[0].path).toBe('page');
  });

  it('returns one item with its latest AI run summary', async () => {
    const [content] = await insertContent(f.adminId, [
      { title: 'AI panel notes', body: 'A summary is stored against the content.' },
    ]);

    await AiRunModel.create([
      {
        contentId: content.id,
        userId: f.userId,
        tone: 'formal',
        length: 'short',
        status: 'TIMEOUT',
        latencyMs: 10000,
        output: 'Earlier fallback output.',
        createdAt: new Date('2026-01-01T10:00:00Z'),
      },
      {
        contentId: content.id,
        userId: f.userId,
        tone: 'formal',
        length: 'short',
        status: 'SUCCEEDED',
        latencyMs: 812,
        output: 'The latest summary output.',
        tokensAwarded: 5,
        createdAt: new Date('2026-01-02T10:00:00Z'),
      },
    ]);

    const response = await request(app)
      .get(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.userToken));

    expect(response.status).toBe(200);
    expect(response.body.data.latestRun).toMatchObject({
      status: 'SUCCEEDED',
      output: 'The latest summary output.',
      latencyMs: 812,
      tokensAwarded: 5,
    });
  });

  it('returns null for latestRun when no run has happened', async () => {
    const [content] = await insertContent(f.adminId, [{ title: 'No runs yet', body: 'Nothing has run here.' }]);

    const response = await request(app)
      .get(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.userToken));

    expect(response.status).toBe(200);
    expect(response.body.data.latestRun).toBeNull();
  });

  it('404s a missing item and 422s a malformed id', async () => {
    const missing = await request(app)
      .get(`/api/v1/content/${new Types.ObjectId().toString()}`)
      .set('Authorization', bearer(f.userToken));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const malformed = await request(app)
      .get('/api/v1/content/not-an-id')
      .set('Authorization', bearer(f.userToken));
    expect(malformed.status).toBe(422);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('lets an admin edit any content and the creator edit their own', async () => {
    const [adminContent] = await insertContent(f.adminId, [{ title: 'Admin content', body: 'Editable by admin.' }]);
    const [userContent] = await insertContent(f.userId, [{ title: 'User content', body: 'Editable by its owner.' }]);

    const adminEdits = await request(app)
      .patch(`/api/v1/content/${adminContent.id}`)
      .set('Authorization', bearer(f.adminToken))
      .send({ title: 'Admin content edited' });
    expect(adminEdits.status).toBe(200);
    expect(adminEdits.body.data.title).toBe('Admin content edited');

    const ownerEdits = await request(app)
      .patch(`/api/v1/content/${userContent.id}`)
      .set('Authorization', bearer(f.userToken))
      .send({ body: 'The owner may edit the body.', tags: ['Edited'] });
    expect(ownerEdits.status).toBe(200);
    expect(ownerEdits.body.data.body).toBe('The owner may edit the body.');
    expect(ownerEdits.body.data.tags).toEqual(['edited']);
  });

  it('refuses an edit by someone who is not the creator and not an admin', async () => {
    const [adminContent] = await insertContent(f.adminId, [{ title: 'Admin content', body: 'Not yours.' }]);

    const response = await request(app)
      .patch(`/api/v1/content/${adminContent.id}`)
      .set('Authorization', bearer(f.userToken))
      .send({ title: 'Hijacked' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('refuses an empty patch and ignores unknown fields', async () => {
    const [content] = await insertContent(f.adminId, [{ title: 'Patch target', body: 'Patch me.' }]);

    const empty = await request(app)
      .patch(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.adminToken))
      .send({});
    expect(empty.status).toBe(422);

    const extra = await request(app)
      .patch(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.adminToken))
      .send({ title: 'Renamed cleanly', role: 'admin', deletedAt: null });
    expect(extra.status).toBe(200);
    expect((extra.body.data as Record<string, unknown>).role).toBeUndefined();
    expect(extra.body.data.deletedAt).toBeNull();
  });

  it('soft deletes as an admin only, and hides the row afterwards', async () => {
    const [content] = await insertContent(f.adminId, [{ title: 'Delete me', body: 'Soft delete target.' }]);

    const asUser = await request(app)
      .delete(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.userToken));
    expect(asUser.status).toBe(403);

    const asAdmin = await request(app)
      .delete(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.adminToken));
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.id).toBe(content.id);
    expect(typeof asAdmin.body.data.deletedAt).toBe('string');

    const stillStored = await ContentModel.findById(content.id);
    expect(stillStored).not.toBeNull();
    expect(stillStored?.deletedAt).toBeInstanceOf(Date);

    const afterDelete = await request(app)
      .get(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.userToken));
    expect(afterDelete.status).toBe(404);

    const list = await request(app).get('/api/v1/content').set('Authorization', bearer(f.userToken));
    expect(list.body.meta.total).toBe(0);

    const again = await request(app)
      .delete(`/api/v1/content/${content.id}`)
      .set('Authorization', bearer(f.adminToken));
    expect(again.status).toBe(404);
  });

  it('requires authentication for every content route', async () => {
    const list = await request(app).get('/api/v1/content');
    const create = await request(app).post('/api/v1/content').send({ title: 'No token', body: 'Denied.' });

    expect(list.status).toBe(401);
    expect(create.status).toBe(401);
  });
});
