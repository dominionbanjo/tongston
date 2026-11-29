import { assertOwnerOrAdmin } from '../../core/auth/ownership';
import type { AuthenticatedUser } from '../../core/auth/types';
import { AppError } from '../../core/errors';
import { buildPagination } from '../../core/http/respond';
import type { Pagination } from '../../core/http/respond';
import * as repo from './repo';
import type { CreateContentInput, ListContentQuery, UpdateContentInput } from './schemas';

function authorDto(createdBy: any): { id: string; name?: string; email?: string } | null {
  if (!createdBy) return null;
  if (typeof createdBy === 'string') return { id: createdBy };
  const id = createdBy._id ?? createdBy.id;
  return { id: String(id), name: createdBy.name, email: createdBy.email };
}

export type ContentDto = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdBy: { id: string; name?: string; email?: string } | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  latestRun?: Record<string, unknown> | null;
};

function runDto(run: any): Record<string, unknown> | null {
  if (!run) return null;
  return {
    id: String(run._id),
    status: run.status,
    tone: run.tone,
    length: run.length,
    provider: run.provider,
    model: run.model ?? null,
    output: run.output ?? null,
    latencyMs: run.latencyMs ?? 0,
    tokensAwarded: run.tokensAwarded ?? 0,
    errorCode: run.errorCode ?? null,
    createdAt: new Date(run.createdAt).toISOString(),
  };
}

export function toContentDto(doc: any, latestRun?: any): ContentDto {
  return {
    id: String(doc._id ?? doc.id),
    title: doc.title,
    body: doc.body,
    tags: doc.tags ?? [],
    createdBy: authorDto(doc.createdBy),
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt).toISOString() : null,
    ...(latestRun !== undefined ? { latestRun: runDto(latestRun) } : {}),
  };
}

export async function createContent(
  user: AuthenticatedUser,
  input: CreateContentInput,
): Promise<ContentDto> {
  const created = await repo.insertContent({
    title: input.title,
    body: input.body,
    tags: input.tags,
    createdBy: user.id,
  });
  const stored = await repo.findLiveContentById(String(created._id));
  return toContentDto(stored);
}

export async function listContent(
  query: ListContentQuery,
): Promise<{ items: ContentDto[]; pagination: Pagination }> {
  const filter = repo.buildContentFilter(query);
  const { items, total } = await repo.findContentPage(filter, {
    page: query.page,
    limit: query.limit,
    sort: query.sort,
  });

  const latestRuns = await repo.findLatestRuns(items.map((item) => String(item._id)));

  return {
    items: items.map((item) => toContentDto(item, latestRuns.get(String(item._id)) ?? null)),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getContent(id: string): Promise<ContentDto> {
  const content = await repo.findLiveContentById(id);
  if (!content) {
    throw AppError.notFound('Content item not found.');
  }
  const latestRun = await repo.findLatestRun(id);
  return toContentDto(content, latestRun);
}

export async function updateContent(
  id: string,
  user: AuthenticatedUser,
  input: UpdateContentInput,
): Promise<ContentDto> {
  const existing = await repo.findLiveContentById(id);
  if (!existing) {
    throw AppError.notFound('Content item not found.');
  }

  // Ownership is checked here, in the service, not only on the route.
  assertOwnerOrAdmin(user, existing.createdBy?._id ?? existing.createdBy, 'You can only edit content you created.');

  const updated = await repo.updateLiveContent(id, input as Record<string, unknown>);
  if (!updated) {
    throw AppError.notFound('Content item not found.');
  }
  return toContentDto(updated);
}

export async function softDeleteContent(id: string): Promise<{ id: string; deletedAt: string }> {
  const deleted = await repo.softDeleteContent(id);
  if (!deleted) {
    throw AppError.notFound('Content item not found.');
  }
  return { id: String(deleted._id), deletedAt: new Date(deleted.deletedAt).toISOString() };
}
