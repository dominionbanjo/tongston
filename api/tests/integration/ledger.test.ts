import mongoose from 'mongoose';
import request from 'supertest';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { UserModel } from '../../src/modules/users/model';
import { TokenTransactionModel } from '../../src/modules/tokens/model';
import { awardTokens, debitTokens } from '../../src/modules/tokens/ledger.service';

async function clearLedger(): Promise<void> {
  await Promise.all([UserModel.deleteMany({}), TokenTransactionModel.deleteMany({})]);
}

describe('token ledger foundation', () => {
  beforeEach(clearLedger);

  it('awards tokens once and writes exactly one EARN row', async () => {
    const user = await createTestUser({ email: 'earn@example.test', tokenBalance: 10 });

    const first = await awardTokens({
      userId: user.id,
      amount: 5,
      source: 'MANUAL',
      idempotencyKey: 'test:award:1',
    });

    expect(first.balance).toBe(15);
    expect(first.replayed).toBe(false);

    const second = await awardTokens({
      userId: user.id,
      amount: 5,
      source: 'MANUAL',
      idempotencyKey: 'test:award:1',
    });

    expect(second.replayed).toBe(true);
    expect(second.balance).toBe(15);

    const rows = await TokenTransactionModel.find({ userId: user.id }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'EARN', source: 'MANUAL', amount: 5, balanceAfter: 15, unit: 'TOKEN' });

    const stored = await UserModel.findById(user.id);
    expect(stored?.tokenBalance).toBe(15);
  });

  it('survives two concurrent awards with the same idempotency key', async () => {
    const user = await createTestUser({ email: 'race@example.test', tokenBalance: 0 });

    const [a, b] = await Promise.allSettled([
      awardTokens({ userId: user.id, amount: 5, source: 'MANUAL', idempotencyKey: 'test:award:race' }),
      awardTokens({ userId: user.id, amount: 5, source: 'MANUAL', idempotencyKey: 'test:award:race' }),
    ]);

    expect(a.status).toBe('fulfilled');
    expect(b.status).toBe('fulfilled');

    const rows = await TokenTransactionModel.find({ userId: user.id }).lean();
    expect(rows).toHaveLength(1);
    const stored = await UserModel.findById(user.id);
    expect(stored?.tokenBalance).toBe(5);
  });

  it('debits with a conditional update and refuses to go negative', async () => {
    const user = await createTestUser({ email: 'debit@example.test', tokenBalance: 10 });

    const debited = await debitTokens({
      userId: user.id,
      amount: 4,
      source: 'SYSTEM',
      referenceId: 'conversion-1',
      idempotencyKey: 'test:debit:1',
    });
    expect(debited.balance).toBe(6);

    await expect(
      debitTokens({
        userId: user.id,
        amount: 7,
        source: 'SYSTEM',
        referenceId: 'conversion-2',
        idempotencyKey: 'test:debit:2',
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_TOKENS' });

    const stored = await UserModel.findById(user.id);
    expect(stored?.tokenBalance).toBe(6);
    expect(await TokenTransactionModel.countDocuments({ userId: user.id })).toBe(1);
  });

  it('lets only one of two parallel full balance debits succeed', async () => {
    const user = await createTestUser({ email: 'parallel@example.test', tokenBalance: 10 });

    const results = await Promise.allSettled([
      debitTokens({ userId: user.id, amount: 10, source: 'SYSTEM', idempotencyKey: 'test:debit:a' }),
      debitTokens({ userId: user.id, amount: 10, source: 'SYSTEM', idempotencyKey: 'test:debit:b' }),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const stored = await UserModel.findById(user.id);
    expect(stored?.tokenBalance).toBe(0);
    expect(await TokenTransactionModel.countDocuments({ userId: user.id })).toBe(1);
  });

  it('grants tokens through the admin endpoint and replays safely', async () => {
    await createTestUser({ email: 'ada@example.test', role: 'admin', tokenBalance: 100 });
    const target = await createTestUser({ email: 'tunde@example.test', role: 'user', tokenBalance: 25 });
    const adminToken = await login('ada@example.test');

    const first = await request(app)
      .post(`/api/v1/admin/users/${target.id}/tokens`)
      .set('Authorization', bearer(adminToken))
      .set('Idempotency-Key', 'demo-grant-1')
      .send({ amount: 50, note: 'demo grant' });

    expect(first.status).toBe(200);
    expect(first.body.data.balance).toBe(75);
    expect(first.body.data.replayed).toBe(false);

    const replay = await request(app)
      .post(`/api/v1/admin/users/${target.id}/tokens`)
      .set('Authorization', bearer(adminToken))
      .set('Idempotency-Key', 'demo-grant-1')
      .send({ amount: 50, note: 'demo grant' });

    expect(replay.status).toBe(200);
    expect(replay.headers['idempotency-replayed']).toBe('true');
    expect(replay.body.data.replayed).toBe(true);
    expect(replay.body.data.balance).toBe(75);

    const stored = await UserModel.findById(target.id);
    expect(stored?.tokenBalance).toBe(75);
    expect(await TokenTransactionModel.countDocuments({ userId: target.id })).toBe(1);
  });

  it('refuses a manual grant from a normal user and a bad amount', async () => {
    await createTestUser({ email: 'ada@example.test', role: 'admin' });
    const target = await createTestUser({ email: 'tunde@example.test', tokenBalance: 25 });
    const userToken = await login('tunde@example.test');
    const adminToken = await login('ada@example.test');

    const forbidden = await request(app)
      .post(`/api/v1/admin/users/${target.id}/tokens`)
      .set('Authorization', bearer(userToken))
      .send({ amount: 10 });
    expect(forbidden.status).toBe(403);

    const invalid = await request(app)
      .post(`/api/v1/admin/users/${target.id}/tokens`)
      .set('Authorization', bearer(adminToken))
      .send({ amount: 0 });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.details[0].path).toBe('amount');
  });

  it('keeps token values as integers in the database', async () => {
    const user = await createTestUser({ email: 'integer@example.test', tokenBalance: 1 });

    await expect(
      awardTokens({ userId: user.id, amount: 2.5, source: 'MANUAL', idempotencyKey: 'test:fraction' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(await mongoose.connection.db!.collection('token_transactions').countDocuments({ userId: user.id })).toBe(0);
  });
});
