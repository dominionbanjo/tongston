import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type DataColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  mobile?: boolean;
  primary?: boolean;
  align?: 'left' | 'right';
};

type DataTableProps<T> = {
  columns: Array<DataColumn<T>>;
  rows: T[];
  rowKey: (row: T) => string;
  rowHref?: (row: T) => string;
  mobileExtra?: (row: T) => ReactNode;
  loading?: boolean;
  empty?: ReactNode;
  skeletonRows?: number;
  className?: string;
};

/**
 * One table component for every screen: a real table from md upwards and a
 * stacked card list on small screens, so no list requires horizontal scrolling
 * on a phone. Columns can opt out of the mobile card with `mobile: false`.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  rowHref,
  mobileExtra,
  loading = false,
  empty = null,
  skeletonRows = 6,
  className,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="space-y-2 p-4">
        {Array.from({ length: skeletonRows }).map((_, row) => (
          <div key={row} className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((__, column) => (
              <Skeleton key={column} className={cn('h-4', column === 0 ? 'w-3/4' : 'w-1/2')} />
            ))}
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) return <>{empty}</>;

  const mobileColumns = columns.filter((column) => column.mobile !== false);
  const primary = mobileColumns.find((column) => column.primary) ?? mobileColumns[0];
  const secondary = mobileColumns.filter((column) => column !== primary);

  return (
    <div className={className}>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column.key} className={cn(column.align === 'right' && 'text-right', column.className)}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(column.align === 'right' && 'text-right', column.className)}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="divide-y md:hidden">
        {rows.map((row) => (
          <div key={rowKey(row)} className="px-4 py-3">
            {primary ? (
              <div className="mb-1.5 flex items-start justify-between gap-2">
                <div className="min-w-0 text-body font-medium">
                  {rowHref ? (
                    <Link to={rowHref(row)} className="hover:text-primary">
                      {primary.cell(row)}
                    </Link>
                  ) : (
                    primary.cell(row)
                  )}
                </div>
              </div>
            ) : null}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              {secondary.map((column) => (
                <div key={column.key} className="min-w-0">
                  <dt className="text-caption uppercase tracking-wide text-muted-foreground">{column.header}</dt>
                  <dd className="truncate text-label">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
            {mobileExtra ? <div className="mt-2 flex justify-end">{mobileExtra(row)}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
