import { Router } from 'express';
import multer from 'multer';
import { cacheResponse } from '../../core/cache';
import { env } from '../../core/config';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { requireRole } from '../../core/middleware/authorize';
import { uploadLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import { listMediaQuerySchema, mediaIdParamSchema, uploadMetaSchema } from './schemas';

export const mediaRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MEDIA_MAX_BYTES, files: 1 },
});

mediaRouter.use(authenticate);

mediaRouter.get('/', cacheResponse(20_000), validate({ query: listMediaQuerySchema }), asyncHandler(controller.list));

mediaRouter.post(
  '/upload',
  uploadLimiter,
  upload.single('file'),
  validate({ body: uploadMetaSchema }),
  asyncHandler(controller.upload),
);

mediaRouter.get('/:id', cacheResponse(30_000), validate({ params: mediaIdParamSchema }), asyncHandler(controller.getOne));

// Only an admin moves an asset from short term to long term.
mediaRouter.post(
  '/:id/promote',
  requireRole('admin'),
  validate({ params: mediaIdParamSchema }),
  asyncHandler(controller.promote),
);
