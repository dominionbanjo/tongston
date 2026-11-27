import mongoose from 'mongoose';

function isTransientTransactionError(error: unknown): boolean {
  const labelled = error as { code?: number; errorLabels?: string[]; message?: string };
  if (Array.isArray(labelled?.errorLabels)) {
    if (labelled.errorLabels.includes('TransientTransactionError')) return true;
    if (labelled.errorLabels.includes('UnknownTransactionCommitResult')) return true;
  }
  // WriteConflict (112) and LockTimeout (24) show up when two requests race for
  // the same user balance. Retrying the whole transaction is the correct answer.
  return labelled?.code === 112 || labelled?.code === 24;
}

/**
 * Runs work inside one MongoDB transaction and retries the whole unit on a
 * transient transaction error, a write conflict or a lock timeout.
 *
 * Every movement of money-like values in this codebase goes through here, so
 * "the balance and the ledger moved together" is a property of one helper
 * instead of a promise made in five services.
 */
export async function withTransaction<T>(work: (session: mongoose.ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await session.withTransaction(async () => {
          result = await work(session);
        });
        return result as T;
      } catch (error) {
        const retryable = isTransientTransactionError(error);
        if (!retryable || attempt === 2) {
          throw error;
        }
      }
    }
    throw new Error('The transaction did not commit after three attempts.');
  } finally {
    await session.endSession();
  }
}

export function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: number }).code === 11000);
}
