import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, LogOut, Menu, UserRound } from 'lucide-react';
import { tokensApi } from '@/modules/tokens/lib/tokensApi';
import { useAuth } from '@/modules/auth/AuthProvider';
import { formatTokens } from '@/lib/format';
import { apiUrl } from '@/lib/api-url';
import { useUiStore } from '@/lib/ui-store';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Logo } from './Logo';
import { NAV_ITEMS } from './navItems';

function MobileNav() {
  const { user, isAdmin, signOut } = useAuth();
  const open = useUiStore((state) => state.mobileNavOpen);
  const setOpen = useUiStore((state) => state.setMobileNavOpen);
  const balance = useQuery({ queryKey: ['balance'], queryFn: tokensApi.balance });
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
        <Menu />
      </Button>
      <SheetContent side="left" className="flex w-[280px] flex-col p-0">
        <SheetHeader className="border-b">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Logo subtitle={isAdmin ? 'Admin console' : 'Staff workspace'} />
        </SheetHeader>
        <nav className="flex flex-col gap-0.5 px-2.5 py-3">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-body transition-colors',
                  isActive
                    ? 'bg-accent font-semibold text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
          <a
            href={apiUrl('/docs')}
            target="_blank"
            rel="noreferrer"
            className="mt-1 flex items-center justify-between rounded-md px-2.5 py-2 text-label text-muted-foreground hover:bg-muted"
          >
            API documentation <ExternalLink className="h-3 w-3" />
          </a>
        </nav>
        <div className="mt-auto space-y-3 border-t p-3">
          <div className="rounded-md border bg-muted/40 px-2.5 py-2">
            <p className="text-caption uppercase tracking-wide text-muted-foreground">Token balance</p>
            <p className="text-[20px] font-semibold tabular-nums">
              {balance.isPending ? '—' : formatTokens(balance.data?.balance ?? 0)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full border bg-accent text-label font-semibold text-accent-foreground">
              {(user?.name ?? '?').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-label font-medium">{user?.name}</p>
              <p className="truncate text-caption uppercase text-muted-foreground">{user?.role}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setOpen(false);
                signOut();
              }}
              aria-label="Sign out"
            >
              <LogOut />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Header() {
  const { user, signOut } = useAuth();
  const balance = useQuery({ queryKey: ['balance'], queryFn: tokensApi.balance });

  return (
    <header className="sticky top-0 z-30 h-16 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="flex h-full w-full items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          <MobileNav />
          <div className="md:hidden">
            <Logo compact />
          </div>
          <span className="hidden text-label text-muted-foreground md:inline">Workspace</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Badge variant="success" className="hidden tabular-nums sm:inline-flex">
            {balance.isPending ? '…' : `${formatTokens(balance.data?.balance ?? 0)} tokens`}
          </Badge>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <a href="/docs" target="_blank" rel="noreferrer">
              Docs <ExternalLink />
            </a>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Account menu">
                <UserRound />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <p className="truncate text-body font-semibold">{user?.name}</p>
                <p className="truncate text-caption font-normal text-muted-foreground">{user?.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <NavLink to="/wallet">Open wallet</NavLink>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="/docs" target="_blank" rel="noreferrer">
                  API documentation <ExternalLink className="ml-auto" />
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
