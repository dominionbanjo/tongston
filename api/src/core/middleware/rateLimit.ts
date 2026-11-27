import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit, { type Options } from 'express-rate-limit';
import { env } from '../config';
import { sendError } from '../http/respond';

function limiter(options: Partial<Options>): RequestHandler {
  if (!env.RATE_LIMIT_ENABLED) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return rateLimit({
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    ...options,
    handler: (req: Request, res: Response) => {
      const retryAfter = res.getHeader('Retry-After');
      sendError(
        req,
        res,
        429,
        'RATE_LIMITED',
        `Too many requests. Try again${retryAfter ? ` in ${String(retryAfter)} seconds` : ' later'}.`,
      );
    },
  });
}

/** Five registrations per IP per hour. */
export const registerLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => `${req.ip ?? 'unknown'}:register`,
});

/** Ten login attempts per 15 minutes per IP and email. */
export const loginLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : 'anonymous';
    return `${req.ip ?? 'unknown'}:${email}`;
  },
});

/** Refresh tokens are cheap but not free; same budget as login. */
export const refreshLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `${req.ip ?? 'unknown'}:refresh`,
});

/** General ceiling for every other API route. */
export const generalLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  limit: 300,
});
