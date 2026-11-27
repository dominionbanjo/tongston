import request from 'supertest';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { responseCache } from '../../src/core/cache';
import { UserModel } from '../../src/modules/users/model';
import { ContentModel } from '../../src/modules/content/model';
import { TokenTransactionModel } from '../../src/modules/tokens/model';

async function reset(): Promise<void> {
  responseCache.clear();
  await Promise.all([UserModel.deleteMany({}), ContentModel.deleteMany({}), TokenTransactionModel.deleteMany({})]);
}

describe('in-process response cache', () => {
  beforeEach(reset);

  it('serves the second read from cache, with the current request id', async () => {
    const admin = await createTestUser({ email: 'cacheadmin@example.test', role: 'admin' });
    await ContentModel.create({
      title: 'Cached content item',
      body: 'A body long enough to be a real content item for the cache test.',
      tags: ['modules'],
      createdBy: admin.id,
    });
    const token = await login('cacheadmin@example.test');

    const first = await request(app).get('/api/v1/content').set('Authorization', bearer(token));
    const second = await request(app)
      .get('/api/v1/content')
      .set('Authorization', bearer(token))
      .set('X-Request-Id', 'req_cache_test_0001');

    expect(first.status).toBe(200);
    expect(first.headers['x-cache']).toBe('MISS');
    expect(second.status).toBe(200);
    expect(second.headers['x-cache']).toBe('HIT');
    expect(second.body.meta.requestId).toBe('req_cache_test_0001');
    expect(second.body.meta.requestId).not.toBe(first.body.meta.requestId);
    expect(second.body.data).toHaveLength(1);
    expect(second.headers['vary']).toContain('Authorization');
  });

  it('drops the cache after a successful write', async () => {
    await createTestUser({ email: 'writeadmin@example.test', role: 'admin' });
    const token = await login('writeadmin@example.test');

    await request(app).get('/api/v1/content').set('Authorization', bearer(token));
    const cached = await request(app).get('/api/v1/content').set('Authorization', bearer(token));
    expect(cached.headers['x-cache']).toBe('HIT');

    const created = await request(app)
      .post('/api/v1/content')
      .set('Authorization', bearer(token))
      .send({ title: 'Fresh item', body: 'A new body that should invalidate the list cache.', tags: ['product'] });
    expect(created.status).toBe(201);

    const afterWrite = await request(app).get('/api/v1/content').set('Authorization', bearer(token));
    expect(afterWrite.headers['x-cache']).toBe('MISS');
    expect(afterWrite.body.data).toHaveLength(1);
  });

  it('never shares one user balance with another user', async () => {
    await createTestUser({ email: 'rich@example.test', tokenBalance: 500 });
    await createTestUser({ email: 'poor@example.test', tokenBalance: 7 });
    const richToken = await login('rich@example.test');
    const poorToken = await login('poor@example.test');

    const rich = await request(app).get('/api/v1/tokens/balance').set('Authorization', bearer(richToken));
    const poor = await request(app).get('/api/v1/tokens/balance').set('Authorization', bearer(poorToken));
    const poorAgain = await request(app).get('/api/v1/tokens/balance').set('Authorization', bearer(poorToken));

    expect(rich.body.data.balance).toBe(500);
    expect(poor.body.data.balance).toBe(7);
    expect(poorAgain.body.data.balance).toBe(7);
    expect(poorAgain.headers['x-cache']).toBe('HIT');
  });

  it('sends the standard security headers and never lets a browser store an API response', async () => {
    const live = await request(app).get('/health/live');
    expect(live.status).toBe(200);
    expect(live.headers['x-content-type-options']).toBe('nosniff');
    expect(live.headers['x-frame-options']).toBeDefined();
    expect(live.headers['cache-control']).toBe('no-store');
    expect(live.headers['content-security-policy']).toContain("default-src 'self'");
  });
});
