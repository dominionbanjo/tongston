import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '@/lib/api-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/shared/form/FormField';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { useAuth } from '../AuthProvider';

const DEMO_ADMIN = {
  email: 'admin@tworld.test',
  password: (import.meta.env.VITE_DEMO_ADMIN_PASSWORD as string | undefined) ?? 'change-me',
};
const DEMO_USER = {
  email: 'tunde@tworld.test',
  password: (import.meta.env.VITE_DEMO_USER_PASSWORD as string | undefined) ?? 'change-me',
};

export function LoginPage() {
  const { session, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(DEMO_ADMIN.email);
  const [password, setPassword] = useState(DEMO_ADMIN.password);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (session) return <Navigate to="/content" replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await signIn(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : '/content', { replace: true });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not sign in. Check the API is running.');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center bg-background px-4 py-8 sm:justify-center sm:py-12">
      <div className="flex w-full max-w-[400px] flex-col items-center text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md bg-primary text-lg font-bold text-primary-foreground shadow-card">
          T
        </div>
        <h1 className="text-h1 font-semibold tracking-tight sm:text-display">T-World Admin</h1>
        <p className="mt-1 max-w-xs text-body text-muted-foreground sm:max-w-sm">
          Content operations, AI runs and the token wallet in one place.
        </p>
      </div>

      <Card className="mt-6 w-full max-w-[400px]">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Use a seeded demo account or your own.</CardDescription>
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
              Sign in
              {!pending ? <ArrowRight /> : null}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
            <span className="text-caption text-muted-foreground">Demo</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEmail(DEMO_ADMIN.email);
                setPassword(DEMO_ADMIN.password);
              }}
            >
              Fill admin
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEmail(DEMO_USER.email);
                setPassword(DEMO_USER.password);
              }}
            >
              Fill user
            </Button>
          </div>
        </CardContent>
      </Card>

      <p className="mt-5 max-w-md text-center text-caption text-muted-foreground">
        Admin sees users and media. A normal user sees content and their own wallet. The server enforces both
        roles; the UI only hides what a user cannot use.
      </p>
    </div>
  );
}
