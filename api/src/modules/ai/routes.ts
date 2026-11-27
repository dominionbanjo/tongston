import { Router } from 'express';
import { cacheResponse } from '../../core/cache';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import { listRunsQuerySchema, runIdParamSchema } from './schemas';

/** Mounted at /api/v1/ai. */
export const aiRouter = Router();
aiRouter.use(authenticate);

aiRouter.get('/runs', cacheResponse(10_000), validate({ query: listRunsQuerySchema }), asyncHandler(controller.listRuns));
aiRouter.get('/runs/:id', cacheResponse(15_000), validate({ params: runIdParamSchema }), asyncHandler(controller.getRun));
