import mongoose from 'mongoose';
import { env } from './config';
import { logger } from './logger';

mongoose.set('strictQuery', true);

const STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function mongoState(): string {
  return STATES[mongoose.connection.readyState] ?? 'unknown';
}

export async function connectDb(uri: string = env.MONGODB_URI): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    // Indexes are built explicitly by ensureIndexes() so boot order is predictable.
    autoIndex: false,
  });
  logger.info({ database: mongoose.connection.name }, 'connected to mongo');
  return mongoose;
}

/**
 * Build every index declared on every registered model.
 * Boot and the seed script call this so "the indexes exist" is a fact, not a hope.
 */
export async function ensureIndexes(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const modelName of mongoose.modelNames()) {
    const model = mongoose.model(modelName);
    await model.createIndexes();
    const indexes = await model.collection.indexes();
    counts[modelName] = indexes.length;
  }
  return counts;
}

export async function pingMongo(): Promise<number> {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Mongo connection is not ready');
  }
  const startedAt = Date.now();
  await db.admin().command({ ping: 1 });
  return Date.now() - startedAt;
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}
