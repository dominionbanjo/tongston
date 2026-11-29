import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Pagination } from '@/components/shared/navigation/Pagination';
import { ErrorState } from '@/components/shared/data-display/EmptyData';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { downloadCsv, formatLatency, todayStamp } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { RunTable } from '../components/RunTable';
import { aiApi } from '../lib/aiApi';

const STATUSES = ['QUEUED', 'RUNNING', 'SUCCEEDED', 'FALLBACK', 'TIMEOUT', 'FAILED'];

export function RunsPage() {
  usePageMeta({
    title: 'AI runs',
    description: 'Every summary run with provider, prompt version, status, latency and tokens awarded.',
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');

  const runs = useQuery({
    queryKey: ['runs', { page, status }],
    queryFn: () => aiApi.runs({ page, limit: 15, status: status === 'all' ? undefined : status }),
    placeholderData: (previous) => previous,
  });

  const items = runs.data?.items ?? [];
  const meta = runs.data?.meta;

  const exportCsv = () => {
    downloadCsv(`ai-runs-${todayStamp()}.csv`, [
      ['Run id', 'Content id', 'Status', 'Tone', 'Length', 'Provider', 'Model', 'Latency ms', 'Tokens', 'Created'],
      ...items.map((run) => [
        run.id,
        run.contentId,
        run.status,
        run.tone,
        run.length,
        run.provider,
        run.model ?? '',
        String(run.latencyMs),
        String(run.tokensAwarded),
        run.createdAt,
      ]),
    ]);
  };

  return (
    <>
      <PageHeader
        title="AI runs"
        description="Every row keeps provider, prompt version, latency and status. A timeout is data, not a missing row."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={items.length === 0}>
            <Download /> Export CSV
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[170px]" aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUSES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-caption text-muted-foreground">
              {meta ? `${meta.total ?? 0} runs` : 'Loading…'}
            </span>
          </div>
          <span className="text-caption text-muted-foreground">
            {items.length > 0
              ? `Median latency ${formatLatency(
                  items.map((run) => run.latencyMs).sort((a, b) => a - b)[Math.floor(items.length / 2)] ?? 0,
                )}`
              : null}
          </span>
        </div>

        {runs.isError ? (
          <ErrorState
            title="Runs could not load"
            description="The run history request failed."
            onRetry={() => void runs.refetch()}
          />
        ) : (
          <RunTable runs={items} loading={runs.isPending} showContent />
        )}

        {meta ? (
          <Pagination page={meta.page ?? 1} totalPages={meta.totalPages ?? 1} total={meta.total ?? 0} onPage={setPage} label="runs" />
        ) : null}
      </Card>
    </>
  );
}
