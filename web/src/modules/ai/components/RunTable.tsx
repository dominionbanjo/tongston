import { Link } from 'react-router-dom';
import type { AiRun } from '@/types/api';
import { formatDateTime, formatLatency, formatTokens } from '@/lib/format';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';

export function RunTable({
  runs,
  loading,
  showContent = false,
}: {
  runs: AiRun[];
  loading?: boolean;
  showContent?: boolean;
}) {
  const columns: Array<DataColumn<AiRun>> = [
    { key: 'status', header: 'Status', primary: true, cell: (run) => <StatusBadge status={run.status} /> },
    {
      key: 'tone',
      header: 'Tone / length',
      cell: (run) => (
        <span className="text-muted-foreground">
          {run.tone} · {run.length}
        </span>
      ),
    },
    {
      key: 'provider',
      header: 'Provider',
      cell: (run) => (
        <span className="text-muted-foreground">
          {run.provider}
          {run.model ? ` / ${run.model}` : ''}
        </span>
      ),
    },
    {
      key: 'latency',
      header: 'Latency',
      cell: (run) => <span className="tabular-nums">{formatLatency(run.latencyMs)}</span>,
    },
    {
      key: 'tokens',
      header: 'Tokens',
      cell: (run) => (
        <span className={run.tokensAwarded > 0 ? 'font-semibold text-primary' : 'text-muted-foreground'}>
          {run.tokensAwarded > 0 ? `+${formatTokens(run.tokensAwarded)}` : '0'}
        </span>
      ),
    },
    {
      key: 'when',
      header: 'When',
      mobile: false,
      cell: (run) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(run.createdAt)}</span>,
    },
    ...(showContent
      ? [
          {
            key: 'content',
            header: 'Content',
            mobile: false,
            cell: (run: AiRun) => (
              <Link to={`/content/${run.contentId}`} className="text-label text-primary hover:underline">
                {run.contentId.slice(-6)}
              </Link>
            ),
          } as DataColumn<AiRun>,
        ]
      : []),
  ];

  return (
    <DataTable
      columns={columns}
      rows={runs}
      rowKey={(run) => run.id}
      loading={loading}
      empty={<EmptyData title="No AI runs yet" description="Run a summarisation and it will appear here." />}
    />
  );
}
