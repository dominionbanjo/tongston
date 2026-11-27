import { ExternalLink, UploadCloud } from 'lucide-react';
import type { MediaAsset } from '@/types/api';
import { formatBytes } from '@/lib/format';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { Button } from '@/components/ui/button';

export function MediaTable({
  assets,
  loading,
  onPromote,
  promotingId,
}: {
  assets: MediaAsset[];
  loading?: boolean;
  onPromote?: (asset: MediaAsset) => void;
  promotingId?: string | null;
}) {
  const promoteButton = (asset: MediaAsset) =>
    onPromote && (asset.status === 'SHORT_TERM' || asset.status === 'FAILED') ? (
      <Button
        size="sm"
        variant="outline"
        loading={promotingId === asset.id}
        onClick={() => onPromote(asset)}
      >
        <UploadCloud /> Promote to S3
      </Button>
    ) : asset.status === 'LONG_TERM' ? (
      <span className="text-caption text-muted-foreground">Promoted</span>
    ) : null;

  const columns: Array<DataColumn<MediaAsset>> = [
    {
      key: 'file',
      header: 'File',
      primary: true,
      className: 'min-w-[220px]',
      cell: (asset) => (
        <div className="min-w-0">
          <a
            href={asset.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-full items-center gap-1 truncate font-medium text-primary hover:underline"
          >
            <span className="truncate">{asset.publicId.split('/').pop()}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
          <p className="truncate text-caption text-muted-foreground">{asset.mime}</p>
        </div>
      ),
    },
    { key: 'provider', header: 'Provider', cell: (asset) => <span className="text-label">{asset.provider}</span> },
    { key: 'status', header: 'Status', cell: (asset) => <StatusBadge status={asset.status} /> },
    { key: 'size', header: 'Size', cell: (asset) => <span className="text-muted-foreground">{formatBytes(asset.bytes)}</span> },
    {
      key: 'checksum',
      header: 'Checksum',
      mobile: false,
      cell: (asset) => <span className="hash text-muted-foreground">{asset.checksumSha256.slice(0, 12)}…</span>,
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      mobile: false,
      cell: (asset) => promoteButton(asset),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={assets}
      rowKey={(asset) => asset.id}
      loading={loading}
      mobileExtra={onPromote ? (asset) => promoteButton(asset) : undefined}
      empty={<EmptyData title="No media yet" description="Upload a PNG, PDF or plain text file to start the short term copy." />}
    />
  );
}
