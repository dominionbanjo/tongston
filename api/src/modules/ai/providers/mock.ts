import { env } from '../../../core/config';
import type { AiProvider, SummarizeInput, SummarizeResult } from './types';

function abortError(): Error {
  const error = new Error('The AI provider call was aborted.');
  error.name = 'AbortError';
  return error;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

const LENGTH_RULES: Record<SummarizeInput['length'], { sentences: number; maxChars: number }> = {
  short: { sentences: 2, maxChars: 480 },
  medium: { sentences: 4, maxChars: 1000 },
  long: { sentences: 6, maxChars: 1800 },
};

function sentencesOf(body: string): string[] {
  const clean = body.replace(/\s+/g, ' ').trim();
  const matches = clean.match(/[^.!?]+[.!?]+/g);
  if (matches && matches.length > 0) {
    return matches.map((sentence) => sentence.trim());
  }
  return clean ? [clean] : [];
}

function toneOpening(tone: SummarizeInput['tone']): string {
  switch (tone) {
    case 'formal':
      return 'In summary, ';
    case 'casual':
      return 'Basically, ';
    case 'persuasive':
      return 'Here is why this matters: ';
    case 'neutral':
    default:
      return '';
  }
}

function lowercaseFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/**
 * Deterministic summariser. The same content, tone and length always produce
 * the same text, which keeps tests and screenshots stable and makes the mock
 * honest: it is a real implementation of the interface, not a random string.
 */
export const mockProvider: AiProvider = {
  name: 'mock',
  async summarize(input: SummarizeInput): Promise<SummarizeResult> {
    await sleep(env.AI_MOCK_LATENCY_MS, input.signal);

    const rule = LENGTH_RULES[input.length];
    const sentences = sentencesOf(input.body).slice(0, rule.sentences);
    let body = sentences.join(' ');
    if (body.length > rule.maxChars) {
      body = `${body.slice(0, rule.maxChars).replace(/\s+\S*$/, '')}...`;
    }

    const opening = toneOpening(input.tone);
    const output = opening
      ? `${opening}${lowercaseFirst(body)}`
      : body || `A short summary of ${input.title}.`;

    return {
      output,
      provider: 'mock',
      model: 'mock-summarizer-v1',
      usage: {
        inputTokens: Math.ceil(input.body.length / 4),
        outputTokens: Math.ceil(output.length / 4),
      },
    };
  },
};
