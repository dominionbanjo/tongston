import compression from 'compression';
import cors from 'cors';
import express, { type Express, type Router } from 'express';
import mongoSanitize from 'express-mongo-sanitize';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import hpp from 'hpp';
import swaggerUi from 'swagger-ui-express';
import { cacheInvalidation } from './core/cache';
import { corsOrigins, env } from './core/config';
import { sendData } from './core/http/respond';
import { errorHandler, notFoundHandler } from './core/middleware/errorHandler';
import { generalLimiter } from './core/middleware/rateLimit';
import { requestId } from './core/middleware/requestId';
import { requestLogger } from './core/middleware/requestLogger';
import { aiRouter } from './modules/ai/routes';
import { authRouter } from './modules/auth/routes';
import { contentRouter } from './modules/content/routes';
import { healthRouter } from './modules/health/routes';
import { mediaRouter } from './modules/media/routes';
import { mockMediaRoot } from './modules/media/providers/mock';
import { tokensRouter } from './modules/tokens/routes';
import { adminRouter } from './modules/users/routes';
import { web3Router } from './modules/web3/routes';

export function buildApiRouter(): Router {
  const router = express.Router();
  router.use('/auth', authRouter);
  router.use('/content', contentRouter);
  router.use('/tokens', tokensRouter);
  router.use('/media', mediaRouter);
  router.use('/ai', aiRouter);
  router.use('/web3', web3Router);
  router.use('/admin', adminRouter);
  return router;
}

/** The spec is served from the api folder in dev and from /app in Docker. */
export function openapiFile(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'openapi.yaml'),
    path.resolve(__dirname, '../../openapi.yaml'),
    path.resolve(__dirname, '../../../openapi.yaml'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  // Tracing first, so every later line and the response carry the same request id.
  app.use(requestId);
  app.use(requestLogger);

  // The API is not a CDN: no browser or proxy may store a response. The server
  // side cache is explicit and controlled, the browser copy is never reused.
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Swagger UI needs inline script and style to render its own page. Everything
  // else stays on the default helmet policy.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
        },
      },
    }),
  );
  app.use(compression());
  app.use(
    cors({
      origin: corsOrigins,
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Idempotency-Replayed', 'Retry-After', 'X-Cache', 'Age'],
    }),
  );
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(mongoSanitize());
  // HTTP parameter pollution: repeated query keys become an array a service did
  // not expect. hpp keeps the last value and drops the rest.
  app.use(hpp());

  // A successful write drops the read cache after the response is sent.
  app.use(cacheInvalidation());

  // Health lives outside /api/v1 and outside the general rate limit so a probe
  // is never throttled.
  app.use('/health', healthRouter);

  // Mock storage serves the bytes it wrote, so uploaded and promoted URLs work
  // locally with no CLOUDINARY or S3 account.
  app.use('/mock-media', express.static(mockMediaRoot(), { fallthrough: true, index: false }));

  app.get('/', (req, res) => {
    sendData(req, res, {
      name: 'T-World Module Service',
      version: 'v1',
      api: '/api/v1',
      health: '/health/ready',
      docs: '/docs',
    });
  });

  app.use('/api/v1', generalLimiter, buildApiRouter());

  // OpenAPI 3.1 contract and Swagger UI. The reviewer can try a call without
  // Postman, and the UI client is generated from the same endpoints.
  app.get('/openapi.yaml', (_req, res) => {
    const file = openapiFile();
    if (!file) {
      res.status(404).type('text/plain').send('openapi.yaml is not available in this build.');
      return;
    }
    res.type('application/yaml').sendFile(file);
  });
  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(undefined, {
      customSiteTitle: 'T-World API docs',
      swaggerOptions: { url: '/openapi.yaml', persistAuthorization: true },
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
