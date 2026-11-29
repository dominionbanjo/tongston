import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Landmark, ShieldCheck } from 'lucide-react';
import type { WithdrawResult } from '@/types/api';
import { ApiError } from '@/lib/api-client';
import { formatDateTime, formatTokens, shortHash } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormField } from '@/components/shared/form/FormField';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { CopyButton } from '@/components/shared/data-display/CopyButton';
import { tokensApi } from '../lib/tokensApi';

const NETWORKS = [
  { key: 'ethereum', label: 'Ethereum' },
  { key: 'polygon', label: 'Polygon' },
  { key: 'tron', label: 'Tron' },
];

export function WithdrawPage() {
  usePageMeta({
    title: 'Withdraw assets',
    description: 'Withdraw a confirmed conversion to a mock network and copy the original transaction hash.',
  });
  const client = useQueryClient();
  const [conversionId, setConversionId] = useState('');
  const [network, setNetwork] = useState('ethereum');
  const [result, setResult] = useState<WithdrawResult | null>(null);

  const conversions = useQuery({
    queryKey: ['conversions', { status: 'CONFIRMED' }],
    queryFn: () => tokensApi.conversions({ status: 'CONFIRMED', limit: 50 }),
  });
  const withdrawn = useQuery({
    queryKey: ['conversions', { status: 'WITHDRAWN' }],
    queryFn: () => tokensApi.conversions({ status: 'WITHDRAWN', limit: 1 }),
  });

  const available = conversions.data?.items ?? [];
  const selected = available.find((conversion) => conversion.id === conversionId) ?? available[0];

  useEffect(() => {
    if (!conversionId && available[0]) setConversionId(available[0].id);
  }, [available, conversionId]);

  const withdraw = useMutation({
    mutationFn: () => tokensApi.withdraw({ conversionId: selected?.id ?? '', network }),
    onSuccess: async (data) => {
      setResult(data);
      toast.success(`Withdrawn ${data.display}`);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['conversions'] }),
        client.invalidateQueries({ queryKey: ['balance'] }),
        client.invalidateQueries({ queryKey: ['ledger'] }),
      ]);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        toast.error(error.message);
      } else {
        toast.error((error as Error).message);
      }
    },
  });

  const lastWithdrawal = result ?? withdrawn.data?.items[0] ?? null;

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: 'Wallet', to: '/wallet' }, { label: 'Withdraw' }]}
        title="Withdraw converted assets"
        description="Only CONFIRMED conversions can be withdrawn. A second attempt returns the original hash, so the call is safe to retry."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Withdrawal</CardTitle>
            <CardDescription>Pick a settled conversion and a network.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {available.length === 0 ? (
              <EmptyData
                title="No confirmed conversions"
                description="Convert tokens first. A conversion settles from PENDING to CONFIRMED in about a second."
                action={
                  <Button asChild>
                    <Link to="/wallet/convert">Convert tokens</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <FormField label="Conversion" htmlFor="withdraw-conversion">
                  <Select value={selected?.id ?? ''} onValueChange={setConversionId}>
                    <SelectTrigger id="withdraw-conversion">
                      <SelectValue placeholder="Choose a conversion" />
                    </SelectTrigger>
                    <SelectContent>
                      {available.map((conversion) => (
                        <SelectItem key={conversion.id} value={conversion.id}>
                          {conversion.display} · {conversion.tokensSpent} tokens · {shortHash(conversion.txHashMock, 4)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                <FormField label="Network" htmlFor="withdraw-network">
                  <Select value={network} onValueChange={setNetwork}>
                    <SelectTrigger id="withdraw-network">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {NETWORKS.map((item) => (
                        <SelectItem key={item.key} value={item.key}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>

                {selected ? (
                  <dl className="grid gap-2 rounded-md border bg-muted/30 p-3 text-label sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Amount</dt>
                      <dd className="font-semibold">{selected.display}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Tokens spent</dt>
                      <dd className="tabular-nums">{formatTokens(selected.tokensSpent)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Conversion status</dt>
                      <dd>
                        <StatusBadge status={selected.status} />
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-muted-foreground">Mock hash</dt>
                      <dd className="hash truncate">{selected.txHashMock}</dd>
                    </div>
                  </dl>
                ) : null}

                <div className="flex items-start gap-2 rounded-md border border-warn/20 bg-warn-soft px-2.5 py-2 text-caption text-warn">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    The withdraw step writes a WITHDRAW ledger row with unit ASSET and leaves the token balance
                    unchanged. Replaying returns 409 with the original hash.
                  </span>
                </div>

                <Button
                  loading={withdraw.isPending}
                  disabled={!selected}
                  onClick={() => withdraw.mutate()}
                  className="w-full sm:w-auto"
                >
                  <Landmark /> Confirm withdrawal
                </Button>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Last withdrawal</CardTitle>
            <CardDescription>Copyable hash and network from the latest success.</CardDescription>
          </CardHeader>
          <CardContent>
            {lastWithdrawal ? (
              <div className="space-y-2.5 text-body">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <Badge variant="success">SUCCESS</Badge>
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Network</span>
                  <span className="font-medium">{lastWithdrawal.network ?? 'Ethereum'}</span>
                </div>
                <div>
                  <p className="text-muted-foreground">Mock transaction hash</p>
                  <p className="hash mt-1 break-all">{lastWithdrawal.txHashMock}</p>
                  <div className="mt-1">
                    <CopyButton value={lastWithdrawal.txHashMock} label="Copy hash" />
                  </div>
                </div>
                {'withdrawnAt' in lastWithdrawal && lastWithdrawal.withdrawnAt ? (
                  <div className="flex items-center justify-between text-label">
                    <span className="text-muted-foreground">Withdrawn</span>
                    <span>{formatDateTime(lastWithdrawal.withdrawnAt)}</span>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-label text-muted-foreground">
                No withdrawal yet. Confirm one and the hash appears here.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
