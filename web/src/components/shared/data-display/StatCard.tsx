import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: 'default' | 'primary';
}) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-caption font-semibold uppercase tracking-[0.06em] text-muted-foreground">{label}</p>
          <p
            className={cn(
              'mt-1 truncate text-[24px] font-semibold leading-8 tabular-nums sm:text-[26px]',
              tone === 'primary' ? 'text-primary' : 'text-foreground',
            )}
          >
            {value}
          </p>
          {hint ? <p className="mt-0.5 text-caption text-muted-foreground">{hint}</p> : null}
        </div>
        {icon ? <div className="rounded-md bg-accent p-1.5 text-accent-foreground">{icon}</div> : null}
      </div>
    </Card>
  );
}
