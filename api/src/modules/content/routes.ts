import { Router } from 'express';
import { cacheResponse } from '../../core/cache';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { requireRole } from '../../core/middleware/authorize';
import { aiLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import * as aiController from '../ai/controller';
import { summarizeSchema } from '../ai/schemas';
import * as controller from './controller';
import {
  contentIdParamSchema,
  createContentSchema,
  listContentQuerySchema,
  updateContentSchema,
} from './schemas';

export const contentRouter = Router();

contentRouter.use(authenticate);

contentRouter.get(
  '/',
  cacheResponse(15_000),
  validate({ query: listContentQuerySchema }),
  asyncHandler(controller.list),
);

// AI lives under content because a run always belongs to one item.
contentRouter.post(
  '/:id/ai/summarize',
  aiLimiter,
  validate({ params: contentIdParamSchema, body: summarizeSchema }),
  asyncHandler(aiController.summarize),
);

contentRouter.get(
  '/:id',
  cacheResponse(15_000),
  validate({ params: contentIdParamSchema }),
  asyncHandler(controller.getOne),
);

// Writes: create and delete are admin only, edit allows the creator or an admin
// (the service enforces the ownership half of that rule).
contentRouter.post(
  '/',
  requireRole('admin'),
  validate({ body: createContentSchema }),
  asyncHandler(controller.create),
);

contentRouter.patch(
  '/:id',
  validate({ params: contentIdParamSchema, body: updateContentSchema }),
  asyncHandler(controller.update),
);

contentRouter.delete(
  '/:id',
  requireRole('admin'),
  validate({ params: contentIdParamSchema }),
  asyncHandler(controller.remove),
);
