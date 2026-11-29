import mongoose from 'mongoose';
import '../../src/modules/users/model';
import '../../src/modules/content/model';
import '../../src/modules/ai/model';
import '../../src/modules/tokens/model';
import '../../src/modules/media/model';
import '../../src/modules/web3/model';
import { ensureIndexes } from '../../src/core/db';

type IndexInfo = {
  name: string;
  key: Record<string, unknown>;
  unique?: boolean;
  sparse?: boolean;
  partialFilterExpression?: Record<string, unknown>;
  weights?: Record<string, number>;
  expireAfterSeconds?: number;
};

async function indexesOf(collection: string): Promise<IndexInfo[]> {
  return (await mongoose.connection.db!.collection(collection).indexes()) as IndexInfo[];
}

describe('model indexes', () => {
  beforeAll(async () => {
    await ensureIndexes();
  });

  it('creates every users index', async () => {
    const indexes = await indexesOf('users');
    const names = indexes.map((index) => index.name);
    expect(names).toEqual(expect.arrayContaining(['_id_', 'email_1', 'role_1']));
    expect(indexes.find((index) => index.name === 'email_1')?.unique).toBe(true);
  });

  it('creates the content text index over title and body plus the filter indexes', async () => {
    const indexes = await indexesOf('content_items');
    const byName = new Map(indexes.map((index) => [index.name, index]));

    const text = byName.get('content_text_search');
    expect(text).toBeDefined();
    // MongoDB stores a text index as the internal _fts/_ftsx pair plus weights.
    expect(text?.key).toEqual({ _fts: 'text', _ftsx: 1 });
    expect(text?.weights).toMatchObject({ title: 5, body: 1 });

    expect(byName.get('content_tags_created')?.key).toEqual({ tags: 1, createdAt: -1 });
    expect(byName.get('content_author_created')?.key).toEqual({ createdBy: 1, createdAt: -1 });
    const partial = byName.get('content_live_only');
    expect(partial?.key).toEqual({ deletedAt: 1 });
    expect(partial?.partialFilterExpression).toMatchObject({ deletedAt: null });
  });

  it('creates the ai_runs indexes', async () => {
    const indexes = await indexesOf('ai_runs');
    const names = indexes.map((index) => index.name);
    expect(names).toEqual(expect.arrayContaining(['runs_user_created', 'runs_content_created', 'runs_status_created']));
  });

  it('creates the ledger indexes, including the unique sparse idempotency key', async () => {
    const indexes = await indexesOf('token_transactions');
    const idempotency = indexes.find((index) => index.name === 'ledger_idempotency_unique');
    expect(idempotency).toBeDefined();
    expect(idempotency?.unique).toBe(true);
    expect(idempotency?.sparse).toBe(true);

    const names = indexes.map((index) => index.name);
    expect(names).toEqual(expect.arrayContaining(['ledger_user_created', 'ledger_reference']));
  });

  it('creates the conversion indexes with a unique mock hash', async () => {
    const indexes = await indexesOf('contract_conversions');
    const hashIndex = indexes.find((index) => index.name === 'txHashMock_1');
    expect(hashIndex?.unique).toBe(true);

    const names = indexes.map((index) => index.name);
    expect(names).toEqual(
      expect.arrayContaining(['conversions_user_created', 'conversions_status', 'conversions_idempotency_unique']),
    );
    expect(indexes.find((index) => index.name === 'conversions_idempotency_unique')?.unique).toBe(true);
  });

  it('creates the media indexes, including status plus purgeAfter', async () => {
    const indexes = await indexesOf('media_assets');
    const names = indexes.map((index) => index.name);
    expect(names).toEqual(expect.arrayContaining(['media_owner_created', 'media_status_purge']));
  });

  it('creates the web3 nonce indexes with a unique nonce and expiry TTL', async () => {
    const indexes = await indexesOf('web3_nonces');
    const byName = new Map(indexes.map((index) => [index.name, index]));
    expect(byName.get('nonce_1')?.unique).toBe(true);
    expect(byName.get('web3_nonce_user_created')?.key).toEqual({ userId: 1, createdAt: -1 });
    expect(byName.get('web3_nonce_expiry')?.expireAfterSeconds).toBe(0);
  });
});
