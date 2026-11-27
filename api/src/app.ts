import cors from 'cors';
import express, { type Express, type Router } from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import helmet from 'helmet';
import { corsOrigins, env } from './core/config';
import { sendData } from './core/http/respond';
import { errorHandler, notFoundHandler } from './core/middleware/errorHandler';
import { generalLimiter } from './core/middleware/rateLimit';
import { requestId } from './core/middleware/requestId';
import { requestLogger } from './core/middleware/requestLogger';
import { authRouter } from './modules/auth/routes';
import { contentRouter } from './modules/content/routes';
import { healthRouter } from './modules/health/routes';
import { adminRouter } from './modules/users/routes';

export function buildApiRouter(): Router {
  const router = express.Router();
  router.use('/auth', authRouter);
  router.use('/content', contentRouter);
  router.use('/admin', adminRouter);
  return router;
}

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  // Tracing first, so every later line and the response carry the same request id.
  app.use(requestId);
  app.use(requestLogger);

  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Idempotency-Replayed', 'Retry-After'],
    }),
  );
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(mongoSanitize());

  // Health lives outside /api/v1 and outside the general rate limit so a probe
  // is never throttled.
  app.use('/health', healthRouter);

  app.get('/', (req, res) => {
    sendData(req, res, {
      name: 'T-World Module Service',
      version: 'v1',
      api: '/api/v1',
      health: '/health/ready',
    });
  });

  app.use('/api/v1', generalLimiter, buildApiRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
