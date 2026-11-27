import { Badge, type BadgeProps } from '@/components/ui/badge';

const STATUS_VARIANTS: Record<string, BadgeProps['variant']> = {
  SUCCEEDED: 'success',
  CONFIRMED: 'success',
  LONG_TERM: 'success',
  SUCCESS: 'success',
  EARN: 'success',
  FALLBACK: 'warn',
  TIMEOUT: 'warn',
  PENDING: 'warn',
  PROMOTING: 'warn',
  CONVERT: 'info',
  SHORT_TERM: 'info',
  RUNNING: 'info',
  QUEUED: 'secondary',
  WITHDRAWN: 'secondary',
  WITHDRAW: 'secondary',
  FAILED: 'destructive',
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge variant={STATUS_VARIANTS[status] ?? 'secondary'}>{status.replace(/_/g, ' ')}</Badge>;
}
