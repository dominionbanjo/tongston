/**
 * Error codes frozen by the project spec (appendix A).
 * Every API failure uses one of these codes so the UI can branch on it.
 */
export const ERROR_STATUS = {
  VALIDATION_ERROR: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  EMAIL_IN_USE: 409,
  INSUFFICIENT_TOKENS: 409,
  BELOW_MIN_CONVERSION: 422,
  CONVERSION_NOT_SETTLED: 409,
  ALREADY_WITHDRAWN: 409,
  AI_QUOTA_EXCEEDED: 429,
  AI_PROVIDER_ERROR: 502,
  MEDIA_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  CHECKSUM_MISMATCH: 500,
  NONCE_USED: 409,
  RATE_LIMITED: 429,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export type ErrorDetail = {
  path: string;
  message: string;
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: ErrorDetail[];

  constructor(code: ErrorCode, message: string, details: ErrorDetail[] = [], status?: number) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status ?? ERROR_STATUS[code];
    this.details = details;
  }

  static validation(details: ErrorDetail[]): AppError {
    return new AppError('VALIDATION_ERROR', 'Request validation failed.', details);
  }

  static notFound(message = 'Resource not found.'): AppError {
    return new AppError('NOT_FOUND', message);
  }

  static forbidden(message = 'You do not have permission to perform this action.'): AppError {
    return new AppError('FORBIDDEN', message);
  }

  static unauthenticated(message = 'Authentication is required.'): AppError {
    return new AppError('UNAUTHENTICATED', message);
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
