import type { Request, Response } from 'express';
import { sendData } from '../../core/http/respond';
import * as service from './service';
import type { VerifySignatureInput } from './schemas';

export async function nonce(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.issueNonce(req.user!));
}

export async function verify(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.verifySignature(req.user!, req.body as VerifySignatureInput));
}
