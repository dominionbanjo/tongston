import { Router } from 'express';
import { mongoState, pingMongo } from '../../core/db';
import { asyncHandler } from '../../core/http/asyncHandler';
import { sendData, sendError } from '../../core/http/respond';

export const healthRouter = Router();

healthRouter.get('/live', (req, res) => {
  sendData(req, res, {
    status: 'ok',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Readiness is about dependencies, not process life: it pings Mongo on every
 * call and returns 503 the moment the database is unreachable.
 */
healthRouter.get(
  '/ready',
  asyncHandler(async (req, res) => {
    try {
      const latencyMs = await pingMongo();
      sendData(req, res, {
        status: 'ready',
        mongo: { state: mongoState(), latencyMs },
        timestamp: new Date().toISOString(),
      });
    } catch {
      sendError(req, res, 503, 'INTERNAL_ERROR', 'The database is not ready.');
    }
  }),
);
