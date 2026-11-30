import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { Skeleton } from '@/components/ui/skeleton';
import { apiUrl } from '@/lib/api-url';

function RouteFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

export function AppShell() {
  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="w-full flex-1 px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </main>
        <footer className="border-t">
          <div className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-caption text-muted-foreground sm:px-6 lg:px-8">
            <span>T-World Module Service · Ledger green</span>
            <a className="hover:text-foreground" href={apiUrl('/docs')} target="_blank" rel="noreferrer">
              OpenAPI 3.1
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
