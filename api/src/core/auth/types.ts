export type Role = 'admin' | 'user';

/** The minimal user shape loaded on every authenticated request. */
export type AuthenticatedUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  tokenBalance: number;
};

export type AccessTokenPayload = {
  sub: string;
  role: Role;
  type: 'access';
  jti?: string;
};

export type RefreshTokenPayload = {
  sub: string;
  type: 'refresh';
  jti?: string;
};
