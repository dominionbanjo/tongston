import { request, saveAuth } from '@/lib/api-client';
import type { AuthResult, Envelope, PublicUser } from '@/types/api';

export const authApi = {
  async login(email: string, password: string) {
    const response = await request<Envelope<AuthResult>>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    return saveAuth(response.data);
  },

  async register(name: string, email: string, password: string) {
    const response = await request<Envelope<AuthResult>>('/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    return saveAuth(response.data);
  },

  me: () => request<Envelope<PublicUser>>('/auth/me').then((response) => response.data),
};
