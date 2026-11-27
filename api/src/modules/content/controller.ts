import type { Request, Response } from 'express';
import { sendData, sendList } from '../../core/http/respond';
import * as service from './service';
import type { CreateContentInput, ListContentQuery, UpdateContentInput } from './schemas';

export async function create(req: Request, res: Response): Promise<void> {
  const content = await service.createContent(req.user!, req.body as CreateContentInput);
  sendData(req, res, content, 201);
}

export async function list(req: Request, res: Response): Promise<void> {
  const query = req.query as unknown as ListContentQuery;
  const { items, pagination } = await service.listContent(query);
  sendList(req, res, items, pagination);
}

export async function getOne(req: Request, res: Response): Promise<void> {
  const content = await service.getContent(req.params.id);
  sendData(req, res, content);
}

export async function update(req: Request, res: Response): Promise<void> {
  const content = await service.updateContent(req.params.id, req.user!, req.body as UpdateContentInput);
  sendData(req, res, content);
}

export async function remove(req: Request, res: Response): Promise<void> {
  const deleted = await service.softDeleteContent(req.params.id);
  sendData(req, res, deleted);
}
