import { assertOwnerOrAdmin } from '../../core/auth/ownership';
import type { AuthenticatedUser } from '../../core/auth/types';
import { env } from '../../core/config';
import { AppError } from '../../core/errors';
import { buildPagination, type Pagination } from '../../core/http/respond';
import { logger } from '../../core/logger';
import { buildPrompt } from './prompts/summarize.v1';
import { getAiProvider, ProviderError } from './providers';
import { awardTokens } from '../tokens/ledger.service';
import * as repo from './repo';
import type { ListRunsQuery, SummarizeInput } from './schemas';

export type AiRunDto = {
  id: string;
  runId: string;
  contentId: string;
  userId: string;
  promptVersion: string;
  tone: string;
  length: string;
  provider: string;
  model: string | null;
  status: string;
  output: string | null;
  latencyMs: number;
  tokensAwarded: number;
  degraded: boolean;
  errorCode: string | null;
  createdAt: string;
};

export type SummarizeResponse = {
  runId: string;
  output: string;
  status: 'SUCCEEDED' | 'FALLBACK' | 'TIMEOUT';
  degraded: boolean;
  provider: string;
  model: string;
  promptVersion: string;
  latencyMs: number;
  tokensAwarded: number;
  totalTokenBalance: number;
  awardPending?: boolean;
};

function runDto(run: any): AiRunDto {
  return {
    id: String(run._id),
    runId: String(run._id),
    contentId: String(run.contentId),
    userId: String(run.userId),
    promptVersion: run.promptVersion,
    tone: run.tone,
    length: run.length,
    provider: run.provider,
    model: run.model ?? null,
    status: run.status,
    output: run.output ?? null,
    latencyMs: run.latencyMs ?? 0,
    tokensAwarded: run.tokensAwarded ?? 0,
    degraded: run.status === 'FALLBACK' || run.status === 'TIMEOUT',
    errorCode: run.errorCode ?? null,
    createdAt: new Date(run.createdAt).toISOString(),
  };
}

/** Honest extractive fallback: the opening of the real body, never invented text. */
export function extractiveFallback(title: string, body: string): string {
  const clean = body.replace(/\s+/g, ' ').trim();
  if (clean.length <= 400) {
    return clean || `No summary text was available for ${title}.`;
  }
  const window = clean.slice(0, 400);
  const lastSentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('! '), window.lastIndexOf('? '));
  if (lastSentence > 120) {
    return window.slice(0, lastSentence + 1);
  }
  return `${window.replace(/\s+\S*$/, '')}...`;
}

export async function summarize(
  user: AuthenticatedUser,
  contentId: string,
  input: SummarizeInput,
): Promise<SummarizeResponse> {
  const content = await repo.findLiveContent(contentId);
  if (!content) {
    throw AppError.notFound('Content item not found.');
  }

  const since = new Date(Date.now() - 60 * 60 * 1000);
  const recentRuns = await repo.countRunsSince(user.id, since);
  if (recentRuns >= env.AI_HOURLY_QUOTA) {
    throw new AppError(
      'AI_QUOTA_EXCEEDED',
      `You have reached the AI quota of ${env.AI_HOURLY_QUOTA} runs per hour.`,
      [{ path: 'quota', message: 'Try again later or ask an admin for a higher quota.' }],
    );
  }

  const provider = getAiProvider();
  const prompt = buildPrompt({
    title: content.title,
    body: content.body,
    tone: input.tone,
    length: input.length,
  });

  const run = await repo.createRun({
    contentId,
    userId: user.id,
    promptVersion: prompt.version,
    tone: input.tone,
    length: input.length,
    provider: provider.name,
  });
  const runId = String(run._id);
  await repo.setRunStatus(runId, 'RUNNING');

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.AI_TIMEOUT_MS);

  try {
    const result = await provider.summarize({
      title: content.title,
      body: content.body,
      tone: input.tone,
      length: input.length,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const output = result.output.trim();

    let tokensAwarded = 0;
    let awardPending = false;
    if (env.AI_TOKENS_PER_RUN > 0) {
      try {
        await awardTokens({
          userId: user.id,
          amount: env.AI_TOKENS_PER_RUN,
          source: 'AI_USAGE',
          referenceId: runId,
          idempotencyKey: `ai:${runId}`,
          metadata: { tone: input.tone, length: input.length, promptVersion: prompt.version, provider: result.provider },
        });
        tokensAwarded = env.AI_TOKENS_PER_RUN;
      } catch (error) {
        // Losing a paid summary because the bookkeeping write failed would be the
        // wrong trade. Keep the summary and let the sweeper retry the award.
        awardPending = true;
        logger.error({ err: error, runId }, 'ai award failed, leaving the run for the sweeper');
      }
    }

    await repo.finishRun(runId, {
      status: 'SUCCEEDED',
      output,
      provider: result.provider,
      model: result.model,
      latencyMs,
      tokensAwarded,
      awardedAt: tokensAwarded > 0 ? new Date() : null,
      errorCode: null,
    });

    return {
      runId,
      output,
      status: 'SUCCEEDED',
      degraded: false,
      provider: result.provider,
      model: result.model,
      promptVersion: prompt.version,
      latencyMs,
      tokensAwarded,
      totalTokenBalance: await currentBalance(user.id),
      ...(awardPending ? { awardPending: true } : {}),
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const providerError = error as ProviderError;
    const isTimeout = (error as Error)?.name === 'AbortError' || controller.signal.aborted;

    if (isTimeout) {
      const output = extractiveFallback(content.title, content.body);
      await repo.finishRun(runId, {
        status: 'TIMEOUT',
        output,
        latencyMs,
        tokensAwarded: 0,
        errorCode: 'AI_TIMEOUT',
      });
      return {
        runId,
        output,
        status: 'TIMEOUT',
        degraded: true,
        provider: provider.name,
        model: 'extractive-fallback',
        promptVersion: prompt.version,
        latencyMs,
        tokensAwarded: 0,
        totalTokenBalance: await currentBalance(user.id),
      };
    }

    if (providerError?.name === 'ProviderError' && !providerError.retryable) {
      await repo.finishRun(runId, {
        status: 'FAILED',
        output: null,
        latencyMs,
        tokensAwarded: 0,
        errorCode: 'AI_PROVIDER_ERROR',
      });
      throw new AppError(
        'AI_PROVIDER_ERROR',
        `The AI provider rejected the request (${providerError.statusCode || 'unknown'}).`,
        [{ path: 'runId', message: runId }],
      );
    }

    const output = extractiveFallback(content.title, content.body);
    await repo.finishRun(runId, {
      status: 'FALLBACK',
      output,
      latencyMs,
      tokensAwarded: 0,
      errorCode: 'AI_PROVIDER_ERROR',
    });
    logger.warn({ err: error, runId }, 'ai provider unavailable, returned fallback');
    return {
      runId,
      output,
      status: 'FALLBACK',
      degraded: true,
      provider: provider.name,
      model: 'extractive-fallback',
      promptVersion: prompt.version,
      latencyMs,
      tokensAwarded: 0,
      totalTokenBalance: await currentBalance(user.id),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function currentBalance(userId: string): Promise<number> {
  const user = await repo.findUserBalance(userId);
  return user;
}

export async function listRuns(
  user: AuthenticatedUser,
  query: ListRunsQuery,
): Promise<{ items: AiRunDto[]; pagination: Pagination }> {
  if (query.userId && user.role !== 'admin' && query.userId !== user.id) {
    throw AppError.forbidden('You can only read your own AI runs.');
  }
  const filter = repo.runFilter({
    status: query.status,
    contentId: query.contentId,
    userId: user.role === 'admin' ? query.userId : user.id,
  });
  const { items, total } = await repo.findRunPage(filter, query.page, query.limit);
  return {
    items: items.map(runDto),
    pagination: buildPagination(query.page, query.limit, total),
  };
}

export async function getRun(user: AuthenticatedUser, runId: string): Promise<AiRunDto> {
  const run = await repo.findRunById(runId);
  if (!run) {
    throw AppError.notFound('AI run not found.');
  }
  assertOwnerOrAdmin(user, run.userId, 'You can only read your own AI runs.');
  return runDto(run);
}

/**
 * Retries awards for successful runs whose bookkeeping write failed. The award
 * itself is idempotent, so a run that was actually paid is a no-op.
 */
export async function sweepUnawardedRuns(): Promise<{ awarded: number; failed: number }> {
  if (env.AI_TOKENS_PER_RUN <= 0) return { awarded: 0, failed: 0 };
  const runs = await repo.findRunsNeedingAward(20, new Date(Date.now() - 30_000));
  let awarded = 0;
  let failed = 0;

  for (const run of runs) {
    try {
      await awardTokens({
        userId: String(run.userId),
        amount: env.AI_TOKENS_PER_RUN,
        source: 'AI_USAGE',
        referenceId: String(run._id),
        idempotencyKey: `ai:${String(run._id)}`,
        metadata: { tone: run.tone, length: run.length, promptVersion: run.promptVersion, sweeper: true },
      });
      await repo.markAwarded(String(run._id), env.AI_TOKENS_PER_RUN);
      awarded += 1;
    } catch (error) {
      failed += 1;
      logger.error({ err: error, runId: String(run._id) }, 'ai award sweep failed');
    }
  }

  return { awarded, failed };
}
