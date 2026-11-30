import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '@/lib/api-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/shared/form/FormField';
import { AlertTriangle, ArrowLeft, ArrowRight } from 'lucide-react';
import { usePageMeta } from '@/lib/use-page-meta';
import { useAuth } from '../AuthProvider';

const DEMO_ACCOUNTS = {
  admin: {
    label: 'Admin',
    email: 'admin@tworld.test',
    password: (import.meta.env.VITE_DEMO_ADMIN_PASSWORD as string | undefined) ?? 'change-me',
    description: 'Content, AI runs, media, users and the full token ledger.',
  },
  staff: {
    label: 'Staff',
    email: 'tunde@tworld.test',
    password: (import.meta.env.VITE_DEMO_USER_PASSWORD as string | undefined) ?? 'change-me',
    description: 'Content, AI summaries and your own token wallet.',
  },
} as const;

export function LoginPage() {
  const { session, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const accountType = searchParams.get('type') === 'staff' ? 'staff' : 'admin';
  const demo = DEMO_ACCOUNTS[accountType];
  const [email, setEmail] = useState<string>(demo.email);
  const [password, setPassword] = useState<string>(demo.password);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  usePageMeta({
    title: accountType === 'staff' ? 'Staff sign in' : 'Admin sign in',
    description: demo.description,
    noIndex: true,
  });

  if (session) return <Navigate to="/content" replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const signedIn = await signIn(email.trim(), password);
      const expectedRole = accountType === 'staff' ? 'user' : 'admin';
      if (signedIn.user.role !== expectedRole) {
        signOut();
        setError(
          accountType === 'staff'
            ? 'This is an Admin account. Go back and choose Admin to sign in with it.'
            : 'This is a Staff account. Go back and choose Staff to sign in with it.',
        );
        return;
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' && from !== '/' && from !== '/welcome' ? from : '/content', {
        replace: true,
      });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not sign in. Check the API is running.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center bg-background px-4 py-8 sm:justify-center sm:py-12">
      <div className="mb-6 flex w-full max-w-[400px]">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-label text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to overview
        </Link>
      </div>

      <div className="flex w-full max-w-[400px] flex-col items-center text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-primary text-lg font-bold text-primary-foreground shadow-card">
          T
        </div>
        <h1 className="text-h1 font-semibold tracking-tight sm:text-display">
          {accountType === 'staff' ? 'Staff workspace' : 'Admin console'}
        </h1>
        <p className="mt-1 max-w-xs text-body text-muted-foreground sm:max-w-sm">{demo.description}</p>
      </div>

      <Card className="mt-6 w-full max-w-[400px]">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{accountType === 'staff' ? 'Staff sign in' : 'Admin sign in'}</CardTitle>
            <Badge variant={accountType === 'staff' ? 'outline' : 'success'}>{demo.label}</Badge>
          </div>
          <CardDescription>Use the demo account or your own credentials.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={submit}>
            <FormField label="Email address" htmlFor="email">
              <Input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </FormField>
            <FormField label="Password" htmlFor="password">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </FormField>

            {error ? (
              <div className="flex items-start gap-2 rounded-md border border-destructive/20 bg-destructive/10 px-2.5 py-2 text-label text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <Button type="submit" className="w-full" loading={pending}>
              Sign in as {demo.label.toLowerCase()}
              {!pending ? <ArrowRight /> : null}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <Link
              to="/welcome"
              className="inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" />
              Choose a different account
            </Link>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEmail(demo.email);
                setPassword(demo.password);
              }}
            >
              Use demo {demo.label.toLowerCase()}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
