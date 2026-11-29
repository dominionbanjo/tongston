import mongoose from 'mongoose';
import request from 'supertest';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { ContentModel } from '../../src/modules/content/model';
import { AiRunModel } from '../../src/modules/ai/model';
import { TokenTransactionModel } from '../../src/modules/tokens/model';
import { UserModel } from '../../src/modules/users/model';
import { awardTokens } from '../../src/modules/tokens/ledger.service';
import { ProviderError, setAiProviderForTesting, type AiProvider } from '../../src/modules/ai/providers';
import { sweepUnawardedRuns } from '../../src/modules/ai/service';

const BODY =
  'The ledger is append only. Every movement writes an immutable row with the balance after the movement. A reconcile job recomputes the balance from the rows. If the two disagree, the drift is reported instead of silently corrected. This makes audits boring.';

async function reset(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    ContentModel.deleteMany({}),
    AiRunModel.deleteMany({}),
    TokenTransactionModel.deleteMany({}),
  ]);
}

async function seedContent(authorId: string, title = 'Ledger design notes'): Promise<string> {
  const content = await ContentModel.create({
    title,
    body: BODY,
    tags: ['engineering'],
    createdBy: authorId,
  });
  return String(content._id);
}

const slowProvider: AiProvider = {
  name: 'slow',
  summarize: ({ signal }) =>
    new Promise((_resolve, reject) => {
      if (signal.aborted) {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
        return;
      }
      signal.addEventListener(
        'abort',
        () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        },
        { once: true },
      );
    }),
};

describe('AI summarisation, fallback and token award', () => {
  beforeEach(reset);
  afterEach(() => setAiProviderForTesting(null));

  it('awards exactly 5 tokens once for a successful run and writes one EARN row', async () => {
    const admin = await createTestUser({ email: 'aiadmin@example.test', role: 'admin', tokenBalance: 0 });
    const user = await createTestUser({ email: 'ai@example.test', tokenBalance: 10 });
    const contentId = await seedContent(admin.id);
    const token = await login('ai@example.test');

    const response = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({ tone: 'formal', length: 'short' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'SUCCEEDED',
      degraded: false,
      tokensAwarded: 5,
      totalTokenBalance: 15,
      provider: 'mock',
      promptVersion: 'summarize.v1',
    });
    expect(response.body.data.output.length).toBeGreaterThan(20);
    expect(response.body.data.latencyMs).toBeGreaterThanOrEqual(0);

    const run = await AiRunModel.findById(response.body.data.runId).lean();
    expect(run).toMatchObject({
      status: 'SUCCEEDED',
      tokensAwarded: 5,
      provider: 'mock',
      model: 'mock-summarizer-v1',
      promptVersion: 'summarize.v1',
      tone: 'formal',
      length: 'short',
    });
    expect(run?.awardedAt).toBeTruthy();

    const ledger = await TokenTransactionModel.find({ userId: user.id }).lean();
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      type: 'EARN',
      source: 'AI_USAGE',
      amount: 5,
      balanceAfter: 15,
      referenceId: response.body.data.runId,
    });

    const replay = await awardTokens({
      userId: user.id,
      amount: 5,
      source: 'AI_USAGE',
      referenceId: response.body.data.runId,
      idempotencyKey: `ai:${response.body.data.runId}`,
    });
    expect(replay.replayed).toBe(true);
    expect(await TokenTransactionModel.countDocuments({ userId: user.id })).toBe(1);
    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(15);
  });

  it('returns a TIMEOUT fallback with zero tokens when the provider outlives the cap', async () => {
    const admin = await createTestUser({ email: 'timeoutadmin@example.test', role: 'admin' });
    const user = await createTestUser({ email: 'timeout@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);
    const token = await login('timeout@example.test');
    setAiProviderForTesting(slowProvider);

    const started = Date.now();
    const response = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({ tone: 'neutral', length: 'short' });

    expect(response.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(3000);
    expect(response.body.data).toMatchObject({
      status: 'TIMEOUT',
      degraded: true,
      tokensAwarded: 0,
      totalTokenBalance: 0,
    });
    expect(response.body.data.output).toContain('ledger is append only');

    const run = await AiRunModel.findById(response.body.data.runId).lean();
    expect(run?.status).toBe('TIMEOUT');
    expect(run?.errorCode).toBe('AI_TIMEOUT');
    expect(await TokenTransactionModel.countDocuments({ userId: user.id })).toBe(0);
    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(0);
  });

  it('returns a FALLBACK with zero tokens when the provider keeps failing with 5xx', async () => {
    const admin = await createTestUser({ email: 'fallbackadmin@example.test', role: 'admin' });
    await createTestUser({ email: 'fallback@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);
    const token = await login('fallback@example.test');
    setAiProviderForTesting({
      name: 'broken',
      summarize: async () => {
        throw new ProviderError('upstream unavailable', 503, true);
      },
    });

    const response = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('FALLBACK');
    expect(response.body.data.degraded).toBe(true);
    expect(response.body.data.tokensAwarded).toBe(0);
    expect(response.body.data.output).toContain('ledger');
    expect((await AiRunModel.findById(response.body.data.runId).lean())?.status).toBe('FALLBACK');
  });

  it('stores FAILED and returns 502 when the provider rejects the prompt with a 4xx', async () => {
    const admin = await createTestUser({ email: 'failadmin@example.test', role: 'admin' });
    await createTestUser({ email: 'fail@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);
    const token = await login('fail@example.test');
    setAiProviderForTesting({
      name: 'rejecting',
      summarize: async () => {
        throw new ProviderError('bad prompt', 400, false);
      },
    });

    const response = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({});

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('AI_PROVIDER_ERROR');

    const run = await AiRunModel.findOne({ userId: { $ne: admin.id } }).lean();
    expect(run?.status).toBe('FAILED');
    expect(run?.output).toBeNull();
    expect(await TokenTransactionModel.countDocuments()).toBe(0);
  });

  it('rejects the 21st run in an hour with 429 AI_QUOTA_EXCEEDED', async () => {
    const admin = await createTestUser({ email: 'quotaadmin@example.test', role: 'admin' });
    const user = await createTestUser({ email: 'quota@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);
    const token = await login('quota@example.test');

    await AiRunModel.insertMany(
      Array.from({ length: 20 }, (_, index) => ({
        contentId,
        userId: user.id,
        promptVersion: 'summarize.v1',
        tone: 'neutral',
        length: 'short',
        provider: 'mock',
        status: 'SUCCEEDED',
        output: 'done',
        tokensAwarded: 5,
        createdAt: new Date(Date.now() - index * 60_000),
      })),
    );

    const response = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({});

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('AI_QUOTA_EXCEEDED');
    expect(await AiRunModel.countDocuments({ userId: user.id })).toBe(20);
  });

  it('validates tone, length and the content id, and never writes a run for a bad request', async () => {
    const admin = await createTestUser({ email: 'badadmin@example.test', role: 'admin' });
    await createTestUser({ email: 'bad@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);
    const token = await login('bad@example.test');

    const badTone = await request(app)
      .post(`/api/v1/content/${contentId}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({ tone: 'sarcastic' });
    expect(badTone.status).toBe(422);
    expect(badTone.body.error.details[0].path).toBe('tone');

    const missing = await request(app)
      .post(`/api/v1/content/${new mongoose.Types.ObjectId().toString()}/ai/summarize`)
      .set('Authorization', bearer(token))
      .send({});
    expect(missing.status).toBe(404);

    expect(await AiRunModel.countDocuments()).toBe(0);
  });

  it('lists only the caller runs, while an admin can filter by user and status', async () => {
    const admin = await createTestUser({ email: 'runsadmin@example.test', role: 'admin' });
    const user = await createTestUser({ email: 'runs@example.test', tokenBalance: 0 });
    await createTestUser({ email: 'other@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);

    await AiRunModel.create([
      { contentId, userId: user.id, promptVersion: 'summarize.v1', tone: 'neutral', length: 'short', provider: 'mock', status: 'SUCCEEDED', output: 'a', tokensAwarded: 5 },
      { contentId, userId: admin.id, promptVersion: 'summarize.v1', tone: 'formal', length: 'short', provider: 'mock', status: 'FALLBACK', output: 'b', tokensAwarded: 0 },
    ]);

    const userToken = await login('runs@example.test');
    const own = await request(app).get('/api/v1/ai/runs').set('Authorization', bearer(userToken));
    expect(own.status).toBe(200);
    expect(own.body.data).toHaveLength(1);
    expect(own.body.meta.total).toBe(1);

    const adminToken = await login('runsadmin@example.test');
    const all = await request(app)
      .get(`/api/v1/ai/runs?userId=${user.id}&status=SUCCEEDED`)
      .set('Authorization', bearer(adminToken));
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(1);
    expect(all.body.data[0].userId).toBe(user.id);

    const runId = all.body.data[0].id;
    const detailForbidden = await request(app)
      .get(`/api/v1/ai/runs/${runId}`)
      .set('Authorization', bearer(await login('other@example.test')));
    expect(detailForbidden.status).toBe(403);
  });

  it('awards an unawarded successful run once through the background sweeper', async () => {
    const admin = await createTestUser({ email: 'sweepadmin@example.test', role: 'admin' });
    const user = await createTestUser({ email: 'sweep@example.test', tokenBalance: 0 });
    const contentId = await seedContent(admin.id);

    const run = await AiRunModel.create({
      contentId,
      userId: user.id,
      promptVersion: 'summarize.v1',
      tone: 'neutral',
      length: 'short',
      provider: 'mock',
      status: 'SUCCEEDED',
      output: 'Summary that succeeded but whose award failed.',
      tokensAwarded: 0,
      awardedAt: null,
    });
    await AiRunModel.collection.updateOne(
      { _id: run._id },
      { $set: { createdAt: new Date(Date.now() - 120_000) } },
    );

    const first = await sweepUnawardedRuns();
    expect(first.awarded).toBe(1);
    expect(first.failed).toBe(0);

    const stored = await AiRunModel.findById(run._id).lean();
    expect(stored?.tokensAwarded).toBe(5);
    expect(stored?.awardedAt).toBeTruthy();
    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(5);

    const ledger = await TokenTransactionModel.find({ userId: user.id }).lean();
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({
      type: 'EARN',
      source: 'AI_USAGE',
      amount: 5,
      referenceId: String(run._id),
    });

    const second = await sweepUnawardedRuns();
    expect(second.awarded).toBe(0);
    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(5);
    expect(await TokenTransactionModel.countDocuments({ userId: user.id })).toBe(1);
  });
});
