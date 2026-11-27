import type { SummaryLength, Tone } from '../providers/types';

export const PROMPT_VERSION = 'summarize.v1';

const TONE_GUIDE: Record<Tone, string> = {
  neutral: 'Keep the tone neutral and factual.',
  formal: 'Use a formal, professional register.',
  casual: 'Use a relaxed, conversational register.',
  persuasive: 'Make the summary persuasive without inventing facts.',
};

const LENGTH_GUIDE: Record<SummaryLength, string> = {
  short: 'Write at most two sentences.',
  medium: 'Write at most four sentences.',
  long: 'Write at most six sentences.',
};

export function buildPrompt(input: { title: string; body: string; tone: Tone; length: SummaryLength }): {
  version: string;
  system: string;
  user: string;
} {
  return {
    version: PROMPT_VERSION,
    system: [
      'You summarise engineering content for an internal admin tool.',
      'Only use facts present in the supplied text.',
      'Return plain text, no markdown, no preamble.',
      TONE_GUIDE[input.tone],
      LENGTH_GUIDE[input.length],
    ].join(' '),
    user: `Title: ${input.title}\n\nContent:\n${input.body}`,
  };
}
