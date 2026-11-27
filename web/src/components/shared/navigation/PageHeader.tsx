import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  breadcrumb,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  breadcrumb?: Array<{ label: string; to?: string }>;
  className?: string;
}) {
  return (
    <div className={cn('mb-4 sm:mb-5', className)}>
      {breadcrumb?.length ? (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-label text-muted-foreground" aria-label="Breadcrumb">
          {breadcrumb.map((item, index) => (
            <span key={`${item.label}-${index}`} className="flex items-center gap-1">
              {item.to ? (
                <Link to={item.to} className="hover:text-foreground">
                  {item.label}
                </Link>
              ) : (
                <span className="max-w-[60vw] truncate text-foreground">{item.label}</span>
              )}
              {index < breadcrumb.length - 1 ? <ChevronRight className="h-3 w-3" /> : null}
            </span>
          ))}
        </nav>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="mb-1 text-caption font-semibold uppercase tracking-[0.08em] text-primary">{eyebrow}</p>
          ) : null}
          <h1 className="break-words text-h1 font-semibold tracking-tight">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-body text-muted-foreground">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
