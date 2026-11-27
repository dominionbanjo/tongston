import { Types, type FilterQuery } from 'mongoose';
import { ContractConversionModel, TokenTransactionModel, type TokenTransactionAttributes } from './model';
import type { AdminLedgerQuery, ConversionsQuery, HistoryQuery } from './schemas';

export type LedgerFilter = FilterQuery<TokenTransactionAttributes>;

export function historyFilter(userId: string, query: Pick<HistoryQuery, 'type' | 'from' | 'to'>): LedgerFilter {
  const filter: LedgerFilter = { userId: new Types.ObjectId(userId) };
  if (query.type) filter.type = query.type;
  if (query.from || query.to) {
    filter.createdAt = {
      ...(query.from ? { $gte: query.from } : {}),
      ...(query.to ? { $lte: query.to } : {}),
    };
  }
  return filter;
}

export async function findLedgerPage(
  filter: LedgerFilter,
  page: number,
  limit: number,
  populateUser = false,
): Promise<{ items: any[]; total: number }> {
  const skip = (page - 1) * limit;
  const query = TokenTransactionModel.find(filter)
    .sort({ createdAt: -1, _id: 1 })
    .skip(skip)
    .limit(limit);
  if (populateUser) {
    query.populate('userId', 'name email');
  }
  const [items, total] = await Promise.all([query.lean(), TokenTransactionModel.countDocuments(filter)]);
  return { items, total };
}

export async function adminLedgerFilter(query: Pick<AdminLedgerQuery, 'userId' | 'type'>): Promise<LedgerFilter> {
  const filter: LedgerFilter = {};
  if (query.userId) filter.userId = new Types.ObjectId(query.userId);
  if (query.type) filter.type = query.type;
  return filter;
}

export type LedgerSummary = {
  earned: number;
  converted: number;
  withdrawnRows: number;
};

/**
 * Lifetime totals from the ledger itself, never from the cached balance.
 * WITHDRAW rows are unit ASSET, so they are counted separately and never added
 * to the token sums.
 */
export async function ledgerSummary(userId: string): Promise<LedgerSummary> {
  const [row] = await TokenTransactionModel.aggregate<{
    earned: number;
    converted: number;
    withdrawnRows: number;
  }>([
    { $match: { userId: new Types.ObjectId(userId) } },
    {
      $group: {
        _id: null,
        earned: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$type', 'EARN'] }, { $eq: ['$unit', 'TOKEN'] }] }, '$amount', 0],
          },
        },
        converted: {
          $sum: {
            $cond: [{ $and: [{ $eq: ['$type', 'CONVERT'] }, { $eq: ['$unit', 'TOKEN'] }] }, { $multiply: ['$amount', -1] }, 0],
          },
        },
        withdrawnRows: {
          $sum: { $cond: [{ $eq: ['$type', 'WITHDRAW'] }, 1, 0] },
        },
      },
    },
  ]);

  return {
    earned: row?.earned ?? 0,
    converted: row?.converted ?? 0,
    withdrawnRows: row?.withdrawnRows ?? 0,
  };
}

export function conversionFilter(userId: string, query: Pick<ConversionsQuery, 'status' | 'toAsset'>) {
  const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
  if (query.status) filter.status = query.status;
  if (query.toAsset) filter.toAsset = query.toAsset;
  return filter;
}

export async function findConversionsPage(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ items: any[]; total: number }> {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ContractConversionModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit).lean(),
    ContractConversionModel.countDocuments(filter),
  ]);
  return { items, total };
}

export async function findConversionById(id: string): Promise<any | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return ContractConversionModel.findById(id).lean();
}

export async function findConversionByIdempotencyKey(key: string): Promise<any | null> {
  return ContractConversionModel.findOne({ idempotencyKey: key }).lean();
}

export async function findConversions(ids: string[]): Promise<any[]> {
  return ContractConversionModel.find({ _id: { $in: ids } }).lean();
}

export async function findPendingConversions(): Promise<any[]> {
  return ContractConversionModel.find({ status: 'PENDING' }).lean();
}
