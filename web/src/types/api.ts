export type Role = 'admin' | 'user';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  tokenBalance: number;
  createdAt: string;
};

export type TokenPair = {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
};

export type AuthResult = { user: PublicUser; tokens: TokenPair };

export type Session = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
};

export type PageMeta = {
  requestId: string;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
};

export type Paged<T> = { data: T[]; meta: PageMeta };
export type Envelope<T> = { data: T; meta: PageMeta };

export type Content = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdBy: { id: string; name?: string; email?: string } | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  latestRun?: AiRun | null;
};

export type AiRun = {
  id: string;
  runId: string;
  contentId: string;
  userId: string;
  promptVersion: string;
  tone: string;
  length: string;
  provider: string;
  model: string | null;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FALLBACK' | 'TIMEOUT' | 'FAILED';
  output: string | null;
  latencyMs: number;
  tokensAwarded: number;
  degraded: boolean;
  errorCode: string | null;
  createdAt: string;
};

export type SummarizeResult = {
  runId: string;
  output: string;
  status: 'SUCCEEDED' | 'FALLBACK' | 'TIMEOUT';
  degraded: boolean;
  provider: string;
  model: string;
  promptVersion: string;
  latencyMs: number;
  tokensAwarded: number;
  totalTokenBalance: number;
  awardPending?: boolean;
};

export type Balance = {
  balance: number;
  lifetimeEarned: number;
  lifetimeConverted: number;
  withdrawalCount: number;
  rates: { MOCK_USDT: number; MOCK_ETH: number };
  minimumConversion: number;
};

export type LedgerRow = {
  id: string;
  type: 'EARN' | 'CONVERT' | 'WITHDRAW';
  source: 'AI_USAGE' | 'MANUAL' | 'SYSTEM';
  amount: number;
  unit: 'TOKEN' | 'ASSET';
  asset: string | null;
  balanceAfter: number;
  referenceId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  user?: { id: string; name?: string; email?: string } | null;
};

export type ConversionStatus = 'PENDING' | 'CONFIRMED' | 'WITHDRAW_PENDING' | 'WITHDRAWN' | 'FAILED';

export type Conversion = {
  id: string;
  conversionId: string;
  fromToken: string;
  toAsset: 'MOCK_USDT' | 'MOCK_ETH';
  tokensSpent: number;
  amount: number;
  exchangeRate: number;
  convertedAmount: string;
  display: string;
  withdrawnAmount: string;
  remainingAmount: string;
  remainingDisplay: string;
  fullyWithdrawn: boolean;
  txHashMock: string;
  status: ConversionStatus;
  withdrawalTxHash: string | null;
  network: string | null;
  withdrawnAt: string | null;
  createdAt: string;
};

export type ConversionResult = Conversion & { tokenBalance: number; replayed: boolean };

export type WithdrawResult = {
  status: 'SUCCESS';
  network: string;
  txHashMock: string;
  conversionId: string;
  withdrawnAt: string;
  amount: string;
  display: string;
  remainingAmount: string;
  fullyWithdrawn: boolean;
};

export type MediaAsset = {
  id: string;
  ownerId: string;
  contentId: string | null;
  provider: 'CLOUDINARY' | 'S3' | 'MOCK_S3';
  publicId: string;
  url: string;
  mime: string;
  bytes: number;
  checksumSha256: string;
  status: 'SHORT_TERM' | 'PROMOTING' | 'LONG_TERM' | 'FAILED';
  promotedAt: string | null;
  purgeAfter: string | null;
  sourceProvider: string | null;
  sourcePublicId: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
  promotionCompleted?: boolean;
};

export type UserRow = PublicUser;

export type ReconcileReport = {
  checkedAt: string;
  usersChecked: number;
  ok: boolean;
  drift: Array<{
    userId: string;
    email: string;
    name: string;
    cachedBalance: number;
    ledgerBalance: number;
    delta: number;
  }>;
};
