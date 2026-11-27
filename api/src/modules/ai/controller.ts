import type { Request, Response } from 'express';
import { sendData, sendList } from '../../core/http/respond';
import * as service from './service';
import type { ListRunsQuery, SummarizeInput } from './schemas';

export async function summarize(req: Request, res: Response): Promise<void> {
  const result = await service.summarize(req.user!, req.params.id, req.body as SummarizeInput);
  sendData(req, res, result);
}

export async function listRuns(req: Request, res: Response): Promise<void> {
  const { items, pagination } = await service.listRuns(req.user!, req.query as unknown as ListRunsQuery);
  sendList(req, res, items, pagination);
}

export async function getRun(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.getRun(req.user!, req.params.id));
}
