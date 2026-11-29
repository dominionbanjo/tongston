import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';

const integer = {
  validator: Number.isInteger,
  message: 'Value must be an integer.',
};

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    role: { type: String, enum: ['admin', 'user'], default: 'user', index: true },
    tokenBalance: { type: Number, default: 0, min: 0, validate: integer },
    refreshTokenHash: { type: String, default: null, select: false },
    web3Address: { type: String, default: null, lowercase: true },
    web3VerifiedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: 'users' },
);

export type UserAttributes = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserAttributes>;

export const UserModel = model('User', userSchema);
