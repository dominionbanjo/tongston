import type { NextFunction, Request, Response } from 'express';
import { logger } from '../logger';

/**
 * One structured log line per request on finish: method, path, status, duration
 * and the authenticated user (when the route required auth). The request id ties
 * the line to the response header and to any provider log lines.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info(
      {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
        userId: req.user?.id,
        ip: req.ip,
      },
      'request completed',
    );
  });

  next();
}
