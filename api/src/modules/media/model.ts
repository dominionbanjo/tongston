import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const MEDIA_PROVIDERS = ['CLOUDINARY', 'S3', 'MOCK_S3'] as const;
export const MEDIA_STATUSES = ['SHORT_TERM', 'PROMOTING', 'LONG_TERM', 'FAILED'] as const;

const mediaAssetSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'ContentItem', default: null },
    provider: { type: String, enum: MEDIA_PROVIDERS, required: true },
    publicId: { type: String, required: true },
    url: { type: String, required: true },
    mime: { type: String, required: true },
    bytes: { type: Number, required: true, min: 0 },
    checksumSha256: { type: String, required: true },
    status: { type: String, enum: MEDIA_STATUSES, default: 'SHORT_TERM' },
    promotedAt: { type: Date, default: null },
    purgeAfter: { type: Date, default: null },
    sourceProvider: { type: String, enum: MEDIA_PROVIDERS, default: null },
    sourcePublicId: { type: String, default: null },
    errorCode: { type: String, default: null },
  },
  { timestamps: true, collection: 'media_assets' },
);

mediaAssetSchema.index({ ownerId: 1, createdAt: -1 }, { name: 'media_owner_created' });
mediaAssetSchema.index({ status: 1, purgeAfter: 1 }, { name: 'media_status_purge' });

export type MediaAssetAttributes = InferSchemaType<typeof mediaAssetSchema>;
export type MediaAssetDocument = HydratedDocument<MediaAssetAttributes>;

export const MediaAssetModel = model('MediaAsset', mediaAssetSchema);
