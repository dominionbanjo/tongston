import type { AuthenticatedUser } from '../core/auth/types';

declare global {
  namespace Express {
    interface Request {
      /** Request id created by the requestId middleware and repeated in every response. */
      requestId: string;
      /** Set by the authenticate middleware. Never trust a role read from the token. */
      user?: AuthenticatedUser;
    }
  }
}

export {};
