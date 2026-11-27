import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Sparkles } from 'lucide-react';
import type { AiRun, Balance, SummarizeResult } from '@/types/api';
import { ApiError } from '@/lib/api-client';
import { formatLatency, formatTokens } from '@/lib/format';
import { queryKeys } from '@/lib/query-client';
import { aiApi } from '../lib/aiApi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormField } from '@/components/shared/form/FormField';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';

const TONES = [
  { key: 'neutral', label: 'Neutral' },
  { key: 'formal', label: 'Formal' },
  { key: 'casual', label: 'Casual' },
  { key: 'persuasive', label: 'Persuasive' },
];

type ShownRun = {
  status: AiRun['status'] | SummarizeResult['status'];
  output: string | null;
  latencyMs: number;
  tokensAwarded: number;
  degraded?: boolean;
  provider?: string;
  model?: string | null;
  promptVersion?: string;
  awardPending?: boolean;
};

function toShown(run: AiRun | SummarizeResult | null | undefined): ShownRun | null {
  if (!run) return null;
  return {
    status: run.status,
    output: run.output,
    latencyMs: run.latencyMs,
    tokensAwarded: run.tokensAwarded,
    degraded: run.degraded,
    provider: run.provider,
    model: run.model,
    promptVersion: run.promptVersion,
    awardPending: 'awardPending' in run ? run.awardPending : undefined,
  };
}

export function AiPanel({ contentId, latestRun }: { contentId: string; latestRun?: AiRun | null }) {
  const client = useQueryClient();
  const [tone, setTone] = useState('neutral');
  const [length, setLength] = useState('short');
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<SummarizeResult | null>(null);

  const run = useMutation({
    mutationFn: () => aiApi.summarize(contentId, { tone, length }),
    onSuccess: async (data) => {
      setResult(data);
      client.setQueryData<Balance>(queryKeys.balance, (previous) =>
        previous ? { ...previous, balance: data.totalTokenBalance } : previous,
      );
      await Promise.all([
        client.invalidateQueries({ queryKey: ['content', contentId] }),
        client.invalidateQueries({ queryKey: ['runs'] }),
        client.invalidateQueries({ queryKey: queryKeys.balance }),
      ]);
    },
  });

  useEffect(() => {
    if (!run.isPending) return;
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((Date.now() - started) / 1000), 100);
    return () => window.clearInterval(timer);
  }, [run.isPending]);

  const shown = toShown(result ?? latestRun);
  const error = run.error instanceof ApiError ? run.error : null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>AI summary</CardTitle>
        <Badge>5 tokens</Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <span className="field-label">Tone</span>
          <div className="grid grid-cols-2 gap-1 rounded-md border bg-background p-0.5">
            {TONES.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setTone(option.key)}
                className={
                  tone === option.key
                    ? 'rounded bg-accent px-2 py-1 text-label font-semibold text-accent-foreground'
                    : 'rounded px-2 py-1 text-label text-muted-foreground hover:text-foreground'
                }
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <FormField label="Length" htmlFor="ai-length">
          <Select value={length} onValueChange={setLength}>
            <SelectTrigger id="ai-length">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="short">Short · 2 sentences</SelectItem>
              <SelectItem value="medium">Medium · 4 sentences</SelectItem>
              <SelectItem value="long">Long · 6 sentences</SelectItem>
            </SelectContent>
          </Select>
        </FormField>

        <Button className="w-full" loading={run.isPending} onClick={() => run.mutate()}>
          <Sparkles />
          {run.isPending ? `Summarising… ${elapsed.toFixed(1)}s` : 'Run summarisation'}
        </Button>

        {error ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/10 px-2.5 py-2 text-label text-destructive">
            <p className="font-medium">{error.message}</p>
            <p className="mt-0.5 text-caption">{error.code}</p>
          </div>
        ) : null}

        {shown && !run.isPending ? (
          <div className="rounded-md border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <StatusBadge status={shown.status} />
              <span className="text-caption text-muted-foreground">{formatLatency(shown.latencyMs)}</span>
            </div>
            {shown.output ? (
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-5 text-foreground/90">{shown.output}</p>
            ) : (
              <p className="mt-2 text-label text-muted-foreground">No output was stored for this run.</p>
            )}

            {shown.status !== 'SUCCEEDED' ? (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-warn/20 bg-warn-soft px-2 py-1.5 text-caption text-warn">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div>
                  <p className="font-semibold">Degraded: no tokens were awarded.</p>
                  <p>
                    {shown.status === 'TIMEOUT'
                      ? 'The provider passed the 10 second cap. The text above is an extractive fallback built from the content.'
                      : 'The provider could not complete the run. The reward is only paid for a successful provider run.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between border-t pt-2 text-label">
                <span className="text-muted-foreground">Tokens awarded</span>
                <Badge variant="success">+{formatTokens(shown.tokensAwarded)}</Badge>
              </div>
            )}

            {shown.awardPending ? (
              <p className="mt-1 text-caption text-warn">
                The award is pending and the sweeper will retry it.
              </p>
            ) : null}
            <p className="mt-1.5 text-caption text-muted-foreground">
              {shown.provider ?? 'mock'} · {shown.model ?? '—'} · {shown.promptVersion ?? 'summarize.v1'}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
