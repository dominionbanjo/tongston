import request from 'supertest';
import { Wallet } from 'ethers';
import { app, bearer, createTestUser, login } from '../helpers/auth';
import { UserModel } from '../../src/modules/users/model';
import { Web3NonceModel } from '../../src/modules/web3/model';

async function reset(): Promise<void> {
  await Promise.all([UserModel.deleteMany({}), Web3NonceModel.deleteMany({})]);
}

async function issue(token: string): Promise<{ nonce: string; message: string; expiresAt: string }> {
  const response = await request(app).get('/api/v1/web3/nonce').set('Authorization', bearer(token));
  if (response.status !== 200) throw new Error(`nonce failed: ${response.status}`);
  return response.body.data;
}

describe('web3 signed message ownership proof (stretch)', () => {
  beforeEach(reset);

  it('issues a nonce, verifies a signed message and binds the address to the caller', async () => {
    await createTestUser({ email: 'web3@example.test' });
    const token = await login('web3@example.test');
    const wallet = Wallet.createRandom();

    const { nonce, message } = await issue(token);
    expect(message).toContain(nonce);

    const signature = await wallet.signMessage(message);
    const response = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send({ address: wallet.address, message, signature, nonce });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      verified: true,
      address: wallet.address.toLowerCase(),
      boundTo: expect.any(String),
      verifiedAt: expect.any(String),
    });

    const stored = await UserModel.findOne({ email: 'web3@example.test' }).lean();
    expect(stored?.web3Address).toBe(wallet.address.toLowerCase());
    expect(stored?.web3VerifiedAt).toBeTruthy();
  });

  it('rejects a replay of the same nonce with 409 NONCE_USED', async () => {
    await createTestUser({ email: 'replay@example.test' });
    const token = await login('replay@example.test');
    const wallet = Wallet.createRandom();
    const { nonce, message } = await issue(token);
    const signature = await wallet.signMessage(message);
    const body = { address: wallet.address, message, signature, nonce };

    const first = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send(body);
    expect(first.status).toBe(200);

    const second = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send(body);

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('NONCE_USED');
  });

  it('rejects a signature that does not match the supplied address', async () => {
    await createTestUser({ email: 'mismatch@example.test' });
    const token = await login('mismatch@example.test');
    const signer = Wallet.createRandom();
    const other = Wallet.createRandom();
    const { nonce, message } = await issue(token);
    const signature = await signer.signMessage(message);

    const response = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send({ address: other.address, message, signature, nonce });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details[0].path).toBe('address');
  });

  it('rejects an expired nonce and a nonce issued to another account', async () => {
    await createTestUser({ email: 'owned@example.test' });
    await createTestUser({ email: 'intruder@example.test' });
    const ownerToken = await login('owned@example.test');
    const intruderToken = await login('intruder@example.test');
    const wallet = Wallet.createRandom();

    const expired = await issue(ownerToken);
    await Web3NonceModel.updateOne(
      { nonce: expired.nonce },
      { $set: { expiresAt: new Date(Date.now() - 60_000) } },
    );
    const expiredSignature = await wallet.signMessage(expired.message);
    const expiredResponse = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(ownerToken))
      .send({ address: wallet.address, message: expired.message, signature: expiredSignature, nonce: expired.nonce });
    expect(expiredResponse.status).toBe(422);

    const foreign = await issue(ownerToken);
    const foreignSignature = await wallet.signMessage(foreign.message);
    const foreignResponse = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(intruderToken))
      .send({ address: wallet.address, message: foreign.message, signature: foreignSignature, nonce: foreign.nonce });
    expect(foreignResponse.status).toBe(422);
  });

  it('rejects a malformed signature and an unknown nonce', async () => {
    await createTestUser({ email: 'badweb3@example.test' });
    const token = await login('badweb3@example.test');
    const wallet = Wallet.createRandom();
    const { nonce, message } = await issue(token);

    const malformed = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send({ address: wallet.address, message, signature: '0xdeadbeef', nonce });
    expect(malformed.status).toBe(422);

    const unknown = await request(app)
      .post('/api/v1/web3/verify-signature')
      .set('Authorization', bearer(token))
      .send({ address: wallet.address, message, signature: '0xdeadbeef', nonce: 'does-not-exist' });
    expect(unknown.status).toBe(422);
  });
});
