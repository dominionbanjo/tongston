import type { NextFunction, Request, RequestHandler, Response } from 'express';

type CacheEntry = {
  payload: unknown;
  expiresAt: number;
  storedAt: number;
};

const MAX_ENTRIES = 500;

/**
 * Small in-process response cache. It is deliberately boring: per user, per
 * URL, short TTL, cleared on any successful write. That is enough to take the
 * repeated read load off Mongo without ever serving one user another user's
 * balance, and it is honest about being single instance.
 */
class ResponseCache {
  private readonly store = new Map<string, CacheEntry>();
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  get(key: string): CacheEntry | null {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      this.misses += 1;
      return null;
    }
    this.hits += 1;
    return entry;
  }

  set(key: string, payload: unknown, ttlMs: number): void {
    if (this.store.size >= MAX_ENTRIES) {
      const oldest = this.store.keys().next().value;
      if (oldest) this.store.delete(oldest);
    }
    this.store.set(key, { payload, expiresAt: Date.now() + ttlMs, storedAt: Date.now() });
  }

  clear(): void {
    if (this.store.size > 0) this.invalidations += 1;
    this.store.clear();
  }

  stats(): { entries: number; hits: number; misses: number; invalidations: number } {
    return { entries: this.store.size, hits: this.hits, misses: this.misses, invalidations: this.invalidations };
  }
}

export const responseCache = new ResponseCache();

function cacheKey(req: Request): string {
  return `${req.user?.id ?? 'anonymous'}:${req.method}:${req.originalUrl}`;
}

/**
 * Caches a successful GET response for one user. The body is cloned so the
 * cached copy cannot be mutated by a later response, and the request id in the
 * envelope is always the id of the request that is actually being answered.
 */
export function cacheResponse(ttlMs: number): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') {
      next();
      return;
    }

    const key = cacheKey(req);
    const entry = responseCache.get(key);

    if (entry) {
      const payload = structuredClone(entry.payload) as { meta?: Record<string, unknown> };
      if (payload && typeof payload === 'object' && payload.meta) {
        payload.meta.requestId = req.requestId;
      }
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('Age', String(Math.max(0, Math.floor((Date.now() - entry.storedAt) / 1000))));
      res.setHeader('Vary', 'Authorization');
      res.status(200).json(payload);
      return;
    }

    res.setHeader('X-Cache', 'MISS');
    res.setHeader('Vary', 'Authorization');
    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 300 && body && typeof body === 'object' && 'data' in body) {
        responseCache.set(key, structuredClone(body), ttlMs);
      }
      return originalJson(body);
    }) as Response['json'];

    next();
  };
}

/**
 * Any successful write can change a read model somewhere (a content list, a
 * balance, a run history), so a write drops the whole cache. The dataset is a
 * demo, the cache is small, and correctness beats a cleverer tag scheme.
 */
export function cacheInvalidation(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          responseCache.clear();
        }
      });
    }
    next();
  };
}
