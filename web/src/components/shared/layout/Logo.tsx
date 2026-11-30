import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function Logo({
  compact = false,
  className,
  to = '/content',
  subtitle = 'Admin console',
}: {
  compact?: boolean;
  className?: string;
  to?: string;
  subtitle?: string;
}) {
  return (
    <Link to={to} className={cn('flex items-center gap-2.5', className)}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-[15px] font-bold text-primary-foreground shadow-card">
        T
      </div>
      {!compact ? (
        <div className="min-w-0">
          <p className="truncate text-h3 font-semibold leading-5 tracking-tight">T-World</p>
          <p className="truncate text-caption text-muted-foreground">{subtitle}</p>
        </div>
      ) : null}
    </Link>
  );
}
