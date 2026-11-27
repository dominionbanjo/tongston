import request from 'supertest';
import { createApp } from '../../src/app';
import { hashPassword } from '../../src/core/auth/tokens';
import { UserModel } from '../../src/modules/users/model';
import type { Role } from '../../src/core/auth/types';

export const app = createApp();

export const DEFAULT_PASSWORD = 'password-123';

export async function createTestUser(options: {
  email: string;
  name?: string;
  role?: Role;
  tokenBalance?: number;
  password?: string;
}): Promise<{ id: string; email: string; tokenBalance: number }> {
  const passwordHash = await hashPassword(options.password ?? DEFAULT_PASSWORD);
  const user = await UserModel.create({
    email: options.email.toLowerCase(),
    name: options.name ?? options.email.split('@')[0],
    role: options.role ?? 'user',
    tokenBalance: options.tokenBalance ?? 0,
    passwordHash,
  });
  return { id: String(user._id), email: user.email, tokenBalance: user.tokenBalance ?? 0 };
}

export async function login(email: string, password = DEFAULT_PASSWORD): Promise<string> {
  const response = await request(app).post('/api/v1/auth/login').send({ email, password });
  if (response.status !== 200) {
    throw new Error(`Login failed for ${email}: ${response.status} ${JSON.stringify(response.body)}`);
  }
  return response.body.data.tokens.accessToken as string;
}

export function bearer(token: string): string {
  return `Bearer ${token}`;
}
