import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const normalizeTags = (tags: string[]): string[] => {
  const seen = new Set<string>();
  for (const tag of tags) {
    const clean = tag.trim().toLowerCase();
    if (clean) seen.add(clean);
  }
  return [...seen];
};

const contentSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [160, 'Title must be at most 160 characters.'],
    },
    body: {
      type: String,
      required: [true, 'Body is required.'],
      maxlength: [50_000, 'Body must be at most 50000 characters.'],
    },
    tags: {
      type: [String],
      default: [],
      set: normalizeTags,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'content_items' },
);

// Full text search over title and body, with the title weighted higher.
contentSchema.index({ title: 'text', body: 'text' }, { name: 'content_text_search', weights: { title: 5, body: 1 } });
contentSchema.index({ tags: 1, createdAt: -1 }, { name: 'content_tags_created' });
contentSchema.index({ createdBy: 1, createdAt: -1 }, { name: 'content_author_created' });
contentSchema.index(
  { deletedAt: 1 },
  { name: 'content_live_only', partialFilterExpression: { deletedAt: null } },
);

export type ContentAttributes = InferSchemaType<typeof contentSchema>;
export type ContentDocument = HydratedDocument<ContentAttributes>;

export const ContentModel = model('ContentItem', contentSchema);
