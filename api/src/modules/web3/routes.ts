import { Router } from 'express';
import { asyncHandler } from '../../core/http/asyncHandler';
import { authenticate } from '../../core/middleware/authenticate';
import { generalLimiter } from '../../core/middleware/rateLimit';
import { validate } from '../../core/middleware/validate';
import * as controller from './controller';
import { verifySignatureSchema } from './schemas';

/** Mounted at /api/v1/web3. Optional stretch: proof of ownership. */
export const web3Router = Router();
web3Router.use(authenticate);

web3Router.get('/nonce', generalLimiter, asyncHandler(controller.nonce));
web3Router.post(
  '/verify-signature',
  generalLimiter,
  validate({ body: verifySignatureSchema }),
  asyncHandler(controller.verify),
);
