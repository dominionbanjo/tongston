import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Role } from '../auth/types';
import { AppError } from '../errors';

/** Route level role guard. Ownership rules live in the services. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      next(AppError.unauthenticated());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(AppError.forbidden('Your role does not allow this action.'));
      return;
    }
    next();
  };
}
