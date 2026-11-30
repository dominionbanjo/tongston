import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { assertOwnerOrAdmin } from '../../core/auth/ownership';
import type { AuthenticatedUser } from '../../core/auth/types';
import { env } from '../../core/config';
import { AppError } from '../../core/errors';
import { buildPagination, type Pagination } from '../../core/http/respond';
import { logger } from '../../core/logger';
import { ContentModel } from '../content/model';
import { MediaAssetModel } from './model';
import { getStorageStack } from './providers';
import * as repo from './repo';
import type { ListMediaQuery } from './schemas';

export const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

const EXTENSION_FALLBACK: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'text/markdown': 'md',
};

export type MediaAssetDto = {
  id: string;
  ownerId: string;
  contentId: string | null;
  provider: string;
  publicId: string;
  url: string;
  mime: string;
  bytes: number;
  checksumSha256: string;
  status: string;
  promotedAt: string | null;
  purgeAfter: string | null;
  sourceProvider: string | null;
  sourcePublicId: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
};

function safeFilename(originalName: string, mime: string): string {
  const cleaned = (originalName || 'upload')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(-120);
  if (!cleaned || cleaned === '.') {
    return `upload.${EXTENSION_FALLBACK[mime] ?? 'bin'}`;
  }
  return cleaned.includes('.') ? cleaned : `${cleaned}.${EXTENSION_FALLBACK[mime] ?? 'bin'}`;
}

function assetDto(doc: any): MediaAssetDto {
  return {
    id: String(doc._id),
    ownerId: String(doc.ownerId),
    contentId: doc.contentId ? String(doc.contentId) : null,
    provider: doc.provider,
    publicId: doc.publicId,
    url: doc.url,
    mime: doc.mime,
    bytes: doc.bytes,
    checksumSha256: doc.checksumSha256,
    status: doc.status,
    promotedAt: doc.promotedAt ? new Date(doc.promotedAt).toISOString() : null,
    purgeAfter: doc.purgeAfter ? new Date(doc.purgeAfter).toISOString() : null,
    sourceProvider: doc.sourceProvider ?? null,
    sourcePublicId: doc.sourcePublicId ?? null,
    errorCode: doc.errorCode ?? null,
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function upload(
  user: AuthenticatedUser,
  file: { buffer: Buffer; mimetype: string; originalname: string; size: number },
  contentId?: string,
): Promise<MediaAssetDto> {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      `Files of type ${file.mimetype || 'unknown'} are not allowed.`,
      [{ path: 'file', message: 'Upload a PNG, JPEG, WebP, GIF, PDF or plain text file.' }],
    );
  }
  if (file.size <= 0) {
    throw new AppError('VALIDATION_ERROR', 'The uploaded file is empty.', [
      { path: 'file', message: 'Choose a non-empty file.' },
    ]);
  }
  if (file.size > env.MEDIA_MAX_BYTES) {
    throw new AppError('MEDIA_TOO_LARGE', `Files must be at most ${env.MEDIA_MAX_BYTES} bytes.`);
  }

  if (contentId) {
    const content = await ContentModel.exists({ _id: contentId, deletedAt: null });
    if (!content) {
      throw AppError.notFound('Content item not found.');
    }
  }

  const stack = getStorageStack();
  const assetId = new Types.ObjectId();
  const filename = safeFilename(file.originalname, file.mimetype);
  const key = `short-term/${user.id}/${String(assetId)}/${filename}`;
  const checksumSha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');

  const stored = await stack.shortTerm.upload({
    key,
    buffer: file.buffer,
    mime: file.mimetype,
    filename,
  });

  const asset = await MediaAssetModel.create({
    _id: assetId,
    ownerId: new Types.ObjectId(user.id),
    contentId: contentId ? new Types.ObjectId(contentId) : null,
    provider: stored.provider,
    publicId: stored.key,
    url: stored.url,
    mime: file.mimetype,
    bytes: stored.bytes,
    checksumSha256,
    status: 'SHORT_TERM',
    sourceProvider: stored.provider,
    sourcePublicId: stored.key,
  });

  return assetDto(asset.toObject());
}

export async function getAsset(user: AuthenticatedUser, id: string): Promise<MediaAssetDto> {
  const asset = await repo.findMediaById(id);
  if (!asset) {
    throw AppError.notFound('Media asset not found.');
  }
  assertOwnerOrAdmin(user, asset.ownerId, 'You can only read media you own.');
  return assetDto(asset);
}

export async function listAssets(
  user: AuthenticatedUser,
  query: ListMediaQuery,
): Promise<{ items: MediaAssetDto[]; pagination: Pagination }> {
  if (query.ownerId && user.role !== 'admin' && query.ownerId !== user.id) {
    throw AppError.forbidden('You can only read your own media.');
  }
  const ownerId = user.role === 'admin' ? query.ownerId : user.id;
  const filter = repo.mediaFilter({ status: query.status, contentId: query.contentId, ownerId });
  const { items, total } = await repo.findMediaPage(filter, query.page, query.limit);
  return {
    items: items.map(assetDto),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

/**
 * Copies the short term object to long term storage, hashing the bytes it
 * actually read. A mismatch fails the asset with CHECKSUM_MISMATCH instead of
 * pointing the record at bytes nobody verified.
 */
export async function runPromotion(assetId: string): Promise<MediaAssetDto> {
  const stack = getStorageStack();
  const asset = await repo.findMediaById(assetId);
  if (!asset) {
    throw AppError.notFound('Media asset not found.');
  }
  if (asset.status === 'LONG_TERM') {
    return assetDto(asset);
  }

  const sourceKey = asset.sourcePublicId ?? asset.publicId;
  const filename = String(sourceKey).split('/').pop() || 'upload.bin';
  const targetKey = `media/${String(asset.ownerId)}/${String(asset._id)}/${filename}`;

  try {
    const bytes = await stack.shortTerm.read(sourceKey);
    const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
    if (checksum !== asset.checksumSha256) {
      await MediaAssetModel.updateOne(
        { _id: asset._id },
        { $set: { status: 'FAILED', errorCode: 'CHECKSUM_MISMATCH' } },
      );
      throw new AppError(
        'CHECKSUM_MISMATCH',
        'The copied bytes do not match the checksum recorded at upload.',
        [
          { path: 'checksumSha256', message: `Stored ${asset.checksumSha256}, read ${checksum}.` },
        ],
      );
    }

    const stored = await stack.longTerm.upload({
      key: targetKey,
      buffer: bytes,
      mime: asset.mime,
      filename,
    });

    const purgeAfter = env.MEDIA_PURGE_SOURCE
      ? new Date()
      : new Date(Date.now() + env.MEDIA_PURGE_AFTER_DAYS * 24 * 60 * 60 * 1000);

    const updated = await MediaAssetModel.findByIdAndUpdate(
      asset._id,
      {
        $set: {
          provider: stored.provider,
          publicId: stored.key,
          url: stored.url,
          status: 'LONG_TERM',
          promotedAt: new Date(),
          purgeAfter,
          errorCode: null,
        },
      },
      { new: true },
    ).lean();

    if (env.MEDIA_PURGE_SOURCE) {
      await stack.shortTerm.remove(sourceKey).catch((error) => {
        logger.warn({ err: error, assetId }, 'source purge after promote failed');
      });
    }

    if (!updated) {
      throw new AppError('INTERNAL_ERROR', 'The promoted asset could not be read back.');
    }
    return assetDto(updated);
  } catch (error) {
    if (!(error instanceof AppError && error.code === 'CHECKSUM_MISMATCH')) {
      await MediaAssetModel.updateOne(
        { _id: asset._id, status: 'PROMOTING' },
        { $set: { status: 'FAILED', errorCode: 'PROMOTE_FAILED' } },
      ).catch(() => undefined);
    }
    throw error;
  }
}

export type PromoteResult = {
  asset: MediaAssetDto;
  completed: boolean;
  statusCode: 200 | 202;
};

export async function promote(_user: AuthenticatedUser, id: string): Promise<PromoteResult> {
  const stack = getStorageStack();
  const asset = await repo.findMediaById(id);
  if (!asset) {
    throw AppError.notFound('Media asset not found.');
  }

  if (asset.status === 'LONG_TERM') {
    return { asset: assetDto(asset), completed: true, statusCode: 200 };
  }
  if (asset.status === 'PROMOTING') {
    return { asset: assetDto(asset), completed: false, statusCode: 202 };
  }

  // Conditional claim: two promotes cannot both copy the same object.
  const claimed = await MediaAssetModel.findOneAndUpdate(
    { _id: asset._id, status: { $in: ['SHORT_TERM', 'FAILED'] } },
    { $set: { status: 'PROMOTING', errorCode: null } },
    { new: true },
  ).lean();

  if (!claimed) {
    const current = await repo.findMediaById(id);
    if (current?.status === 'LONG_TERM') {
      return { asset: assetDto(current), completed: true, statusCode: 200 };
    }
    throw new AppError('CONFLICT', 'This asset is already being promoted.');
  }

  if (stack.syncPromotion) {
    const promoted = await runPromotion(id);
    return { asset: promoted, completed: true, statusCode: 200 };
  }

  // Real providers can take longer than a request should wait: return 202 and
  // let the job finish, which is what the UI polls for.
  setImmediate(() => {
    runPromotion(id).catch((error) => logger.error({ err: error, assetId: id }, 'promote job failed'));
  });
  return { asset: assetDto(claimed), completed: false, statusCode: 202 };
}

/** Deletes short term copies whose retention date has passed. Safe to run twice. */
export async function purgeExpiredMedia(now = new Date()): Promise<number> {
  const stack = getStorageStack();
  const expired = await MediaAssetModel.find({
    status: 'LONG_TERM',
    purgeAfter: { $lte: now },
    sourcePublicId: { $ne: null },
  }).lean();

  let purged = 0;
  for (const asset of expired) {
    const provider = asset.sourceProvider === 'CLOUDINARY' ? stack.shortTerm : stack.longTerm;
    try {
      if (asset.sourcePublicId) {
        await provider.remove(asset.sourcePublicId);
      }
      await MediaAssetModel.updateOne(
        { _id: asset._id },
        { $set: { sourcePublicId: null, purgeAfter: null } },
      );
      purged += 1;
    } catch (error) {
      logger.warn({ err: error, assetId: String(asset._id) }, 'media retention purge failed');
    }
  }
  return purged;
}
