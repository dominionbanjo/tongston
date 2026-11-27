import { Types, type FilterQuery } from 'mongoose';
import { MediaAssetModel } from './model';

export async function findMediaById(id: string): Promise<any | null> {
  if (!Types.ObjectId.isValid(id)) return null;
  return MediaAssetModel.findById(id).lean();
}

export function mediaFilter(query: {
  status?: string;
  contentId?: string;
  ownerId?: string;
}): FilterQuery<any> {
  const filter: FilterQuery<any> = {};
  if (query.status) filter.status = query.status;
  if (query.contentId) filter.contentId = new Types.ObjectId(query.contentId);
  if (query.ownerId) filter.ownerId = new Types.ObjectId(query.ownerId);
  return filter;
}

export async function findMediaPage(
  filter: FilterQuery<any>,
  page: number,
  limit: number,
): Promise<{ items: any[]; total: number }> {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    MediaAssetModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip(skip).limit(limit).lean(),
    MediaAssetModel.countDocuments(filter),
  ]);
  return { items, total };
}
