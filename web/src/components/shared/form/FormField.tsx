import type { ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <Label htmlFor={htmlFor} className="block">
          {label}
        </Label>
      ) : null}
      {children}
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
      {!error && hint ? <p className="text-caption text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
