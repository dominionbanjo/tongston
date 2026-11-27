export type Tone = 'neutral' | 'formal' | 'casual' | 'persuasive';
export type SummaryLength = 'short' | 'medium' | 'long';

export type SummarizeInput = {
  title: string;
  body: string;
  tone: Tone;
  length: SummaryLength;
  signal: AbortSignal;
};

export type SummarizeResult = {
  output: string;
  provider: string;
  model: string;
  usage?: { inputTokens: number; outputTokens: number };
};

export interface AiProvider {
  readonly name: string;
  summarize(input: SummarizeInput): Promise<SummarizeResult>;
}

/**
 * A provider failure with enough information for the service to choose between
 * "retry might help" (5xx, network) and "this prompt will never work" (4xx).
 */
export class ProviderError extends Error {
  readonly statusCode: number;
  readonly retryable: boolean;

  constructor(message: string, statusCode: number, retryable: boolean) {
    super(message);
    this.name = 'ProviderError';
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}
