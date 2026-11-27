import { env } from '../../../core/config';
import { buildPrompt } from '../prompts/summarize.v1';
import { ProviderError, type AiProvider, type SummarizeInput, type SummarizeResult } from './types';

type ResponsesPayload = {
  output_text?: string;
  output?: Array<{
    content?: Array<{ type?: string; text?: string }>;
  }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { message?: string };
};

function extractText(payload: ResponsesPayload): string {
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const parts: string[] = [];
  for (const item of payload.output ?? []) {
    for (const part of item.content ?? []) {
      if (typeof part.text === 'string' && part.text.trim()) parts.push(part.text.trim());
    }
  }
  return parts.join(' ').trim();
}

async function callOnce(input: SummarizeInput): Promise<SummarizeResult> {
  const prompt = buildPrompt(input);
  let response: Response;
  try {
    response = await fetch(`${env.OPENAI_BASE_URL.replace(/\/$/, '')}/responses`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL,
        input: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      }),
      signal: input.signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    throw new ProviderError(`OpenAI request failed: ${(error as Error).message}`, 0, true);
  }

  const payload = (await response.json().catch(() => ({}))) as ResponsesPayload;

  if (!response.ok) {
    const retryable = response.status === 429 || response.status >= 500;
    throw new ProviderError(
      payload.error?.message ?? `OpenAI returned ${response.status}.`,
      response.status,
      retryable,
    );
  }

  const output = extractText(payload);
  if (!output) {
    throw new ProviderError('OpenAI returned an empty summary.', 502, true);
  }

  return {
    output,
    provider: 'openai',
    model: env.OPENAI_MODEL,
    usage: {
      inputTokens: payload.usage?.input_tokens ?? 0,
      outputTokens: payload.usage?.output_tokens ?? 0,
    },
  };
}

/**
 * Real provider behind the same interface as the mock. One retry on a 429, a
 * 5xx or a network reset; a 4xx is surfaced immediately because the same prompt
 * will fail again. The caller owns the 10 second AbortController.
 */
export const openAiProvider: AiProvider = {
  name: 'openai',
  async summarize(input: SummarizeInput): Promise<SummarizeResult> {
    if (!env.OPENAI_API_KEY) {
      throw new ProviderError('OPENAI_API_KEY is not configured.', 500, true);
    }

    try {
      return await callOnce(input);
    } catch (error) {
      const providerError = error as ProviderError;
      if (providerError?.name === 'ProviderError' && providerError.retryable && !input.signal.aborted) {
        return callOnce(input);
      }
      throw error;
    }
  },
};
