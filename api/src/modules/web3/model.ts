import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

const web3NonceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    nonce: { type: String, required: true, unique: true },
    message: { type: String, required: true },
    address: { type: String, default: null, lowercase: true },
    usedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'web3_nonces' },
);

web3NonceSchema.index({ userId: 1, createdAt: -1 }, { name: 'web3_nonce_user_created' });
web3NonceSchema.index({ expiresAt: 1 }, { name: 'web3_nonce_expiry', expireAfterSeconds: 0 });

export type Web3NonceAttributes = InferSchemaType<typeof web3NonceSchema>;
export type Web3NonceDocument = HydratedDocument<Web3NonceAttributes>;

export const Web3NonceModel = model('Web3Nonce', web3NonceSchema);
