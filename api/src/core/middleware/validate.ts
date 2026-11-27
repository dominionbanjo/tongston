import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { AppError, type ErrorDetail } from '../errors';

export type ValidationSchemas = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

function zodDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

/** Express defines query/params as prototype getters, so shadow them per request. */
function replace(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Validates body, query and params with zod, replaces them with the parsed values
 * and turns a failure into a 422 with the field paths the UI can highlight.
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (schemas.params) {
        replace(req, 'params', schemas.params.parse(req.params));
      }
      if (schemas.query) {
        replace(req, 'query', schemas.query.parse(req.query));
      }
      if (schemas.body) {
        replace(req, 'body', schemas.body.parse(req.body ?? {}));
      }
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(AppError.validation(zodDetails(error)));
        return;
      }
      next(error);
    }
  };
}
