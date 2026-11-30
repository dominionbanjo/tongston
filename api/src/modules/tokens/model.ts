import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';

export const TRANSACTION_TYPES = ['EARN', 'CONVERT', 'WITHDRAW'] as const;
export const TRANSACTION_SOURCES = ['AI_USAGE', 'MANUAL', 'SYSTEM'] as const;
export const TRANSACTION_UNITS = ['TOKEN', 'ASSET'] as const;
export const MOCK_ASSETS = ['MOCK_USDT', 'MOCK_ETH'] as const;
export const CONVERSION_STATUSES = ['PENDING', 'CONFIRMED', 'WITHDRAW_PENDING', 'WITHDRAWN', 'FAILED'] as const;

const integer = {
  validator: Number.isInteger,
  message: 'Value must be an integer.',
};

const tokenTransactionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: TRANSACTION_TYPES, required: true },
    source: { type: String, enum: TRANSACTION_SOURCES, required: true },
    amount: { type: Number, required: true, validate: integer },
    unit: { type: String, enum: TRANSACTION_UNITS, default: 'TOKEN' },
    asset: { type: String, enum: [...MOCK_ASSETS, null], default: null },
    balanceAfter: { type: Number, required: true, min: 0, validate: integer },
    referenceId: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: 'token_transactions' },
);

// Sparse unique: only rows that carry a key are constrained, so plain rows stay possible.
tokenTransactionSchema.index(
  { idempotencyKey: 1 },
  { name: 'ledger_idempotency_unique', unique: true, sparse: true },
);
tokenTransactionSchema.index({ userId: 1, createdAt: -1 }, { name: 'ledger_user_created' });
tokenTransactionSchema.index({ referenceId: 1 }, { name: 'ledger_reference' });

const contractConversionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    fromToken: { type: String, default: 'TWORLD' },
    toAsset: { type: String, enum: MOCK_ASSETS, required: true },
    tokensSpent: { type: Number, required: true, min: 1, validate: integer },
    // The assessment calls this `amount`; the project spec calls it
    // `tokensSpent`. Both are kept in sync for contract compatibility.
    amount: { type: Number, default: null, min: 1, validate: integer },
    exchangeRate: { type: Number, required: true, min: 1 },
    convertedAmount: { type: String, required: true },
    txHashMock: { type: String, required: true, unique: true },
    status: { type: String, enum: CONVERSION_STATUSES, default: 'PENDING' },
    withdrawalTxHash: { type: String, default: null },
    network: { type: String, default: null },
    withdrawnAt: { type: Date, default: null },
    withdrawnMinor: { type: Number, default: 0, min: 0, validate: integer },
    idempotencyKey: { type: String, default: null },
    errorCode: { type: String, default: null },
  },
  { timestamps: true, collection: 'contract_conversions' },
);

contractConversionSchema.index({ userId: 1, createdAt: -1 }, { name: 'conversions_user_created' });
contractConversionSchema.index({ status: 1 }, { name: 'conversions_status' });
contractConversionSchema.index(
  { idempotencyKey: 1 },
  { name: 'conversions_idempotency_unique', unique: true, sparse: true },
);

export type TokenTransactionAttributes = InferSchemaType<typeof tokenTransactionSchema>;
export type TokenTransactionDocument = HydratedDocument<TokenTransactionAttributes>;
export type ContractConversionAttributes = InferSchemaType<typeof contractConversionSchema>;
export type ContractConversionDocument = HydratedDocument<ContractConversionAttributes>;

export const TokenTransactionModel = model('TokenTransaction', tokenTransactionSchema);
export const ContractConversionModel = model('ContractConversion', contractConversionSchema);
