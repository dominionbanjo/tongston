import type { LedgerRow } from '@/types/api';
import { formatDateTime, formatTokens } from '@/lib/format';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';

function amountOf(row: LedgerRow): string {
  if (row.unit === 'ASSET') {
    return String(row.metadata?.display ?? `${row.amount} ${row.asset ?? ''}`.trim());
  }
  const sign = row.amount > 0 ? '+' : '';
  return `${sign}${formatTokens(row.amount)}`;
}

export function LedgerTable({ rows, loading }: { rows: LedgerRow[]; loading?: boolean }) {
  const columns: Array<DataColumn<LedgerRow>> = [
    { key: 'type', header: 'Type', primary: true, cell: (row) => <StatusBadge status={row.type} /> },
    { key: 'source', header: 'Source', cell: (row) => <span className="text-muted-foreground">{row.source}</span> },
    {
      key: 'amount',
      header: 'Amount',
      cell: (row) => (
        <span className={row.amount > 0 ? 'font-semibold text-primary' : 'font-medium'}>{amountOf(row)}</span>
      ),
    },
    {
      key: 'balance',
      header: 'Balance after',
      cell: (row) => <span className="tabular-nums text-muted-foreground">{formatTokens(row.balanceAfter)}</span>,
    },
    {
      key: 'reference',
      header: 'Reference',
      mobile: false,
      cell: (row) => <span className="hash text-muted-foreground">{row.referenceId ? `${row.referenceId.slice(-8)}` : '—'}</span>,
    },
    {
      key: 'when',
      header: 'When',
      mobile: false,
      cell: (row) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(row.createdAt)}</span>,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      empty={<EmptyData title="No ledger rows" description="Run a summary, convert tokens or receive a grant." />}
    />
  );
}
