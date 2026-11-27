import type { AuthResult, Session } from '@/types/api';

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';
const ACCESS_KEY = 'tworld.accessToken';
const REFRESH_KEY = 'tworld.refreshToken';
const USER_KEY = 'tworld.user';
const UNAUTHORIZED_EVENT = 'tworld:unauthorized';

export type ErrorDetail = { path: string; message: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ErrorDetail[];
  readonly requestId: string | null;

  constructor(status: number, code: string, message: string, details: ErrorDetail[] = [], requestId: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export class NetworkError extends Error {
  constructor(message = 'The API could not be reached. Is it running?') {
    super(message);
    this.name = 'NetworkError';
  }
}

function makeRequestId(): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return `web_${random.replace(/-/g, '').slice(0, 24)}`;
}

function readJson<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function getSession(): Session | null {
  const accessToken = localStorage.getItem(ACCESS_KEY);
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  const user = readJson<Session['user']>(localStorage.getItem(USER_KEY));
  if (!accessToken || !refreshToken || !user) return null;
  return { accessToken, refreshToken, user };
}

function persist(session: Session): void {
  localStorage.setItem(ACCESS_KEY, session.accessToken);
  localStorage.setItem(REFRESH_KEY, session.refreshToken);
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

export function saveAuth(result: AuthResult): Session {
  const session: Session = {
    user: result.user,
    accessToken: result.tokens.accessToken,
    refreshToken: result.tokens.refreshToken,
  };
  persist(session);
  return session;
}

export function updateStoredUser(session: Session): Session {
  localStorage.setItem(USER_KEY, JSON.stringify(session.user));
  return session;
}

export function clearSession(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
}

export function onUnauthorized(listener: () => void): () => void {
  window.addEventListener(UNAUTHORIZED_EVENT, listener);
  return () => window.removeEventListener(UNAUTHORIZED_EVENT, listener);
}

let refreshInFlight: Promise<string | null> | null = null;

/** One refresh promise shared by every 401 that lands at the same time. */
async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = localStorage.getItem(REFRESH_KEY);
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-request-id': makeRequestId() },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) {
        clearSession();
        return null;
      }
      const payload = (await response.json()) as { data: AuthResult };
      persist({
        user: payload.data.user,
        accessToken: payload.data.tokens.accessToken,
        refreshToken: payload.data.tokens.refreshToken,
      });
      return payload.data.tokens.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  retry?: boolean;
  signal?: AbortSignal;
};

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, idempotencyKey, retry = true, signal } = options;
  const accessToken = localStorage.getItem(ACCESS_KEY);
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-request-id': makeRequestId(),
  };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new NetworkError();
  }

  if (response.status === 401 && retry) {
    const renewed = await refreshAccessToken();
    if (renewed) {
      return request<T>(path, { ...options, retry: false });
    }
  }

  const text = await response.text();
  const payload = text ? (readJson<Record<string, unknown>>(text) ?? {}) : {};

  if (!response.ok) {
    const error = payload.error as
      | { code?: string; message?: string; details?: ErrorDetail[]; requestId?: string }
      | undefined;
    throw new ApiError(
      response.status,
      error?.code ?? 'INTERNAL_ERROR',
      error?.message ?? `Request failed with ${response.status}.`,
      error?.details ?? [],
      error?.requestId ?? response.headers.get('x-request-id'),
    );
  }

  return payload as T;
}

export async function uploadFile<T>(path: string, form: FormData): Promise<T> {
  const accessToken = localStorage.getItem(ACCESS_KEY);
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-request-id': makeRequestId(),
  };
  if (accessToken) headers.authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, { method: 'POST', headers, body: form });
  } catch {
    throw new NetworkError();
  }

  if (response.status === 401) {
    const renewed = await refreshAccessToken();
    if (renewed) return uploadFile<T>(path, form);
  }

  const text = await response.text();
  const payload = text ? (readJson<Record<string, unknown>>(text) ?? {}) : {};
  if (!response.ok) {
    const error = payload.error as { code?: string; message?: string; details?: ErrorDetail[] } | undefined;
    throw new ApiError(
      response.status,
      error?.code ?? 'INTERNAL_ERROR',
      error?.message ?? `Upload failed with ${response.status}.`,
      error?.details ?? [],
    );
  }
  return payload as T;
}

export function queryString(params: Record<string, string | number | undefined | null> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
