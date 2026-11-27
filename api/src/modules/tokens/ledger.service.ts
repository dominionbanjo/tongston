import mongoose from 'mongoose';
import { AppError } from '../../core/errors';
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

function duplicateKey(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && (error as { code?: number }).code === 11000);
}

async function existingMovement(idempotencyKey: string): Promise<LedgerResult | null> {
  const row = await TokenTransactionModel.findOne({ idempotencyKey }).lean();
  if (!row) return null;
  return { balance: row.balanceAfter, transactionId: String(row._id), replayed: true };
}

/**
 * Credit tokens and write exactly one EARN row. Both the balance increment and
 * the ledger insert run inside one transaction, and the unique idempotency key
 * makes a retried award a no-op that returns the stored balance.
 */
export async function awardTokens(input: MovementInput): Promise<LedgerResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Award amount must be a positive integer.');
  }

  const replay = await existingMovement(input.idempotencyKey);
  if (replay) return replay;

  const session = await mongoose.startSession();
  let result: LedgerResult | null = null;
  try {
    await session.withTransaction(async () => {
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
      result = { balance: user.tokenBalance, transactionId: String(row._id), replayed: false };
    });
  } catch (error) {
    if (duplicateKey(error)) {
      const stored = await existingMovement(input.idempotencyKey);
      if (stored) return stored;
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!result) {
    throw new AppError('INTERNAL_ERROR', 'The token award did not commit.');
  }
  return result;
}

/**
 * Debit tokens with a conditional update (balance >= amount) inside a
 * transaction. Two parallel requests for the full balance cannot both match,
 * which is the concurrency guard the conversion flow depends on.
 */
export async function debitTokens(input: MovementInput): Promise<LedgerResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Debit amount must be a positive integer.');
  }

  const replay = await existingMovement(input.idempotencyKey);
  if (replay) return replay;

  const session = await mongoose.startSession();
  let result: LedgerResult | null = null;
  try {
    await session.withTransaction(async () => {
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
      result = { balance: user.tokenBalance, transactionId: String(row._id), replayed: false };
    });
  } catch (error) {
    if (duplicateKey(error)) {
      const stored = await existingMovement(input.idempotencyKey);
      if (stored) return stored;
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!result) {
    throw new AppError('INTERNAL_ERROR', 'The token debit did not commit.');
  }
  return result;
}
