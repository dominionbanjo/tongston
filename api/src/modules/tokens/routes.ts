import { Router } from 'express';
import { cacheResponse } from '../../core/cache';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { convertLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import {
  adminLedgerQuerySchema,
  conversionsQuerySchema,
  convertSchema,
  historyQuerySchema,
  withdrawSchema,
} from './schemas';

/** User facing wallet routes, mounted at /api/v1/tokens. */
export const tokensRouter = Router();
tokensRouter.use(authenticate);

tokensRouter.get('/balance', cacheResponse(5_000), asyncHandler(controller.balance));
tokensRouter.get('/history', cacheResponse(10_000), validate({ query: historyQuerySchema }), asyncHandler(controller.history));
tokensRouter.get(
  '/conversions',
  cacheResponse(5_000),
  validate({ query: conversionsQuerySchema }),
  asyncHandler(controller.conversions),
);
tokensRouter.post('/convert', convertLimiter, validate({ body: convertSchema }), asyncHandler(controller.convert));
tokensRouter.post('/withdraw', convertLimiter, validate({ body: withdrawSchema }), asyncHandler(controller.withdraw));

/** Admin routes, mounted by the admin router at /api/v1/admin/tokens. */
export const adminTokensRouter = Router();

adminTokensRouter.get(
  '/ledger',
  cacheResponse(15_000),
  validate({ query: adminLedgerQuerySchema }),
  asyncHandler(controller.adminLedger),
);
adminTokensRouter.post('/reconcile', asyncHandler(controller.reconcile));
