import type { Request, Response } from 'express';
import { sendData, sendList } from '../../core/http/respond';
import * as service from './service';
import type { AdminLedgerQuery, ConversionsQuery, ConvertInput, HistoryQuery, WithdrawInput } from './schemas';

export async function balance(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.getBalance(req.user!.id));
}

export async function history(req: Request, res: Response): Promise<void> {
  const { items, pagination } = await service.listHistory(req.user!, req.query as unknown as HistoryQuery);
  sendList(req, res, items, pagination);
}

export async function conversions(req: Request, res: Response): Promise<void> {
  const { items, pagination } = await service.listConversions(
    req.user!,
    req.query as unknown as ConversionsQuery,
  );
  sendList(req, res, items, pagination);
}

export async function convert(req: Request, res: Response): Promise<void> {
  const result = await service.convert(
    req.user!,
    req.body as ConvertInput,
    req.header('idempotency-key') ?? undefined,
  );
  if (result.replayed) {
    res.setHeader('Idempotency-Replayed', 'true');
  }
  sendData(req, res, result, 201);
}

export async function withdraw(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.withdraw(req.user!, req.body as WithdrawInput));
}

export async function adminLedger(req: Request, res: Response): Promise<void> {
  const { items, pagination } = await service.adminLedger(req.query as unknown as AdminLedgerQuery);
  sendList(req, res, items, pagination);
}

export async function reconcile(req: Request, res: Response): Promise<void> {
  const report = await service.reconcile();
  sendData(req, res, report);
}
