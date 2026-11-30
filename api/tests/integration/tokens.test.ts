import mongoose from 'mongoose';
import request from 'supertest';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { UserModel } from '../../src/modules/users/model';
import { ContractConversionModel, TokenTransactionModel } from '../../src/modules/tokens/model';
import { awardTokens, debitTokens } from '../../src/modules/tokens/ledger.service';

async function reset(): Promise<void> {
  await Promise.all([
    UserModel.deleteMany({}),
    TokenTransactionModel.deleteMany({}),
    ContractConversionModel.deleteMany({}),
  ]);
}

async function waitForStatus(conversionId: string, status: string, timeoutMs = 2000): Promise<any> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const conversion = await ContractConversionModel.findById(conversionId).lean();
    if (conversion?.status === status) return conversion;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Conversion ${conversionId} did not reach ${status} in ${timeoutMs}ms`);
}

describe('token wallet, convert, withdraw and reconcile', () => {
  beforeEach(reset);

  it('converts tokens at the configured rate, settles, and writes one CONVERT row', async () => {
    const user = await createTestUser({ email: 'convert@example.test', tokenBalance: 250 });
    const token = await login('convert@example.test');

    const response = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 100 });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      toAsset: 'MOCK_USDT',
      tokensSpent: 100,
      exchangeRate: 100,
      convertedAmount: '1.00',
      display: '1.00 MOCK_USDT',
      status: 'PENDING',
      tokenBalance: 150,
    });
    expect(response.body.data.txHashMock).toMatch(/^0x[0-9a-f]{64}$/);

    const conversion = await ContractConversionModel.findById(response.body.data.conversionId).lean();
    expect(conversion?.status).toBe('PENDING');

    const rows = await TokenTransactionModel.find({ userId: user.id }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'CONVERT', amount: -100, balanceAfter: 150, unit: 'TOKEN' });
    expect(rows[0]?.referenceId).toBe(response.body.data.conversionId);

    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(150);

    const settled = await waitForStatus(response.body.data.conversionId, 'CONFIRMED');
    expect(settled.status).toBe('CONFIRMED');
  });

  it('formats ETH to six places using integer minor units', async () => {
    await createTestUser({ email: 'eth@example.test', tokenBalance: 200 });
    const token = await login('eth@example.test');

    const response = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_ETH', amount: 200 });

    expect(response.status).toBe(201);
    expect(response.body.data.convertedAmount).toBe('0.010000');
    expect(response.body.data.display).toBe('0.010000 MOCK_ETH');
  });

  it('rejects a conversion below the minimum without touching the ledger', async () => {
    const user = await createTestUser({ email: 'dust@example.test', tokenBalance: 99 });
    const token = await login('dust@example.test');

    const response = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 99 });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('BELOW_MIN_CONVERSION');
    expect((await UserModel.findById(user.id))?.tokenBalance).toBe(99);
    expect(await TokenTransactionModel.countDocuments()).toBe(0);
  });

  it('lets only one of two parallel full balance conversions succeed', async () => {
    await createTestUser({ email: 'raceconvert@example.test', tokenBalance: 100 });
    const token = await login('raceconvert@example.test');

    const [first, second] = await Promise.all([
      request(app)
        .post('/api/v1/tokens/convert')
        .set('Authorization', bearer(token))
        .send({ toAsset: 'MOCK_USDT', amount: 100 }),
      request(app)
        .post('/api/v1/tokens/convert')
        .set('Authorization', bearer(token))
        .send({ toAsset: 'MOCK_USDT', amount: 100 }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);
    const rejected = [first, second].find((response) => response.status === 409)!;
    expect(rejected.body.error.code).toBe('INSUFFICIENT_TOKENS');

    expect(await ContractConversionModel.countDocuments()).toBe(1);
    expect(await TokenTransactionModel.countDocuments({ type: 'CONVERT' })).toBe(1);
    const stored = await UserModel.findOne({ email: 'raceconvert@example.test' });
    expect(stored?.tokenBalance).toBe(0);
  });

  it('replays a conversion for the same Idempotency-Key instead of charging twice', async () => {
    await createTestUser({ email: 'convertidem@example.test', tokenBalance: 300 });
    const token = await login('convertidem@example.test');

    const payload = { toAsset: 'MOCK_USDT', amount: 100 };
    const first = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .set('Idempotency-Key', 'convert-demo-1')
      .send(payload);
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .set('Idempotency-Key', 'convert-demo-1')
      .send(payload);

    expect(replay.status).toBe(201);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body.data.conversionId).toBe(first.body.data.conversionId);
    expect(await ContractConversionModel.countDocuments()).toBe(1);
    expect(await TokenTransactionModel.countDocuments({ type: 'CONVERT' })).toBe(1);
    expect((await UserModel.findOne({ email: 'convertidem@example.test' }))?.tokenBalance).toBe(200);
  });

  it('refuses to withdraw a pending conversion', async () => {
    await createTestUser({ email: 'pending@example.test', tokenBalance: 200 });
    const token = await login('pending@example.test');

    const convert = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 100 });

    const response = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId: convert.body.data.conversionId, network: 'ethereum' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CONVERSION_NOT_SETTLED');
  });

  it('withdraws once, keeps the token balance, and returns the original hash on replay', async () => {
    await createTestUser({ email: 'withdraw@example.test', tokenBalance: 200 });
    const token = await login('withdraw@example.test');

    const convert = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 100 });
    await waitForStatus(convert.body.data.conversionId, 'CONFIRMED');

    const first = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId: convert.body.data.conversionId, network: 'ethereum' });

    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      status: 'SUCCESS',
      network: 'Ethereum',
      conversionId: convert.body.data.conversionId,
      display: '1.00 MOCK_USDT',
    });
    expect(first.body.data.txHashMock).toMatch(/^0x[0-9a-f]{64}$/);

    const second = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId: convert.body.data.conversionId, network: 'ethereum' });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_WITHDRAWN');
    expect(second.body.error.message).toContain(first.body.data.txHashMock);
    expect(second.body.error.details).toEqual(
      expect.arrayContaining([{ path: 'withdrawalTxHash', message: first.body.data.txHashMock }]),
    );

    const withdrawRows = await TokenTransactionModel.find({ type: 'WITHDRAW' }).lean();
    expect(withdrawRows).toHaveLength(1);
    expect(withdrawRows[0]).toMatchObject({
      unit: 'ASSET',
      amount: 100,
      asset: 'MOCK_USDT',
      balanceAfter: 100,
    });

    const conversion = await ContractConversionModel.findById(convert.body.data.conversionId).lean();
    expect(conversion?.status).toBe('WITHDRAWN');
    expect(conversion?.withdrawalTxHash).toBe(first.body.data.txHashMock);
    expect((await UserModel.findOne({ email: 'withdraw@example.test' }))?.tokenBalance).toBe(100);
  });

  it('blocks one user from withdrawing another user conversion', async () => {
    const owner = await createTestUser({ email: 'owner@example.test', tokenBalance: 200 });
    await createTestUser({ email: 'thief@example.test', tokenBalance: 0 });
    const ownerToken = await login('owner@example.test');
    const thiefToken = await login('thief@example.test');

    const convert = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(ownerToken))
      .send({ toAsset: 'MOCK_USDT', amount: 100 });
    await waitForStatus(convert.body.data.conversionId, 'CONFIRMED');

    const response = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(thiefToken))
      .send({ conversionId: convert.body.data.conversionId, network: 'ethereum' });

    expect(response.status).toBe(403);
    expect(owner.email).toContain('owner');
  });

  it('returns balance, lifetime totals, history and conversions for the caller', async () => {
    const user = await createTestUser({ email: 'wallet@example.test', tokenBalance: 0 });
    await awardTokens({ userId: user.id, amount: 300, source: 'MANUAL', idempotencyKey: 'test:wallet:seed' });
    await debitTokens({
      userId: user.id,
      amount: 100,
      source: 'SYSTEM',
      idempotencyKey: 'test:wallet:debit',
      referenceId: 'conversion-row',
    });
    const token = await login('wallet@example.test');

    const balance = await request(app).get('/api/v1/tokens/balance').set('Authorization', bearer(token));
    expect(balance.status).toBe(200);
    expect(balance.body.data).toMatchObject({
      balance: 200,
      lifetimeEarned: 300,
      lifetimeConverted: 100,
      minimumConversion: 100,
      rates: { MOCK_USDT: 100, MOCK_ETH: 20000 },
    });

    const history = await request(app)
      .get('/api/v1/tokens/history?type=EARN')
      .set('Authorization', bearer(token));
    expect(history.status).toBe(200);
    expect(history.body.data).toHaveLength(1);
    expect(history.body.meta.total).toBe(1);

    const conversions = await request(app).get('/api/v1/tokens/conversions').set('Authorization', bearer(token));
    expect(conversions.status).toBe(200);
    expect(conversions.body.data).toEqual([]);
  });

  it('withdraws a conversion in parts and keeps the remainder available', async () => {
    await createTestUser({ email: 'partial@example.test', tokenBalance: 300 });
    const token = await login('partial@example.test');

    const convert = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 200 });
    const conversionId = convert.body.data.conversionId;
    await waitForStatus(conversionId, 'CONFIRMED');

    const first = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId, network: 'ethereum', amount: '0.50' });

    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      status: 'SUCCESS',
      amount: '0.50 MOCK_USDT',
      remainingAmount: '1.50 MOCK_USDT',
      fullyWithdrawn: false,
    });

    const partly = await ContractConversionModel.findById(conversionId).lean();
    expect(partly?.status).toBe('CONFIRMED');
    expect(partly?.withdrawnMinor).toBe(50);

    const second = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId, network: 'ethereum', amount: '1.50' });

    expect(second.status).toBe(200);
    expect(second.body.data).toMatchObject({
      amount: '1.50 MOCK_USDT',
      remainingAmount: '0.00 MOCK_USDT',
      fullyWithdrawn: true,
    });

    const fully = await ContractConversionModel.findById(conversionId).lean();
    expect(fully?.status).toBe('WITHDRAWN');
    expect(fully?.withdrawnMinor).toBe(200);

    const rows = await TokenTransactionModel.find({ type: 'WITHDRAW', referenceId: conversionId }).lean();
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.amount).sort((a, b) => a - b)).toEqual([50, 150]);

    const replay = await request(app)
      .post('/api/v1/tokens/withdraw')
      .set('Authorization', bearer(token))
      .send({ conversionId, network: 'ethereum' });
    expect(replay.status).toBe(409);
    expect(replay.body.error.code).toBe('ALREADY_WITHDRAWN');

    const list = await request(app)
      .get('/api/v1/tokens/conversions')
      .set('Authorization', bearer(token));
    expect(list.body.data[0]).toMatchObject({
      remainingAmount: '0.00',
      fullyWithdrawn: true,
    });
  });

  it('rejects a withdrawal above the remaining amount, zero, or too many decimals', async () => {
    await createTestUser({ email: 'withdrawvalidate@example.test', tokenBalance: 300 });
    const token = await login('withdrawvalidate@example.test');

    const convert = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 100 });
    const conversionId = convert.body.data.conversionId;
    await waitForStatus(conversionId, 'CONFIRMED');

    for (const amount of ['2.00', '0', '0.001']) {
      const response = await request(app)
        .post('/api/v1/tokens/withdraw')
        .set('Authorization', bearer(token))
        .send({ conversionId, network: 'ethereum', amount });
      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(await TokenTransactionModel.countDocuments({ type: 'WITHDRAW' })).toBe(0);
  });

  it('reports zero drift, then reports tampering without repairing it', async () => {
    const admin = await createTestUser({ email: 'audit@example.test', role: 'admin', tokenBalance: 0 });
    await awardTokens({ userId: admin.id, amount: 100, source: 'MANUAL', idempotencyKey: 'test:audit:1' });
    const token = await login('audit@example.test');

    const clean = await request(app)
      .post('/api/v1/admin/tokens/reconcile')
      .set('Authorization', bearer(token));
    expect(clean.status).toBe(200);
    expect(clean.body.data.ok).toBe(true);
    expect(clean.body.data.drift).toEqual([]);

    await UserModel.updateOne({ _id: admin.id }, { $set: { tokenBalance: 101 } });

    const dirty = await request(app)
      .post('/api/v1/admin/tokens/reconcile')
      .set('Authorization', bearer(token));
    expect(dirty.status).toBe(200);
    expect(dirty.body.data.ok).toBe(false);
    expect(dirty.body.data.drift[0]).toMatchObject({
      userId: admin.id,
      cachedBalance: 101,
      ledgerBalance: 100,
      delta: 1,
    });

    // The script reports; it never silently fixes.
    expect((await UserModel.findById(admin.id))?.tokenBalance).toBe(101);
  });

  it('keeps the admin ledger admin-only and filterable by user and type', async () => {
    const admin = await createTestUser({ email: 'ledgeradmin@example.test', role: 'admin', tokenBalance: 0 });
    const user = await createTestUser({ email: 'ledgeruser@example.test', tokenBalance: 0 });
    await awardTokens({ userId: admin.id, amount: 5, source: 'MANUAL', idempotencyKey: 'test:ledger:admin' });
    await awardTokens({ userId: user.id, amount: 7, source: 'MANUAL', idempotencyKey: 'test:ledger:user' });

    const userToken = await login('ledgeruser@example.test');
    const forbidden = await request(app)
      .get('/api/v1/admin/tokens/ledger')
      .set('Authorization', bearer(userToken));
    expect(forbidden.status).toBe(403);

    const adminToken = await login('ledgeradmin@example.test');
    const response = await request(app)
      .get(`/api/v1/admin/tokens/ledger?userId=${user.id}&type=EARN`)
      .set('Authorization', bearer(adminToken));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ amount: 7, user: { email: 'ledgeruser@example.test' } });
  });

  it('validates the conversion body and the asset name', async () => {
    await createTestUser({ email: 'validation@example.test', tokenBalance: 500 });
    const token = await login('validation@example.test');

    const badAsset = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'BTC', amount: 100 });
    expect(badAsset.status).toBe(422);

    const fractional = await request(app)
      .post('/api/v1/tokens/convert')
      .set('Authorization', bearer(token))
      .send({ toAsset: 'MOCK_USDT', amount: 100.5 });
    expect(fractional.status).toBe(422);
    expect(mongoose.connection.readyState).toBe(1);
  });
});
