import { buildPagination } from '../../src/core/http/respond';
import { buildSort } from '../../src/modules/content/repo';
import { ERROR_STATUS, AppError, isAppError } from '../../src/core/errors';

describe('pagination meta', () => {
  it('computes total pages and keeps an empty list at zero pages', () => {
    expect(buildPagination(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(buildPagination(1, 20, 41)).toEqual({ page: 1, limit: 20, total: 41, totalPages: 3 });
    expect(buildPagination(3, 2, 5)).toEqual({ page: 3, limit: 2, total: 5, totalPages: 3 });
  });
});

describe('content sort', () => {
  it('always ends with the id tiebreaker', () => {
    for (const sort of ['-createdAt', 'createdAt', 'title', '-title', 'updatedAt', '-updatedAt'] as const) {
      const spec = buildSort(sort);
      expect(spec._id).toBe(1);
      expect(Object.keys(spec)).toHaveLength(2);
    }
  });

  it('maps the requested field and direction', () => {
    expect(buildSort('-createdAt')).toEqual({ createdAt: -1, _id: 1 });
    expect(buildSort('title')).toEqual({ title: 1, _id: 1 });
  });
});

describe('error codes', () => {
  it('maps every code to the status the spec fixes', () => {
    expect(ERROR_STATUS.VALIDATION_ERROR).toBe(422);
    expect(ERROR_STATUS.UNAUTHENTICATED).toBe(401);
    expect(ERROR_STATUS.FORBIDDEN).toBe(403);
    expect(ERROR_STATUS.NOT_FOUND).toBe(404);
    expect(ERROR_STATUS.EMAIL_IN_USE).toBe(409);
    expect(ERROR_STATUS.INSUFFICIENT_TOKENS).toBe(409);
    expect(ERROR_STATUS.AI_PROVIDER_ERROR).toBe(502);
    expect(ERROR_STATUS.RATE_LIMITED).toBe(429);
  });

  it('builds a validation error with field details', () => {
    const error = AppError.validation([{ path: 'title', message: 'too short' }]);
    expect(isAppError(error)).toBe(true);
    expect(error.status).toBe(422);
    expect(error.details).toEqual([{ path: 'title', message: 'too short' }]);
  });
});
