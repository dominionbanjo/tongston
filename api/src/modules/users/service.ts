import crypto from 'node:crypto';
import { Types, type FilterQuery } from 'mongoose';
import type { AuthenticatedUser } from '../../core/auth/types';
import { AppError } from '../../core/errors';
import { buildPagination, type Pagination } from '../../core/http/respond';
import { awardTokens } from '../tokens/ledger.service';
import { UserModel, type UserAttributes } from './model';
import type { GrantTokensInput, ListUsersQuery } from './schemas';

export type UserRow = {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  tokenBalance: number;
  createdAt: string;
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toRow(doc: any): UserRow {
  return {
    id: String(doc._id),
    email: doc.email,
    name: doc.name,
    role: doc.role,
    tokenBalance: doc.tokenBalance ?? 0,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

export async function listUsers(
  query: ListUsersQuery,
): Promise<{ items: UserRow[]; pagination: Pagination }> {
  const filter: FilterQuery<UserAttributes> = {};
  if (query.role) filter.role = query.role;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ email: rx }, { name: rx }];
  }

  const skip = (query.page - 1) * query.limit;
  const [items, total] = await Promise.all([
    UserModel.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .skip(skip)
      .limit(query.limit)
      .select('email name role tokenBalance createdAt')
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return {
    items: items.map(toRow),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getUser(userId: string): Promise<UserRow> {
  if (!Types.ObjectId.isValid(userId)) {
    throw AppError.notFound('User not found.');
  }
  const user = await UserModel.findById(userId).select('email name role tokenBalance createdAt').lean();
  if (!user) {
    throw AppError.notFound('User not found.');
  }
  return toRow(user);
}

export async function grantTokens(
  actor: AuthenticatedUser,
  targetUserId: string,
  input: GrantTokensInput,
  idempotencyKeyHeader?: string,
): Promise<{ user: UserRow; balance: number; transactionId: string; replayed: boolean }> {
  if (!Types.ObjectId.isValid(targetUserId)) {
    throw AppError.notFound('User not found.');
  }

  const target = await UserModel.exists({ _id: targetUserId });
  if (!target) {
    throw AppError.notFound('User not found.');
  }

  // An explicit header wins so an admin client can make its own retries safe.
  const idempotencyKey = idempotencyKeyHeader?.trim()
    ? `manual:${idempotencyKeyHeader.trim()}`
    : `manual:${crypto.randomUUID()}`;

  const movement = await awardTokens({
    userId: targetUserId,
    amount: input.amount,
    source: 'MANUAL',
    referenceId: null,
    idempotencyKey,
    metadata: { reason: input.note ?? 'Manual admin grant', grantedBy: actor.id },
  });

  const user = await getUser(targetUserId);
  return {
    user,
    balance: movement.balance,
    transactionId: movement.transactionId,
    replayed: movement.replayed,
  };
}
