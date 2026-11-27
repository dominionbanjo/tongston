import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDb, disconnectDb, ensureIndexes } from '../src/core/db';

let replSet: MongoMemoryReplSet | null = null;

function needsMongo(): boolean {
  const testPath = expect.getState().testPath ?? '';
  return !testPath.includes(`${path.sep}tests${path.sep}unit${path.sep}`);
}

function databaseName(): string {
  const testPath = expect.getState().testPath ?? 'suite';
  const base = path.basename(testPath, '.test.ts').replace(/[^a-zA-Z0-9]/g, '_');
  return `tworld_test_${base}`;
}

/**
 * One in-memory Mongo replica set per suite (jest runs in band). A replica set
 * is required: the ledger writes run inside real transactions.
 */
beforeAll(async () => {
  if (!needsMongo()) return;
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await connectDb(replSet.getUri(databaseName()));
  await ensureIndexes();
}, 120_000);

afterAll(async () => {
  if (!needsMongo()) return;
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await disconnectDb();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}, 60_000);

