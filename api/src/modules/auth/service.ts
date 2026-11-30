import crypto from 'node:crypto';
import { AppError } from '../../core/errors';
import { verifyFirebaseIdToken } from '../../core/auth/firebase';
import {
  BCRYPT_COST,
  hashPassword,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../core/auth/tokens';
import { UserModel, type UserDocument } from '../users/model';
import type { LoginInput, RefreshInput, RegisterInput } from './schemas';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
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

export function toPublicUser(user: UserDocument | Record<string, any>): PublicUser {
  return {
    id: String(user._id ?? user.id),
    email: user.email,
    name: user.name,
    role: user.role,
    tokenBalance: user.tokenBalance ?? 0,
    createdAt: new Date(user.createdAt ?? Date.now()).toISOString(),
  };
}

/** The refresh token is stored as a digest so a database leak cannot replay it. */
async function issueTokens(user: Pick<UserDocument, '_id' | 'role'>): Promise<TokenPair> {
  const access = signAccessToken({ id: String(user._id), role: user.role as 'admin' | 'user' });
  const refresh = signRefreshToken({ id: String(user._id) });

  await UserModel.updateOne({ _id: user._id }, { $set: { refreshTokenHash: hashToken(refresh.token) } });

  return {
    accessToken: access.token,
    refreshToken: refresh.token,
    tokenType: 'Bearer',
    accessTokenExpiresIn: access.expiresInSeconds,
    refreshTokenExpiresIn: refresh.expiresInSeconds,
  };
}

export async function register(input: RegisterInput): Promise<AuthResult> {
  const email = input.email.toLowerCase();
  const existing = await UserModel.exists({ email });
  if (existing) {
    throw new AppError('EMAIL_IN_USE', 'An account with this email already exists.', [
      { path: 'email', message: 'Email is already registered.' },
    ]);
  }

  const passwordHash = await hashPassword(input.password);
  const user = await UserModel.create({
    email,
    name: input.name,
    passwordHash,
    role: 'user',
    tokenBalance: 0,
  });

  return { user: toPublicUser(user), tokens: await issueTokens(user) };
}

let dummyHash: string | null = null;

/** Spend the same bcrypt time for an unknown email so timing does not leak accounts. */
async function burnPasswordTime(password: string): Promise<void> {
  dummyHash ??= await hashPassword('this-is-not-a-real-password');
  await verifyPassword(password, dummyHash);
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await UserModel.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');

  if (!user) {
    await burnPasswordTime(input.password);
    throw AppError.unauthenticated('Email or password is incorrect.');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw AppError.unauthenticated('Email or password is incorrect.');
  }

  return { user: toPublicUser(user), tokens: await issueTokens(user) };
}

/**
 * Firebase identity exchange: verify the ID token, then upsert the account in
 * MongoDB and issue the same local JWT pair the rest of the API uses. The role
 * and balance of an existing account are preserved, so Firebase never resets a
 * user's ledger state.
 */
export async function firebaseLogin(idToken: string): Promise<AuthResult> {
  const identity = await verifyFirebaseIdToken(idToken);
  let user = await UserModel.findOne({ email: identity.email });

  if (!user) {
    const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));
    user = await UserModel.create({
      email: identity.email,
      name: identity.name ?? identity.email.split('@')[0],
      passwordHash,
      role: 'user',
      tokenBalance: 0,
    });
  }

  return { user: toPublicUser(user), tokens: await issueTokens(user) };
}

export async function refresh(input: RefreshInput): Promise<AuthResult> {
  const payload = verifyRefreshToken(input.refreshToken);
  const user = await UserModel.findById(payload.sub).select('+refreshTokenHash');
  if (!user || !user.refreshTokenHash) {
    throw AppError.unauthenticated('Your refresh token is no longer valid.');
  }

  if (hashToken(input.refreshToken) !== user.refreshTokenHash) {
    throw AppError.unauthenticated('Your refresh token was already used. Sign in again.');
  }

  // Rotate: the presented token is now worthless, even if it is replayed.
  return { user: toPublicUser(user), tokens: await issueTokens(user) };
}

export async function me(userId: string): Promise<PublicUser> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw AppError.unauthenticated('The account for this session no longer exists.');
  }
  return toPublicUser(user);
}

export const BCRYPT_WORK_FACTOR = BCRYPT_COST;
