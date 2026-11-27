import type { Request, Response } from 'express';
import type { ErrorDetail } from '../errors';

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type ResponseMeta = {
  requestId: string;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
};

export function buildPagination(page: number, limit: number, total: number): Pagination {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

function baseMeta(req: Request): ResponseMeta {
  return { requestId: req.requestId };
}

export function sendData<T>(req: Request, res: Response, data: T, status = 200, extraMeta?: Partial<ResponseMeta>): void {
  res.status(status).json({ data, meta: { ...baseMeta(req), ...extraMeta } });
}

export function sendList<T>(req: Request, res: Response, items: T[], pagination: Pagination, status = 200): void {
  res.status(status).json({
    data: items,
    meta: {
      ...baseMeta(req),
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: pagination.totalPages,
    },
  });
}

export function sendError(
  req: Request,
  res: Response,
  status: number,
  code: string,
  message: string,
  details: ErrorDetail[] = [],
): void {
  res.status(status).json({
    error: {
      code,
      message,
      details,
      requestId: req.requestId,
    },
  });
}
