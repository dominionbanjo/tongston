import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Pagination } from '@/components/shared/navigation/Pagination';
import { ErrorState } from '@/components/shared/data-display/EmptyData';
import { StatCard } from '@/components/shared/data-display/StatCard';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatTokens } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { tokensApi } from '../lib/tokensApi';
import { LedgerTable } from '../components/LedgerTable';
import { ConversionTable } from '../components/ConversionTable';

const TYPES = ['EARN', 'CONVERT', 'WITHDRAW'];

export function WalletPage() {
  usePageMeta({
    title: 'Token wallet',
    description: 'Balance, lifetime totals, ledger history and conversions, proven against the append-only ledger.',
  });
  const [type, setType] = useState('all');
  const [page, setPage] = useState(1);
  const [conversionPage, setConversionPage] = useState(1);

  const balance = useQuery({ queryKey: ['balance'], queryFn: tokensApi.balance });
  const ledger = useQuery({
    queryKey: ['ledger', { page, type }],
    queryFn: () => tokensApi.history({ page, limit: 12, type: type === 'all' ? undefined : type }),
    placeholderData: (previous) => previous,
  });
  const conversions = useQuery({
    queryKey: ['conversions', { page: conversionPage }],
    queryFn: () => tokensApi.conversions({ page: conversionPage, limit: 10 }),
    placeholderData: (previous) => previous,
  });

  return (
    <>
      <PageHeader
        title="Token wallet"
        description="Balance is a cache of the append-only ledger. Reconcile proves the two agree."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/wallet/withdraw">
                <Landmark /> Withdraw
              </Link>
            </Button>
            <Button asChild>
              <Link to="/wallet/convert">
                <ArrowRightLeft /> Convert tokens
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {balance.isPending ? (
          Array.from({ length: 3 }).map((_, index) => <StatCard key={index} label="Loading" value="—" />)
        ) : balance.isError ? (
          <Card className="sm:col-span-2 xl:col-span-3">
            <ErrorState title="Wallet could not load" onRetry={() => void balance.refetch()} />
          </Card>
        ) : (
          <>
            <StatCard
              label="Token balance"
              value={formatTokens(balance.data?.balance ?? 0)}
              hint={`Minimum conversion ${balance.data?.minimumConversion ?? 100}`}
              tone="primary"
              icon={<Wallet className="h-4 w-4" />}
            />
            <StatCard
              label="Lifetime earned"
              value={formatTokens(balance.data?.lifetimeEarned ?? 0)}
              hint="AI awards and manual grants"
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <StatCard
              label="Converted"
              value={formatTokens(balance.data?.lifetimeConverted ?? 0)}
              hint={`${balance.data?.withdrawalCount ?? 0} withdrawals`}
              icon={<ArrowRightLeft className="h-4 w-4" />}
            />
          </>
        )}
      </div>

      <Tabs defaultValue="ledger">
        <TabsList>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="conversions">Conversions</TabsTrigger>
        </TabsList>

        <TabsContent value="ledger">
          <Card className="mt-4 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
              <Select
                value={type}
                onValueChange={(value) => {
                  setType(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[170px]" aria-label="Filter ledger by type">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {TYPES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-caption text-muted-foreground">
                {ledger.data ? `${ledger.data.meta.total ?? 0} rows` : 'Loading…'}
              </span>
            </div>
            {ledger.isError ? (
              <ErrorState description="The ledger request failed." onRetry={() => void ledger.refetch()} />
            ) : (
              <LedgerTable rows={ledger.data?.items ?? []} loading={ledger.isPending} />
            )}
            {ledger.data?.meta ? (
              <Pagination
                page={ledger.data.meta.page ?? 1}
                totalPages={ledger.data.meta.totalPages ?? 1}
                total={ledger.data.meta.total ?? 0}
                onPage={setPage}
                label="rows"
              />
            ) : null}
          </Card>
        </TabsContent>

        <TabsContent value="conversions">
          <Card className="mt-4 overflow-hidden">
            {conversions.isError ? (
              <ErrorState description="The conversion list failed." onRetry={() => void conversions.refetch()} />
            ) : (
              <ConversionTable conversions={conversions.data?.items ?? []} loading={conversions.isPending} />
            )}
            {conversions.data?.meta ? (
              <Pagination
                page={conversions.data.meta.page ?? 1}
                totalPages={conversions.data.meta.totalPages ?? 1}
                total={conversions.data.meta.total ?? 0}
                onPage={setConversionPage}
                label="conversions"
              />
            ) : null}
          </Card>
        </TabsContent>
      </Tabs>

      <p className="mt-3 text-caption text-muted-foreground">
        The ledger is append only. A withdrawal writes an asset row and leaves the token balance unchanged,
        so the audit trail covers the whole lifecycle without moving tokens twice.
      </p>
    </>
  );
}
