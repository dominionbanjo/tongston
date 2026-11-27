import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { isProduction } from '../config';
import { AppError } from '../errors';
import { sendError } from '../http/respond';
import { logger } from '../logger';

type MongoDuplicateError = Error & {
  code?: number;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
};

export function notFoundHandler(req: Request, res: Response): void {
  sendError(req, res, 404, 'NOT_FOUND', `No route matches ${req.method} ${req.path}.`);
}

/**
 * Last stop for every error. Known errors keep their code and status; unknown
 * ones are logged with a stack and answered with a generic 500 that never leaks
 * internals.
 */
export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    sendError(req, res, error.status, error.code, error.message, error.details);
    return;
  }

  if (error instanceof ZodError) {
    sendError(
      req,
      res,
      422,
      'VALIDATION_ERROR',
      'Request validation failed.',
      error.issues.map((issue) => ({ path: issue.path.join('.') || '(root)', message: issue.message })),
    );
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    sendError(
      req,
      res,
      422,
      'VALIDATION_ERROR',
      'Request validation failed.',
      Object.values(error.errors).map((entry) => ({ path: entry.path, message: entry.message })),
    );
    return;
  }

  const mongoError = error as MongoDuplicateError;
  if (mongoError?.code === 11000) {
    const field = Object.keys(mongoError.keyPattern ?? {})[0] ?? 'field';
    const code = field === 'email' ? 'EMAIL_IN_USE' : 'CONFLICT';
    const message =
      field === 'email' ? 'An account with this email already exists.' : `A record with this ${field} already exists.`;
    sendError(req, res, 409, code, message, [{ path: field, message }]);
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    sendError(req, res, 422, 'VALIDATION_ERROR', 'The request body is not valid JSON.', [
      { path: 'body', message: 'Malformed JSON payload.' },
    ]);
    return;
  }

  // Multer reports its own errors; map them onto the frozen envelope instead of
  // leaking a 500 for an oversized upload.
  const multipartError = error as { name?: string; code?: string; message?: string };
  if (multipartError?.name === 'MulterError') {
    if (multipartError.code === 'LIMIT_FILE_SIZE') {
      sendError(req, res, 413, 'MEDIA_TOO_LARGE', 'The uploaded file is larger than the limit.', [
        { path: 'file', message: multipartError.message ?? 'File too large.' },
      ]);
      return;
    }
    sendError(req, res, 422, 'VALIDATION_ERROR', multipartError.message ?? 'The upload is not valid.', [
      { path: 'file', message: multipartError.message ?? 'Check the upload fields.' },
    ]);
    return;
  }

  const type = (error as { type?: string })?.type;
  if (type === 'entity.too.large') {
    sendError(req, res, 413, 'VALIDATION_ERROR', 'The request body is larger than the configured limit.');
    return;
  }

  logger.error(
    {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      err: error instanceof Error ? { message: error.message, stack: error.stack } : error,
    },
    'unhandled request error',
  );

  sendError(
    req,
    res,
    500,
    'INTERNAL_ERROR',
    isProduction ? 'Something went wrong. Please try again.' : String((error as Error)?.message ?? error),
  );
}
