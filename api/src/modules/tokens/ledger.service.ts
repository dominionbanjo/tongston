import mongoose from 'mongoose';
import { AppError } from '../../core/errors';
import { isDuplicateKeyError, withTransaction } from '../../core/transaction';
import { UserModel } from '../users/model';
import { TokenTransactionModel } from './model';

export type LedgerSource = 'AI_USAGE' | 'MANUAL' | 'SYSTEM';

export type LedgerResult = {
  balance: number;
  transactionId: string;
  replayed: boolean;
};

type MovementInput = {
  userId: string;
  amount: number;
  source: LedgerSource;
  referenceId?: string | null;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

type SessionMovementInput = Omit<MovementInput, 'userId'> & {
  userId: string | mongoose.Types.ObjectId;
};

export async function existingMovement(idempotencyKey: string): Promise<LedgerResult | null> {
  const row = await TokenTransactionModel.findOne({ idempotencyKey }).lean();
  if (!row) return null;
  return { balance: row.balanceAfter, transactionId: String(row._id), replayed: true };
}

/**
 * Credits tokens and inserts the EARN row inside the caller's transaction.
 * Exposed for flows (the AI award) that need to write other rows in the same
 * commit; prefer awardTokens() when the award is the only write.
 */
export async function applyAward(
  session: mongoose.ClientSession,
  input: SessionMovementInput,
): Promise<LedgerResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Award amount must be a positive integer.');
  }

  const user = await UserModel.findOneAndUpdate(
    { _id: input.userId },
    { $inc: { tokenBalance: input.amount } },
    { new: true, session },
  );
  if (!user) {
    throw AppError.notFound('User not found.');
  }

  const [row] = await TokenTransactionModel.create(
    [
      {
        userId: user._id,
        type: 'EARN',
        source: input.source,
        amount: input.amount,
        unit: 'TOKEN',
        balanceAfter: user.tokenBalance,
        referenceId: input.referenceId ?? null,
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata ?? {},
      },
    ],
    { session },
  );

  return { balance: user.tokenBalance, transactionId: String(row._id), replayed: false };
}

/**
 * Debits tokens with the conditional update (balance >= amount) inside the
 * caller's transaction. A null match means the balance moved or was never
 * enough, so the caller aborts with INSUFFICIENT_TOKENS.
 */
export async function applyDebit(
  session: mongoose.ClientSession,
  input: SessionMovementInput,
): Promise<LedgerResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Debit amount must be a positive integer.');
  }

  const user = await UserModel.findOneAndUpdate(
    { _id: input.userId, tokenBalance: { $gte: input.amount } },
    { $inc: { tokenBalance: -input.amount } },
    { new: true, session },
  );
  if (!user) {
    throw new AppError('INSUFFICIENT_TOKENS', 'Balance is lower than the requested amount.');
  }

  const [row] = await TokenTransactionModel.create(
    [
      {
        userId: user._id,
        type: 'CONVERT',
        source: input.source,
        amount: -input.amount,
        unit: 'TOKEN',
        balanceAfter: user.tokenBalance,
        referenceId: input.referenceId ?? null,
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata ?? {},
      },
    ],
    { session },
  );

  return { balance: user.tokenBalance, transactionId: String(row._id), replayed: false };
}

/**
 * Inserts a WITHDRAW row. The row deliberately mixes units: unit ASSET and an
 * amount in asset minor units, while balanceAfter stays the unchanged token
 * balance. It exists for the audit trail, not to move tokens a second time.
 */
export async function recordWithdrawal(
  session: mongoose.ClientSession,
  input: {
    userId: string | mongoose.Types.ObjectId;
    amountMinor: number;
    asset: string;
    referenceId: string;
    idempotencyKey: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ balance: number; transactionId: string }> {
  const user = await UserModel.findById(input.userId).session(session);
  if (!user) {
    throw AppError.notFound('User not found.');
  }

  const [row] = await TokenTransactionModel.create(
    [
      {
        userId: user._id,
        type: 'WITHDRAW',
        source: 'SYSTEM',
        amount: input.amountMinor,
        unit: 'ASSET',
        asset: input.asset,
        balanceAfter: user.tokenBalance,
        referenceId: input.referenceId,
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata ?? {},
      },
    ],
    { session },
  );

  return { balance: user.tokenBalance, transactionId: String(row._id) };
}

/**
 * Credit tokens and write exactly one EARN row. Both the balance increment and
 * the ledger insert run inside one transaction, and the unique idempotency key
 * makes a retried award a no-op that returns the stored balance.
 */
export async function awardTokens(input: MovementInput): Promise<LedgerResult> {
  const replay = await existingMovement(input.idempotencyKey);
  if (replay) return replay;

  try {
    return await withTransaction((session) => applyAward(session, input));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const stored = await existingMovement(input.idempotencyKey);
      if (stored) return stored;
    }
    throw error;
  }
}

/** Debit tokens with the concurrency guard. Used by the conversion flow. */
export async function debitTokens(input: MovementInput): Promise<LedgerResult> {
  const replay = await existingMovement(input.idempotencyKey);
  if (replay) return replay;

  try {
    return await withTransaction((session) => applyDebit(session, input));
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const stored = await existingMovement(input.idempotencyKey);
      if (stored) return stored;
    }
    throw error;
  }
}
