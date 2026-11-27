import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const AI_RUN_STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FALLBACK', 'TIMEOUT', 'FAILED'] as const;
export const AI_TONES = ['neutral', 'formal', 'casual', 'persuasive'] as const;
export const AI_LENGTHS = ['short', 'medium', 'long'] as const;

const aiRunSchema = new Schema(
  {
    contentId: { type: Schema.Types.ObjectId, ref: 'ContentItem', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    promptVersion: { type: String, required: true, default: 'summarize.v1' },
    tone: { type: String, enum: AI_TONES, default: 'neutral' },
    length: { type: String, enum: AI_LENGTHS, default: 'short' },
    provider: { type: String, default: 'mock' },
    model: { type: String, default: null },
    status: { type: String, enum: AI_RUN_STATUSES, default: 'QUEUED' },
    output: { type: String, default: null },
    latencyMs: { type: Number, default: 0, min: 0 },
    tokensAwarded: { type: Number, default: 0, min: 0 },
    awardedAt: { type: Date, default: null },
    errorCode: { type: String, default: null },
  },
  { timestamps: true, collection: 'ai_runs' },
);

aiRunSchema.index({ userId: 1, createdAt: -1 }, { name: 'runs_user_created' });
aiRunSchema.index({ contentId: 1, createdAt: -1 }, { name: 'runs_content_created' });
aiRunSchema.index({ status: 1, createdAt: -1 }, { name: 'runs_status_created' });

export type AiRunAttributes = InferSchemaType<typeof aiRunSchema>;
export type AiRunDocument = HydratedDocument<AiRunAttributes>;

export const AiRunModel = model('AiRun', aiRunSchema);
