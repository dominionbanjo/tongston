import { useDeferredValue, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, ShieldCheck } from 'lucide-react';
import type { ReconcileReport, UserRow } from '@/types/api';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Pagination } from '@/components/shared/navigation/Pagination';
import { DataTable, type DataColumn } from '@/components/shared/data-display/DataTable';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { ErrorState } from '@/components/shared/data-display/EmptyData';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatDateTime, formatTokens } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { adminApi } from '../lib/adminApi';
import { GrantTokensDialog } from '../components/GrantTokensDialog';

export function UsersPage() {
  usePageMeta({
    title: 'Users',
    description: 'Admin user list with balances, roles, manual token grants and a ledger reconcile check.',
  });
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [grantUser, setGrantUser] = useState<UserRow | null>(null);
  const [report, setReport] = useState<ReconcileReport | null>(null);
  const deferred = useDeferredValue(query);

  const users = useQuery({
    queryKey: ['users', { page, q: deferred, role }],
    queryFn: () =>
      adminApi.users({ page, limit: 20, q: deferred || undefined, role: role === 'all' ? undefined : role }),
    placeholderData: (previous) => previous,
  });

  const reconcile = useMutation({
    mutationFn: () => adminApi.reconcile(),
    onSuccess: (data) => {
      setReport(data);
      if (data.ok) toast.success('Reconcile found zero drift');
      else toast.error(`Reconcile found drift on ${data.drift.length} account(s)`);
    },
    onError: (error) => toast.error((error as Error).message),
  });

  const columns: Array<DataColumn<UserRow>> = [
    {
      key: 'name',
      header: 'User',
      primary: true,
      cell: (user) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-caption text-muted-foreground">{user.email}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (user) => <StatusBadge status={user.role.toUpperCase()} /> },
    {
      key: 'balance',
      header: 'Balance',
      cell: (user) => <span className="font-semibold tabular-nums">{formatTokens(user.tokenBalance)}</span>,
    },
    {
      key: 'created',
      header: 'Created',
      mobile: false,
      cell: (user) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(user.createdAt)}</span>,
    },
    {
      key: 'action',
      header: '',
      align: 'right',
      mobile: false,
      cell: (user) => (
        <Button size="sm" variant="outline" onClick={() => setGrantUser(user)}>
          Grant tokens
        </Button>
      ),
    },
  ];

  const meta = users.data?.meta;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="Users"
        description="Balances, roles and manual grants. The reconcile action proves every cached balance from the ledger."
        actions={
          <Button variant="outline" loading={reconcile.isPending} onClick={() => reconcile.mutate()}>
            <ShieldCheck /> Reconcile
          </Button>
        }
      />

      {report ? (
        <Card className="mb-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant={report.ok ? 'success' : 'destructive'}>{report.ok ? 'ZERO DRIFT' : 'DRIFT FOUND'}</Badge>
              <span className="text-label text-muted-foreground">
                {report.usersChecked} accounts checked · {formatDateTime(report.checkedAt)}
              </span>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setReport(null)}>
              Dismiss
            </Button>
          </div>
          {!report.ok ? (
            <div className="mt-2 overflow-x-auto">
              <table className="table-base mt-1">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Cached</th>
                    <th>Ledger</th>
                    <th>Delta</th>
                  </tr>
                </thead>
                <tbody>
                  {report.drift.map((row) => (
                    <tr key={row.userId}>
                      <td>{row.email}</td>
                      <td className="tabular-nums">{row.cachedBalance}</td>
                      <td className="tabular-nums">{row.ledgerBalance}</td>
                      <td className="tabular-nums text-destructive">{row.delta}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search users"
              className="pl-8"
              placeholder="Search name or email…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <Select
            value={role}
            onValueChange={(value) => {
              setRole(value);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-[150px]" aria-label="Filter by role">
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              <SelectItem value="admin">admin</SelectItem>
              <SelectItem value="user">user</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {users.isError ? (
          <ErrorState description="The user list request failed." onRetry={() => void users.refetch()} />
        ) : (
          <DataTable
            columns={columns}
            rows={users.data?.items ?? []}
            rowKey={(user) => user.id}
            loading={users.isPending}
            mobileExtra={(user) => (
              <Button size="sm" variant="outline" onClick={() => setGrantUser(user)}>
                Grant tokens
              </Button>
            )}
          />
        )}

        {meta ? (
          <Pagination page={meta.page ?? 1} totalPages={meta.totalPages ?? 1} total={meta.total ?? 0} onPage={setPage} label="users" />
        ) : null}
      </Card>

      <GrantTokensDialog user={grantUser} onClose={() => setGrantUser(null)} />
    </>
  );
}
