import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import type { Content } from '@/types/api';
import { formatLatency, formatRelative } from '@/lib/format';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { Button } from '@/components/ui/button';

export function ContentTable({ items, loading }: { items: Content[]; loading?: boolean }) {
  const columns: Array<DataColumn<Content>> = [
    {
      key: 'title',
      header: 'Title',
      primary: true,
      className: 'min-w-[260px]',
      cell: (item) => (
        <div>
          <Link to={`/content/${item.id}`} className="font-medium text-foreground hover:text-primary">
            {item.title}
          </Link>
          <div className="mt-1 flex flex-wrap gap-1">
            {item.tags.map((tag) => (
              <span key={tag} className="rounded border bg-muted px-1.5 py-0.5 text-caption text-muted-foreground">
                #{tag}
              </span>
            ))}
          </div>
        </div>
      ),
    },
    { key: 'author', header: 'Author', cell: (item) => <span className="text-muted-foreground">{item.createdBy?.name ?? '—'}</span> },
    {
      key: 'updated',
      header: 'Updated',
      cell: (item) => <span className="whitespace-nowrap text-muted-foreground">{formatRelative(item.updatedAt)}</span>,
    },
    {
      key: 'run',
      header: 'Latest run',
      cell: (item) =>
        item.latestRun ? (
          <div className="flex items-center gap-2">
            <StatusBadge status={item.latestRun.status} />
            <span className="text-caption text-muted-foreground">{formatLatency(item.latestRun.latencyMs)}</span>
          </div>
        ) : (
          <span className="text-caption text-muted-foreground">No runs</span>
        ),
    },
    {
      key: 'open',
      header: '',
      align: 'right',
      mobile: false,
      cell: (item) => (
        <Button asChild variant="ghost" size="sm">
          <Link to={`/content/${item.id}`}>
            Open <ExternalLink />
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={items}
      rowKey={(item) => item.id}
      loading={loading}
      empty={<EmptyData title="No content yet" description="Create a content item to start a summary." />}
    />
  );
}
