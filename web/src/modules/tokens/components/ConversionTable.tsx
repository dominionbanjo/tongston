import { Link } from 'react-router-dom';
import type { Conversion } from '@/types/api';
import { formatDateTime, shortHash } from '@/lib/format';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { Button } from '@/components/ui/button';

export function ConversionTable({
  conversions,
  loading,
  emptyTitle = 'No conversions yet',
}: {
  conversions: Conversion[];
  loading?: boolean;
  emptyTitle?: string;
}) {
  const columns: Array<DataColumn<Conversion>> = [
    {
      key: 'asset',
      header: 'Asset',
      primary: true,
      cell: (conversion) => <span className="font-medium">{conversion.display}</span>,
    },
    {
      key: 'spent',
      header: 'Tokens spent',
      cell: (conversion) => <span className="tabular-nums text-muted-foreground">{conversion.tokensSpent}</span>,
    },
    { key: 'status', header: 'Status', cell: (conversion) => <StatusBadge status={conversion.status} /> },
    {
      key: 'remaining',
      header: 'Remaining',
      mobile: false,
      cell: (conversion) => (
        <span className={conversion.fullyWithdrawn ? 'text-muted-foreground' : 'font-medium'}>
          {conversion.remainingDisplay}
        </span>
      ),
    },
    {
      key: 'hash',
      header: 'Mock hash',
      mobile: false,
      cell: (conversion) => <span className="hash text-muted-foreground">{shortHash(conversion.txHashMock, 6)}</span>,
    },
    {
      key: 'created',
      header: 'Created',
      mobile: false,
      cell: (conversion) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(conversion.createdAt)}</span>,
    },
    {
      key: 'open',
      header: '',
      align: 'right',
      mobile: false,
      cell: (conversion) =>
        conversion.status === 'CONFIRMED' ? (
          <Button asChild size="sm" variant="ghost">
            <Link to="/wallet/withdraw">Withdraw</Link>
          </Button>
        ) : null,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={conversions}
      rowKey={(conversion) => conversion.id}
      loading={loading}
      empty={<EmptyData title={emptyTitle} description="Convert tokens to USDT or ETH to create one." />}
    />
  );
}
