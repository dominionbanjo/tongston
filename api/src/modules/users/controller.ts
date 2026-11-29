import type { Request, Response } from 'express';
import { sendData, sendList } from '../../core/http/respond';
import * as service from './service';
import type { GrantTokensInput, ListUsersQuery } from './schemas';

export async function list(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListUsersQuery;
  const { items, pagination } = await service.listUsers(query);
  sendList(req, res, items, pagination);
}

export async function grant(req: Request, res: Response): Promise<void> {
  const result = await service.grantTokens(
    req.user!,
    req.params.id,
    req.body as GrantTokensInput,
    req.header('idempotency-key') ?? undefined,
  );
  if (result.replayed) {
    res.setHeader('Idempotency-Replayed', 'true');
  }
  sendData(req, res, result);
}
