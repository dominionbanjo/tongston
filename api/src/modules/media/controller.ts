import type { Request, Response } from 'express';
import { sendData, sendList } from '../../core/http/respond';
import { AppError } from '../../core/errors';
import * as service from './service';
import type { ListMediaQuery, UploadMeta } from './schemas';

export async function upload(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    throw new AppError('VALIDATION_ERROR', 'A file is required in the "file" field.', [
      { path: 'file', message: 'Choose a file to upload.' },
    ]);
  }
  const meta = req.body as UploadMeta;
  const asset = await service.upload(
    req.user!,
    {
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      originalname: req.file.originalname,
      size: req.file.size,
    },
    meta.contentId,
  );
  sendData(req, res, asset, 201);
}

export async function getOne(req: Request, res: Response): Promise<void> {
  sendData(req, res, await service.getAsset(req.user!, req.params.id));
}

export async function list(req: Request, res: Response): Promise<void> {
  const { items, pagination } = await service.listAssets(req.user!, req.query as unknown as ListMediaQuery);
  sendList(req, res, items, pagination);
}

export async function promote(req: Request, res: Response): Promise<void> {
  const result = await service.promote(req.user!, req.params.id);
  sendData(req, res, { ...result.asset, promotionCompleted: result.completed }, result.statusCode);
}
