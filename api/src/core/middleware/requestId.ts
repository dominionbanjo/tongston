import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

export function newRequestId(): string {
  return `req_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
}

/**
 * Attaches a request id to the request and mirrors it on the response header.
 * An inbound x-request-id is honoured so a trace can start in the browser.
 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.header(REQUEST_ID_HEADER);
  const id = inbound && /^[\w.:-]{8,128}$/.test(inbound) ? inbound : newRequestId();
  req.requestId = id;
  res.locals.requestId = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  next();
}
