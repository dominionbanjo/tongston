import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ExternalLink, LogOut } from 'lucide-react';
import { tokensApi } from '@/modules/tokens/lib/tokensApi';
import { useAuth } from '@/modules/auth/AuthProvider';
import { formatTokens } from '@/lib/format';
import { apiUrl } from '@/lib/api-url';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { NAV_ITEMS } from './navItems';
import { Logo } from './Logo';

export function Sidebar() {
  const { user, isAdmin, signOut } = useAuth();
  const balance = useQuery({ queryKey: ['balance'], queryFn: tokensApi.balance });
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <aside className="sticky top-0 hidden h-dvh w-[216px] shrink-0 flex-col border-r bg-card md:flex">
      <div className="flex h-16 items-center border-b px-4">
        <Logo subtitle={isAdmin ? 'Admin console' : 'Staff workspace'} />
      </div>

      <div className="px-4 pb-2 pt-4 text-caption font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        Workspace
      </div>
      <nav className="flex flex-col gap-0.5 px-2.5">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-body transition-colors',
                isActive
                  ? 'bg-accent font-semibold text-accent-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-3 border-t p-3">
        <div className="rounded-md border bg-muted/40 px-2.5 py-2">
          <div className="flex items-center justify-between">
            <p className="text-caption uppercase tracking-[0.06em] text-muted-foreground">Token balance</p>
            <Badge variant={balance.isError ? 'destructive' : 'success'}>
              {balance.isPending ? '…' : formatTokens(balance.data?.balance ?? 0)}
            </Badge>
          </div>
          <p className="mt-1 text-[20px] font-semibold tabular-nums leading-6">
            {balance.isPending ? '—' : formatTokens(balance.data?.balance ?? 0)}
          </p>
          <NavLink to="/wallet" className="text-caption font-medium text-primary hover:underline">
            Open wallet →
          </NavLink>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-accent text-label font-semibold text-accent-foreground">
            {(user?.name ?? '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-label font-medium">{user?.name}</p>
            <p className="truncate text-caption uppercase tracking-wide text-muted-foreground">{user?.role}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut />
          </Button>
        </div>

        <a
          href={apiUrl('/docs')}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-between rounded px-1 text-caption text-muted-foreground hover:text-foreground"
        >
          API documentation
          <ExternalLink className="h-3 w-3" />
        </a>
        <div className="hidden items-center gap-1 text-caption text-muted-foreground xl:flex">
          <BookOpen className="h-3 w-3" />
          Ledger green · compact
        </div>
      </div>
    </aside>
  );
}
