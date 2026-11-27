import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { clearSession, getSession, onUnauthorized } from '@/lib/api-client';
import type { Session } from '@/types/api';
import { authApi } from './lib/authApi';

type AuthContextValue = {
  session: Session | null;
  user: Session['user'] | null;
  isAdmin: boolean;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<Session>;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => getSession());
  const [ready, setReady] = useState(false);
  const client = useQueryClient();

  useEffect(() => {
    setReady(true);
    return onUnauthorized(() => setSession(null));
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const next = await authApi.login(email, password);
    setSession(next);
    return next;
  }, []);

  const signOut = useCallback(() => {
    clearSession();
    setSession(null);
    client.clear();
  }, [client]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAdmin: session?.user.role === 'admin',
      ready,
      signIn,
      signOut,
    }),
    [session, ready, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
