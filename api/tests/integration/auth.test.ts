import request from 'supertest';
import { app, bearer, createTestUser, DEFAULT_PASSWORD, login } from '../helpers/auth';
import { UserModel } from '../../src/modules/users/model';
import { hashPassword } from '../../src/core/auth/tokens';

describe('auth', () => {
  beforeEach(async () => {
    await UserModel.deleteMany({});
  });

  it('logs a seeded user in and returns a bearer pair', async () => {
    const created = await createTestUser({ email: 'ada@example.test', role: 'admin', tokenBalance: 100 });

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'ADA@example.test', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({
      id: created.id,
      email: 'ada@example.test',
      role: 'admin',
      tokenBalance: 100,
    });
    expect(response.body.data.user.passwordHash).toBeUndefined();
    expect(response.body.data.tokens.tokenType).toBe('Bearer');
    expect(typeof response.body.data.tokens.accessToken).toBe('string');
    expect(typeof response.body.data.tokens.refreshToken).toBe('string');
    expect(response.body.data.tokens.accessTokenExpiresIn).toBeGreaterThan(0);
  });

  it('answers wrong password and unknown email with the same message', async () => {
    await createTestUser({ email: 'tunde@example.test' });

    const wrongPassword = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'tunde@example.test', password: 'not-the-password' });
    const unknownEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.test', password: DEFAULT_PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('UNAUTHENTICATED');
    expect(unknownEmail.body.error.message).toBe(wrongPassword.body.error.message);
  });

  it('registers a normal user and refuses the second registration of the email', async () => {
    const first = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'New.User@Example.test', name: 'New User', password: 'long-enough-pass' });

    expect(first.status).toBe(201);
    expect(first.body.data.user).toMatchObject({ email: 'new.user@example.test', role: 'user', tokenBalance: 0 });
    expect(first.body.data.tokens.accessToken).toBeDefined();

    const second = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'new.user@example.test', name: 'New User', password: 'long-enough-pass' });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('EMAIL_IN_USE');
  });

  it('lists the failing field paths on a validation error', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', name: 'A', password: 'short' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const paths = response.body.error.details.map((detail: { path: string }) => detail.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'name', 'password']));
  });

  it('requires a token for /auth/me and returns the profile with it', async () => {
    await createTestUser({ email: 'tunde@example.test', name: 'Tunde', tokenBalance: 25 });

    const anonymous = await request(app).get('/api/v1/auth/me');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHENTICATED');

    const token = await login('tunde@example.test');
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', bearer(token));

    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({ email: 'tunde@example.test', name: 'Tunde', role: 'user', tokenBalance: 25 });
  });

  it('rejects a garbage or expired looking token', async () => {
    const response = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer not.a.jwt');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rotates the refresh token and refuses to reuse the old one', async () => {
    await createTestUser({ email: 'tunde@example.test' });
    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'tunde@example.test', password: DEFAULT_PASSWORD });
    const originalRefresh = loginResponse.body.data.tokens.refreshToken as string;

    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: originalRefresh });
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.tokens.refreshToken).not.toBe(originalRefresh);
    expect(rotated.body.data.user.email).toBe('tunde@example.test');

    const replay = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: originalRefresh });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('UNAUTHENTICATED');

    const fresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotated.body.data.tokens.refreshToken });
    expect(fresh.status).toBe(200);
  });

  it('refuses an access token at the refresh endpoint', async () => {
    await createTestUser({ email: 'tunde@example.test' });
    const accessToken = await login('tunde@example.test');

    const response = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: accessToken });

    expect(response.status).toBe(401);
  });

  it('reads the role from the database on every request', async () => {
    const user = await createTestUser({ email: 'tunde@example.test', role: 'user' });
    const token = await login('tunde@example.test');

    const before = await request(app).get('/api/v1/admin/users').set('Authorization', bearer(token));
    expect(before.status).toBe(403);
    expect(before.body.error.code).toBe('FORBIDDEN');

    await UserModel.updateOne({ _id: user.id }, { $set: { role: 'admin' } });

    // Same token: the guard must notice the promotion without a re-login.
    const after = await request(app).get('/api/v1/admin/users').set('Authorization', bearer(token));
    expect(after.status).toBe(200);
    expect(after.body.data.some((row: { email: string }) => row.email === 'tunde@example.test')).toBe(true);
  });

  it('lists users for an admin without leaking password hashes', async () => {
    await createTestUser({ email: 'ada@example.test', role: 'admin', tokenBalance: 100 });
    await createTestUser({ email: 'tunde@example.test', role: 'user', tokenBalance: 25 });
    const adminToken = await login('ada@example.test');

    const response = await request(app)
      .get('/api/v1/admin/users?limit=10')
      .set('Authorization', bearer(adminToken));

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(2);
    expect(response.body.data).toHaveLength(2);
    for (const row of response.body.data) {
      expect(row.passwordHash).toBeUndefined();
      expect(row.refreshTokenHash).toBeUndefined();
      expect(typeof row.tokenBalance).toBe('number');
    }
  });

  it('never stores the password in clear text', async () => {
    await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'hash@example.test', name: 'Hash Check', password: 'long-enough-pass' });

    const stored = await UserModel.findOne({ email: 'hash@example.test' }).select('+passwordHash');
    expect(stored?.passwordHash).toBeDefined();
    expect(stored?.passwordHash).not.toBe('long-enough-pass');
    expect(stored?.passwordHash.startsWith('$2')).toBe(true);
    // The hash is bcrypt cost 12, not the default 10.
    expect(Number(stored?.passwordHash.split('$')[2])).toBe(12);
  });

  it('keeps a known bcrypt hash comparable (bcryptjs is the bcrypt algorithm)', async () => {
    const hash = await hashPassword('another-pass-123');
    const { verifyPassword } = await import('../../src/core/auth/tokens');
    expect(await verifyPassword('another-pass-123', hash)).toBe(true);
    expect(await verifyPassword('wrong-pass', hash)).toBe(false);
  });

  it('reports Firebase as not configured instead of pretending to verify a token', async () => {
    const response = await request(app)
      .post('/api/v1/auth/firebase')
      .send({ idToken: 'a'.repeat(40) });
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
  });
});
