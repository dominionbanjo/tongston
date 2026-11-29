import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRightLeft, Info } from 'lucide-react';
import type { ConversionResult } from '@/types/api';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { FormField } from '@/components/shared/form/FormField';
import { StatusBadge } from '@/components/shared/data-display/StatusBadge';
import { formatTokens, previewReceive } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { cn } from '@/lib/utils';
import { tokensApi } from '../lib/tokensApi';

const ASSETS = [
  { key: 'MOCK_USDT', label: 'MOCK USDT', decimals: 2 },
  { key: 'MOCK_ETH', label: 'MOCK ETH', decimals: 6 },
];

function newIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `convert-${Date.now()}-${Math.random()}`;
}

export function ConvertPage() {
  usePageMeta({
    title: 'Convert tokens',
    description: 'Convert tokens to mock USDT or ETH with an exact receive preview and a single-use conversion record.',
  });
  const client = useQueryClient();
  const [asset, setAsset] = useState<'MOCK_USDT' | 'MOCK_ETH'>('MOCK_USDT');
  const [amount, setAmount] = useState('100');
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [result, setResult] = useState<ConversionResult | null>(null);

  useEffect(() => {
    setIdempotencyKey(newIdempotencyKey());
  }, [asset, amount]);

  const balance = useQuery({ queryKey: ['balance'], queryFn: tokensApi.balance });
  const rate = balance.data?.rates[asset] ?? (asset === 'MOCK_USDT' ? 100 : 20000);
  const minimum = balance.data?.minimumConversion ?? 100;
  const available = balance.data?.balance ?? 0;
  const parsed = Number(amount);
  const validNumber = Number.isFinite(parsed) && Number.isInteger(parsed) && parsed > 0;
  const receive = useMemo(
    () => (validNumber ? previewReceive(parsed, rate, asset) : asset === 'MOCK_ETH' ? '0.000000' : '0.00'),
    [validNumber, parsed, rate, asset],
  );

  const blockedReason = !validNumber
    ? 'Enter a whole number of tokens.'
    : parsed < minimum
      ? `The minimum conversion is ${minimum} tokens.`
      : parsed > available
        ? 'The amount is higher than your balance.'
        : null;

  const convert = useMutation({
    mutationFn: () => tokensApi.convert({ toAsset: asset, amount: parsed }, idempotencyKey),
    onSuccess: async (data) => {
      setResult(data);
      setIdempotencyKey(newIdempotencyKey());
      toast.success(`Converted ${formatTokens(data.tokensSpent)} tokens to ${data.display}`);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['balance'] }),
        client.invalidateQueries({ queryKey: ['ledger'] }),
        client.invalidateQueries({ queryKey: ['conversions'] }),
      ]);
    },
    onError: (error) => toast.error((error as Error).message),
  });

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: 'Wallet', to: '/wallet' }, { label: 'Convert' }]}
        title="Convert tokens"
        description="Conversion is one way inside this build. The debit commits with the ledger row and cannot be reversed."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Convert</CardTitle>
            <CardDescription>Choose the asset, then review the exact receive amount.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <span className="field-label">Asset</span>
              <div className="grid grid-cols-2 gap-2">
                {ASSETS.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setAsset(option.key as typeof asset)}
                    className={cn(
                      'rounded-md border px-3 py-2 text-left transition-colors',
                      asset === option.key
                        ? 'border-primary bg-accent text-accent-foreground'
                        : 'border-border bg-background hover:bg-muted/50',
                    )}
                  >
                    <p className="text-label font-semibold">{option.label}</p>
                    <p className="text-caption text-muted-foreground">{option.decimals} decimal places</p>
                  </button>
                ))}
              </div>
            </div>

            <FormField
              label={`Amount in tokens (minimum ${minimum})`}
              htmlFor="convert-amount"
              hint={`Available balance ${formatTokens(available)} tokens`}
              error={blockedReason ?? undefined}
            >
              <Input
                id="convert-amount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ''))}
              />
            </FormField>

            <div className="flex items-start gap-2 rounded-md border border-warn/20 bg-warn-soft px-2.5 py-2 text-caption text-warn">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                The conversion debits the token balance immediately. It starts as PENDING and a settlement job
                marks it CONFIRMED about a second later.
              </span>
            </div>

            <Button
              className="w-full sm:w-auto"
              loading={convert.isPending}
              disabled={Boolean(blockedReason)}
              onClick={() => convert.mutate()}
            >
              <ArrowRightLeft /> Convert tokens
            </Button>

            {result ? (
              <div className="rounded-md border bg-muted/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-label font-semibold">Conversion created</p>
                  <StatusBadge status={result.status} />
                </div>
                <dl className="mt-2 grid gap-2 text-label sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Receive</dt>
                    <dd className="font-medium">{result.display}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Tokens spent</dt>
                    <dd className="tabular-nums">{formatTokens(result.tokensSpent)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">Mock transaction hash</dt>
                    <dd className="hash break-all">{result.txHashMock}</dd>
                  </div>
                </dl>
                <Button asChild variant="outline" size="sm" className="mt-2">
                  <Link to="/wallet/withdraw">Go to withdraw</Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Review</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-body">
            <Row label="Available balance" value={`${formatTokens(available)} tokens`} />
            <Row label="Tokens spent" value={validNumber ? formatTokens(parsed) : '—'} />
            <Row label="Exchange rate" value={`${formatTokens(rate)} tokens per ${asset.replace('MOCK_', '')}`} />
            <Separator />
            <Row label="You receive" value={`${receive} ${asset}`} strong />
            <Row label="Status" value={<Badge variant="warn">PENDING</Badge>} />
            <p className="pt-1 text-caption text-muted-foreground">
              The mock hash is generated before commit, so the ledger, the conversion and the hash always agree.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Row({ label, value, strong = false }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? 'text-right font-semibold text-primary' : 'text-right font-medium'}>{value}</span>
    </div>
  );
}
