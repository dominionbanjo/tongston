import { Types, type FilterQuery, type SortOrder } from 'mongoose';
import { AiRunModel } from '../ai/model';
import { ContentModel, type ContentAttributes } from './model';
import type { ListContentQuery } from './schemas';

export type ContentFilter = FilterQuery<ContentAttributes>;

/**
 * Builds the list filter: live items only, an optional exact tag, an optional
 * full text search, and nothing else. Soft deleted rows never leak into a list.
 */
export function buildContentFilter(query: Pick<ListContentQuery, 'q' | 'tag'>): ContentFilter {
  const filter: ContentFilter = { deletedAt: null };
  if (query.tag) {
    filter.tags = query.tag.toLowerCase();
  }
  if (query.q) {
    filter.$text = { $search: query.q };
  }
  return filter;
}

/** The raw id tiebreaker makes the order stable when two rows share a timestamp. */
export function buildSort(sort: ListContentQuery['sort']): Record<string, SortOrder> {
  const spec: Record<string, SortOrder> = {};
  switch (sort) {
    case 'createdAt':
      spec.createdAt = 1;
      break;
    case '-updatedAt':
      spec.updatedAt = -1;
      break;
    case 'updatedAt':
      spec.updatedAt = 1;
      break;
    case 'title':
      spec.title = 1;
      break;
    case '-title':
      spec.title = -1;
      break;
    case '-createdAt':
    default:
      spec.createdAt = -1;
  }
  spec._id = 1;
  return spec;
}

export async function findContentPage(
  filter: ContentFilter,
  options: { page: number; limit: number; sort: ListContentQuery['sort'] },
): Promise<{ items: any[]; total: number }> {
  const skip = (options.page - 1) * options.limit;
  const [items, total] = await Promise.all([
    ContentModel.find(filter)
      .sort(buildSort(options.sort))
      .skip(skip)
      .limit(options.limit)
      .populate('createdBy', 'name email')
      .lean(),
    ContentModel.countDocuments(filter),
  ]);
  return { items, total };
}

export async function findLiveContentById(id: string): Promise<any | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return ContentModel.findOne({ _id: id, deletedAt: null }).populate('createdBy', 'name email').lean();
}

export async function findLatestRun(contentId: string): Promise<any | null> {
  return AiRunModel.findOne({ contentId })
    .sort({ createdAt: -1, _id: 1 })
    .select('tone length provider model status output latencyMs tokensAwarded errorCode createdAt')
    .lean();
}

/**
 * One query for the latest run of each content item on a list page, so the
 * table can show a real status and latency instead of "No runs" for everything.
 */
export async function findLatestRuns(contentIds: string[]): Promise<Map<string, any>> {
  if (contentIds.length === 0) return new Map();
  const ids = contentIds.map((id) => new Types.ObjectId(id));
  const rows = await AiRunModel.aggregate([
    { $match: { contentId: { $in: ids } } },
    { $sort: { createdAt: -1, _id: 1 } },
    { $group: { _id: '$contentId', run: { $first: '$$ROOT' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.run]));
}

export async function insertContent(input: {
  title: string;
  body: string;
  tags: string[];
  createdBy: string;
}): Promise<any> {
  return ContentModel.create({
    title: input.title,
    body: input.body,
    tags: input.tags,
    createdBy: new Types.ObjectId(input.createdBy),
  });
}

export async function updateLiveContent(
  id: string,
  patch: Record<string, unknown>,
): Promise<any | null> {
  const update: Record<string, unknown> = { ...patch };
  return ContentModel.findOneAndUpdate({ _id: id, deletedAt: null }, update, {
    new: true,
    runValidators: true,
  })
    .populate('createdBy', 'name email')
    .lean();
}

export async function softDeleteContent(id: string): Promise<any | null> {
  return ContentModel.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { deletedAt: new Date() },
    { new: true },
  ).lean();
}
