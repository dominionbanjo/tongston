import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config';
import { AppError } from '../errors';
import type { AccessTokenPayload, AuthenticatedUser, RefreshTokenPayload } from './types';

/** bcrypt cost 12, as fixed by the spec. */
export const BCRYPT_COST = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(plain: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(plain, passwordHash);
}

/** Refresh tokens are stored as a sha256 digest, never in clear text. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

type IssuedToken = { token: string; expiresInSeconds: number };

function issued(token: string): IssuedToken {
  const decoded = jwt.decode(token) as { iat?: number; exp?: number } | null;
  const seconds = decoded?.exp && decoded?.iat ? decoded.exp - decoded.iat : 0;
  return { token, expiresInSeconds: seconds };
}

export function signAccessToken(user: Pick<AuthenticatedUser, 'id' | 'role'>): IssuedToken {
  const payload: AccessTokenPayload = { sub: user.id, role: user.role, type: 'access', jti: crypto.randomUUID() };
  const options: SignOptions = {
    expiresIn: env.ACCESS_TOKEN_TTL as SignOptions['expiresIn'],
    issuer: 't-world-api',
    audience: 't-world-client',
  };
  return issued(jwt.sign(payload, env.JWT_ACCESS_SECRET, options));
}

export function signRefreshToken(user: Pick<AuthenticatedUser, 'id'>): IssuedToken {
  const payload: RefreshTokenPayload = { sub: user.id, type: 'refresh', jti: crypto.randomUUID() };
  const options: SignOptions = {
    expiresIn: env.REFRESH_TOKEN_TTL as SignOptions['expiresIn'],
    issuer: 't-world-api',
    audience: 't-world-client',
  };
  return issued(jwt.sign(payload, env.JWT_REFRESH_SECRET, options));
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      issuer: 't-world-api',
      audience: 't-world-client',
    });
    if (typeof decoded === 'string' || decoded.type !== 'access' || !decoded.sub) {
      throw new Error('Not an access token');
    }
    return decoded as AccessTokenPayload;
  } catch {
    throw AppError.unauthenticated('Your session is invalid or has expired.');
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET, {
      issuer: 't-world-api',
      audience: 't-world-client',
    });
    if (typeof decoded === 'string' || decoded.type !== 'refresh' || !decoded.sub) {
      throw new Error('Not a refresh token');
    }
    return decoded as RefreshTokenPayload;
  } catch {
    throw AppError.unauthenticated('Your refresh token is invalid or has expired.');
  }
}
