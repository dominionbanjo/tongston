import { Types, type FilterQuery } from 'mongoose';
import { ContentModel } from '../content/model';
import { UserModel } from '../users/model';
import { AiRunModel } from './model';

export async function findLiveContent(id: string): Promise<any | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return ContentModel.findOne({ _id: id, deletedAt: null }).lean();
}

export async function findUserBalance(userId: string): Promise<number> {
  const user = await UserModel.findById(userId).select('tokenBalance').lean();
  return user?.tokenBalance ?? 0;
}

export async function countRunsSince(userId: string, since: Date): Promise<number> {
  return AiRunModel.countDocuments({ userId: new Types.ObjectId(userId), createdAt: { $gte: since } });
}

export async function createRun(input: {
  contentId: string;
  userId: string;
  promptVersion: string;
  tone: string;
  length: string;
  provider: string;
}): Promise<any> {
  return AiRunModel.create({
    contentId: new Types.ObjectId(input.contentId),
    userId: new Types.ObjectId(input.userId),
    promptVersion: input.promptVersion,
    tone: input.tone,
    length: input.length,
    provider: input.provider,
    status: 'QUEUED',
  });
}

export async function setRunStatus(runId: string, status: string): Promise<void> {
  await AiRunModel.updateOne({ _id: runId }, { $set: { status } });
}

export async function finishRun(runId: string, patch: Record<string, unknown>): Promise<void> {
  await AiRunModel.updateOne({ _id: runId }, { $set: patch });
}

export async function markAwarded(runId: string, tokensAwarded: number): Promise<void> {
  await AiRunModel.updateOne(
    { _id: runId },
    { $set: { tokensAwarded, awardedAt: new Date() } },
  );
}

export async function findRunById(id: string): Promise<any | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return AiRunModel.findById(id).lean();
}

export function runFilter(query: { status?: string; contentId?: string; userId?: string }): FilterQuery<any> {
  const filter: FilterQuery<any> = {};
  if (query.status) filter.status = query.status;
  if (query.contentId) filter.contentId = new Types.ObjectId(query.contentId);
  if (query.userId) filter.userId = new Types.ObjectId(query.userId);
  return filter;
}

export async function findRunPage(
  filter: FilterQuery<any>,
  page: number,
  limit: number,
): Promise<{ items: any[]; total: number }> {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AiRunModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit).lean(),
    AiRunModel.countDocuments(filter),
  ]);
  return { items, total };
}

/**
 * Successful runs whose award never landed. The 30 second floor avoids racing a
 * request that is about to award its own run in the same second.
 */
export async function findRunsNeedingAward(limit: number, olderThan: Date): Promise<any[]> {
  return AiRunModel.find({
    status: 'SUCCEEDED',
    tokensAwarded: 0,
    awardedAt: null,
    createdAt: { $lt: olderThan },
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
}
