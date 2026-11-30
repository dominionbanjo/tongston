import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '../AuthProvider';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { usePageMeta } from '@/lib/use-page-meta';

const ACCOUNT_TYPES = [
  {
    type: 'admin',
    label: 'Admin',
    title: 'Admin console',
    description: 'Content, AI runs, media, users and the full token ledger.',
    icon: ShieldCheck,
    badge: 'Full access',
  },
  {
    type: 'staff',
    label: 'Staff',
    title: 'Staff workspace',
    description: 'Content, AI summaries and your own token wallet.',
    icon: UserRound,
    badge: 'Personal wallet',
  },
] as const;

export function AccountTypePage() {
  const { session } = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  usePageMeta({
    title: 'Choose how you sign in',
    description: 'Pick the Admin or Staff account type you want to review. The next screen shows the sign-in for that role.',
    noIndex: true,
  });

  if (session) {
    const target = from && !['/', '/welcome', '/login'].includes(from) ? from : '/content';
    return <Navigate to={target} replace />;
  }

  return (
    <div className="flex min-h-dvh flex-col items-center bg-background px-4 py-8 sm:justify-center sm:py-12">
      <div className="mb-6 flex w-full max-w-[680px]">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-label text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to overview
        </Link>
      </div>

      <div className="flex w-full max-w-[680px] flex-col items-center text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-primary text-lg font-bold text-primary-foreground shadow-card">
          T
        </div>
        <p className="text-caption font-semibold uppercase tracking-[0.1em] text-primary">T-World</p>
        <h1 className="mt-1 text-h1 font-semibold tracking-tight sm:text-display">Choose how you sign in</h1>
        <p className="mt-1 max-w-md text-body text-muted-foreground">
          Pick the account type you use. The next screen shows the right sign-in for that role.
        </p>
      </div>

      <div className="mt-6 grid w-full max-w-[680px] gap-3 sm:grid-cols-2">
        {ACCOUNT_TYPES.map((account) => (
          <Link
            key={account.type}
            to={`/login?type=${account.type}`}
            state={{ from }}
            className="group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card className="flex h-full flex-col p-4 transition-colors group-hover:border-primary group-hover:bg-accent/40">
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <account.icon className="h-4 w-4" />
                </div>
                <Badge variant="secondary">{account.badge}</Badge>
              </div>
              <p className="mt-3 text-h3 font-semibold">{account.title}</p>
              <p className="mt-1 flex-1 text-label text-muted-foreground">{account.description}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-label font-medium text-primary">
                Continue as {account.label}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Card>
          </Link>
        ))}
      </div>

      <p className="mt-6 text-center text-caption text-muted-foreground">
        Access is checked by the server on every request. An account can only use the screens its role allows.
      </p>
    </div>
  );
}
