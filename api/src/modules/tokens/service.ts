import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { assertOwnerOrAdmin } from '../../core/auth/ownership';
import type { AuthenticatedUser } from '../../core/auth/types';
import { env, exchangeRates } from '../../core/config';
import { AppError } from '../../core/errors';
import { buildPagination, type Pagination } from '../../core/http/respond';
import {
  displayAsset,
  formatMinorUnits,
  minorUnitsFromString,
  MOCK_ASSET_DECIMALS,
  tokensToMinorUnits,
  type MockAsset,
} from '../../core/money';import { isDuplicateKeyError, withTransaction } from '../../core/transaction';
import { scheduleConversionSettlement } from '../../jobs/settleConversion.job';
import { UserModel } from '../users/model';
import { applyDebit, recordWithdrawal } from './ledger.service';
import { ContractConversionModel, TokenTransactionModel } from './model';
import * as repo from './repo';
import type { AdminLedgerQuery, ConversionsQuery, ConvertInput, HistoryQuery, WithdrawInput } from './schemas';

export type ConversionDto = {
  id: string;
  conversionId: string;
  fromToken: string;
  toAsset: MockAsset;
  tokensSpent: number;
  amount: number;
  exchangeRate: number;
  convertedAmount: string;
  display: string;
  withdrawnAmount: string;
  remainingAmount: string;
  remainingDisplay: string;
  fullyWithdrawn: boolean;
  txHashMock: string;
  status: string;
  withdrawalTxHash: string | null;
  network: string | null;
  withdrawnAt: string | null;
  createdAt: string;
};

export type BalanceDto = {
  balance: number;
  lifetimeEarned: number;
  lifetimeConverted: number;
  withdrawalCount: number;
  rates: Record<MockAsset, number>;
  minimumConversion: number;
};

export type LedgerRowDto = {
  id: string;
  type: string;
  source: string;
  amount: number;
  unit: string;
  asset: string | null;
  balanceAfter: number;
  referenceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  user?: { id: string; name?: string; email?: string } | null;
};

export type ReconcileReport = {
  checkedAt: string;
  usersChecked: number;
  ok: boolean;
  drift: Array<{
    userId: string;
    email: string;
    name: string;
    cachedBalance: number;
    ledgerBalance: number;
    delta: number;
  }>;
};

function mockHash(): string {
  return `0x${crypto.randomBytes(32).toString('hex')}`;
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function conversionDto(doc: any): ConversionDto {
  const toAsset = doc.toAsset as MockAsset;
  const totalMinor = minorUnitsFromString(doc.convertedAmount, toAsset);
  const withdrawnMinor =
    doc.status === 'WITHDRAWN' && !doc.withdrawnMinor ? totalMinor : Number(doc.withdrawnMinor ?? 0);
  const remainingMinor = Math.max(0, totalMinor - withdrawnMinor);
  return {
    id: String(doc._id),
    conversionId: String(doc._id),
    fromToken: doc.fromToken ?? 'TWORLD',
    toAsset,
    tokensSpent: doc.tokensSpent,
    amount: doc.amount ?? doc.tokensSpent,
    exchangeRate: doc.exchangeRate,
    convertedAmount: doc.convertedAmount,
    display: displayAsset(totalMinor, toAsset),
    withdrawnAmount: formatMinorUnits(withdrawnMinor, toAsset),
    remainingAmount: formatMinorUnits(remainingMinor, toAsset),
    remainingDisplay: displayAsset(remainingMinor, toAsset),
    fullyWithdrawn: remainingMinor <= 0 || doc.status === 'WITHDRAWN',
    txHashMock: doc.txHashMock,
    status: doc.status,
    withdrawalTxHash: doc.withdrawalTxHash ?? null,
    network: doc.network ?? null,
    withdrawnAt: doc.withdrawnAt ? new Date(doc.withdrawnAt).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

function ledgerRowDto(doc: any): LedgerRowDto {
  const user = doc.userId && typeof doc.userId === 'object' && 'email' in doc.userId ? doc.userId : null;
  return {
    id: String(doc._id),
    type: doc.type,
    source: doc.source,
    amount: doc.amount,
    unit: doc.unit ?? 'TOKEN',
    asset: doc.asset ?? null,
    balanceAfter: doc.balanceAfter,
    referenceId: doc.referenceId ?? null,
    metadata: doc.metadata ?? {},
    createdAt: new Date(doc.createdAt).toISOString(),
    ...(user
      ? { user: { id: String(user._id), name: user.name, email: user.email } }
      : {}),
  };
}

async function currentBalance(userId: string): Promise<number> {
  const user = await UserModel.findById(userId).select('tokenBalance').lean();
  return user?.tokenBalance ?? 0;
}

export async function getBalance(userId: string): Promise<BalanceDto> {
  const [balance, summary] = await Promise.all([currentBalance(userId), repo.ledgerSummary(userId)]);
  return {
    balance,
    lifetimeEarned: summary.earned,
    lifetimeConverted: summary.converted,
    withdrawalCount: summary.withdrawnRows,
    rates: exchangeRates,
    minimumConversion: env.MIN_CONVERSION_TOKENS,
  };
}

export async function listHistory(
  user: AuthenticatedUser,
  query: HistoryQuery,
): Promise<{ items: LedgerRowDto[]; pagination: Pagination }> {
  const filter = repo.historyFilter(user.id, query);
  const { items, total } = await repo.findLedgerPage(filter, query.page, query.limit);
  return {
    items: items.map(ledgerRowDto),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function listConversions(
  user: AuthenticatedUser,
  query: ConversionsQuery,
  ownerId?: string,
): Promise<{ items: ConversionDto[]; pagination: Pagination }> {
  const targetId = ownerId ?? user.id;
  assertOwnerOrAdmin(user, targetId);
  const filter = repo.conversionFilter(targetId, query);
  const { items, total } = await repo.findConversionsPage(filter, query.page, query.limit);
  return {
    items: items.map(conversionDto),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function convert(
  user: AuthenticatedUser,
  input: ConvertInput,
  idempotencyHeader?: string,
): Promise<ConversionDto & { tokenBalance: number; replayed: boolean }> {
  if (input.amount < env.MIN_CONVERSION_TOKENS) {
    throw new AppError(
      'BELOW_MIN_CONVERSION',
      `The minimum conversion is ${env.MIN_CONVERSION_TOKENS} tokens.`,
      [{ path: 'amount', message: `Convert at least ${env.MIN_CONVERSION_TOKENS} tokens.` }],
    );
  }

  const asset = input.toAsset as MockAsset;
  const rate = exchangeRates[asset];
  const minorUnits = tokensToMinorUnits(input.amount, asset, rate);
  if (minorUnits <= 0) {
    throw new AppError('BELOW_MIN_CONVERSION', 'The amount rounds to zero units of the asset.', [
      { path: 'amount', message: 'Increase the amount so the converted value is at least one minor unit.' },
    ]);
  }

  const convertedAmount = formatMinorUnits(minorUnits, asset);
  const idempotencyKey = idempotencyHeader?.trim()
    ? `convert:${idempotencyHeader.trim()}`
    : `convert:${crypto.randomUUID()}`;

  if (idempotencyHeader?.trim()) {
    const replay = await repo.findConversionByIdempotencyKey(idempotencyKey);
    if (replay) {
      return {
        ...conversionDto(replay),
        tokenBalance: await currentBalance(user.id),
        replayed: true,
      };
    }
  }

  const conversionId = new Types.ObjectId();
  const txHashMock = mockHash();

  try {
    await withTransaction(async (session) => {
      await applyDebit(session, {
        userId: user.id,
        amount: input.amount,
        source: 'SYSTEM',
        referenceId: String(conversionId),
        idempotencyKey,
        metadata: { toAsset: asset, exchangeRate: rate, convertedAmount, txHashMock },
      });

      await ContractConversionModel.create(
        [
          {
            _id: conversionId,
            userId: new Types.ObjectId(user.id),
            fromToken: 'TWORLD',
            toAsset: asset,
            tokensSpent: input.amount,
            amount: input.amount,
            exchangeRate: rate,
            convertedAmount,
            txHashMock,
            status: 'PENDING',
            idempotencyKey,
          },
        ],
        { session },
      );
    });
  } catch (error) {
    if (isDuplicateKeyError(error) && idempotencyHeader?.trim()) {
      const replay = await repo.findConversionByIdempotencyKey(idempotencyKey);
      if (replay) {
        return { ...conversionDto(replay), tokenBalance: await currentBalance(user.id), replayed: true };
      }
    }
    throw error;
  }

  scheduleConversionSettlement(String(conversionId));

  const stored = await repo.findConversionById(String(conversionId));
  if (!stored) {
    throw new AppError('INTERNAL_ERROR', 'The conversion was written but could not be read back.');
  }

  return {
    ...conversionDto(stored),
    tokenBalance: await currentBalance(user.id),
    replayed: false,
  };
}

function alreadyWithdrawn(doc: any): AppError {
  const details = [
    { path: 'status', message: 'This conversion was already withdrawn.' },
    { path: 'withdrawalTxHash', message: String(doc.withdrawalTxHash ?? '') },
    { path: 'network', message: String(doc.network ?? '') },
  ];
  return new AppError(
    'ALREADY_WITHDRAWN',
    `This conversion was already withdrawn. Original hash: ${doc.withdrawalTxHash}.`,
    details,
  );
}

function parseWithdrawAmount(
  raw: string | undefined,
  asset: MockAsset,
  totalMinor: number,
  withdrawnMinor: number,
): { requestedMinor: number; remainingMinor: number } {
  const available = totalMinor - withdrawnMinor;
  if (!raw) {
    return { requestedMinor: available, remainingMinor: 0 };
  }

  const decimals = MOCK_ASSET_DECIMALS[asset];
  const fraction = raw.includes('.') ? raw.split('.')[1] ?? '' : '';
  if (fraction.length > decimals) {
    throw new AppError('VALIDATION_ERROR', `Use at most ${decimals} decimal places for ${asset}.`, [
      { path: 'amount', message: `${asset} supports ${decimals} decimal places.` },
    ]);
  }

  const requestedMinor = minorUnitsFromString(raw, asset);
  if (requestedMinor <= 0) {
    throw new AppError('VALIDATION_ERROR', 'Enter an amount greater than zero.', [
      { path: 'amount', message: 'The withdrawal amount must be greater than zero.' },
    ]);
  }
  if (requestedMinor > available) {
    throw new AppError('VALIDATION_ERROR', 'The withdrawal amount is higher than the remaining balance.', [
      {
        path: 'amount',
        message: `At most ${displayAsset(available, asset)} can be withdrawn from this conversion.`,
      },
    ]);
  }

  return { requestedMinor, remainingMinor: available - requestedMinor };
}

export async function withdraw(
  user: AuthenticatedUser,
  input: WithdrawInput,
): Promise<{
  status: 'SUCCESS';
  network: string;
  txHashMock: string;
  conversionId: string;
  withdrawnAt: string;
  amount: string;
  display: string;
  remainingAmount: string;
  fullyWithdrawn: boolean;
}> {
  const conversion = await repo.findConversionById(input.conversionId);
  if (!conversion) {
    throw AppError.notFound('Conversion not found.');
  }
  assertOwnerOrAdmin(user, conversion.userId, 'You can only withdraw your own conversions.');

  const asset = conversion.toAsset as MockAsset;
  const totalMinor = minorUnitsFromString(conversion.convertedAmount, asset);
  const withdrawnMinor = Number(conversion.withdrawnMinor ?? 0);
  const availableMinor = totalMinor - withdrawnMinor;

  if (conversion.status === 'WITHDRAWN' || availableMinor <= 0) {
    throw alreadyWithdrawn(conversion);
  }
  if (conversion.status !== 'CONFIRMED') {
    throw new AppError(
      'CONVERSION_NOT_SETTLED',
      'This conversion is not confirmed yet. Wait for settlement and retry.',
      [{ path: 'status', message: `Current status is ${conversion.status}.` }],
    );
  }

  const { requestedMinor, remainingMinor } = parseWithdrawAmount(
    input.amount,
    asset,
    totalMinor,
    withdrawnMinor,
  );
  const nextWithdrawnMinor = withdrawnMinor + requestedMinor;
  const fullyWithdrawn = nextWithdrawnMinor >= totalMinor;
  const withdrawalTxHash = mockHash();
  const network = titleCase(input.network);
  const withdrawnAt = new Date();

  try {
    await withTransaction(async (session) => {
      const filter: Record<string, unknown> = {
        _id: conversion._id,
        status: 'CONFIRMED',
        $or: [
          { withdrawnMinor: withdrawnMinor },
          ...(withdrawnMinor === 0 ? [{ withdrawnMinor: { $exists: false } }] : []),
        ],
      };
      const claimed = await ContractConversionModel.findOneAndUpdate(
        filter,
        {
          $inc: { withdrawnMinor: requestedMinor },
          $set: {
            status: fullyWithdrawn ? 'WITHDRAWN' : 'CONFIRMED',
            withdrawalTxHash,
            network,
            withdrawnAt,
          },
        },
        { new: true, session },
      );
      if (!claimed) {
        const current = await repo.findConversionById(String(conversion._id));
        const currentAvailable = current
          ? minorUnitsFromString(current.convertedAmount, asset) - Number(current.withdrawnMinor ?? 0)
          : 0;
        if (current && (current.status === 'WITHDRAWN' || currentAvailable <= 0)) {
          throw alreadyWithdrawn(current);
        }
        throw new AppError('CONFLICT', 'The conversion changed while withdrawing. Retry with the remaining amount.');
      }

      await recordWithdrawal(session, {
        userId: conversion.userId,
        amountMinor: requestedMinor,
        asset,
        referenceId: String(conversion._id),
        idempotencyKey: `withdraw:${String(conversion._id)}:${withdrawalTxHash}`,
        metadata: {
          toAsset: asset,
          display: displayAsset(requestedMinor, asset),
          remainingDisplay: displayAsset(remainingMinor, asset),
          fullyWithdrawn,
          network,
          withdrawalTxHash,
        },
      });
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const current = await repo.findConversionById(String(conversion._id));
      if (current?.withdrawalTxHash) throw alreadyWithdrawn(current);
    }
    throw error;
  }

  return {
    status: 'SUCCESS',
    network,
    txHashMock: withdrawalTxHash,
    conversionId: String(conversion._id),
    withdrawnAt: withdrawnAt.toISOString(),
    amount: displayAsset(requestedMinor, asset),
    display: displayAsset(requestedMinor, asset),
    remainingAmount: displayAsset(remainingMinor, asset),
    fullyWithdrawn,
  };
}

export async function adminLedger(
  query: AdminLedgerQuery,
): Promise<{ items: LedgerRowDto[]; pagination: Pagination }> {
  const filter = await repo.adminLedgerFilter(query);
  const { items, total } = await repo.findLedgerPage(filter, query.page, query.limit, true);
  return {
    items: items.map(ledgerRowDto),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Recomputes every cached balance from the ledger. It reports drift and never
 * repairs it: a balance changed by a script should be visible, not hidden.
 */
export async function reconcile(): Promise<ReconcileReport> {
  const users = await UserModel.find().select('email name tokenBalance').lean();
  const totals = await TokenTransactionModel.aggregate<{ _id: Types.ObjectId; total: number }>([
    { $match: { unit: 'TOKEN' } },
    { $group: { _id: '$userId', total: { $sum: '$amount' } } },
  ]);
  const ledgerByUser = new Map(totals.map((row) => [String(row._id), row.total]));

  const drift = users
    .map((user) => {
      const cachedBalance = user.tokenBalance ?? 0;
      const ledgerBalance = ledgerByUser.get(String(user._id)) ?? 0;
      return {
        userId: String(user._id),
        email: user.email,
        name: user.name,
        cachedBalance,
        ledgerBalance,
        delta: cachedBalance - ledgerBalance,
      };
    })
    .filter((row) => row.delta !== 0);

  return {
    checkedAt: new Date().toISOString(),
    usersChecked: users.length,
    ok: drift.length === 0,
    drift,
  };
}
