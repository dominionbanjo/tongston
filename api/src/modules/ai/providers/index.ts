import { env } from '../../../core/config';
import { mockProvider } from './mock';
import { openAiProvider } from './openai';
import type { AiProvider } from './types';

let override: AiProvider | null = null;

/** Tests replace the provider with a scripted one; production never calls this. */
export function setAiProviderForTesting(provider: AiProvider | null): void {
  override = provider;
}

export function getAiProvider(): AiProvider {
  if (override) return override;
  return env.AI_PROVIDER === 'openai' ? openAiProvider : mockProvider;
}

export { ProviderError } from './types';
export type { AiProvider, SummarizeInput, SummarizeResult, SummaryLength, Tone } from './types';
