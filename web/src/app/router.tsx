import { lazy } from 'react';
import { createBrowserRouter, redirect } from 'react-router-dom';
import { AppShell } from '@/components/shared/layout/AppShell';
import { RequireAdmin, RequireAuth } from '@/components/shared/navigation/Guards';
import { AccountTypePage } from '@/modules/auth/pages/AccountTypePage';
import { LoginPage } from '@/modules/auth/pages/LoginPage';
import { LandingPage } from '@/modules/marketing/pages/LandingPage';
import { apiUrl } from '@/lib/api-url';
import { NotFoundPage } from './NotFoundPage';

// Pages are route-split so the first paint does not download the wallet, the
// media screen and every table before the user has clicked anything.
const ContentListPage = lazy(() =>
  import('@/modules/content/pages/ContentListPage').then((module) => ({ default: module.ContentListPage })),
);
const ContentDetailPage = lazy(() =>
  import('@/modules/content/pages/ContentDetailPage').then((module) => ({ default: module.ContentDetailPage })),
);
const RunsPage = lazy(() =>
  import('@/modules/ai/pages/RunsPage').then((module) => ({ default: module.RunsPage })),
);
const WalletPage = lazy(() =>
  import('@/modules/tokens/pages/WalletPage').then((module) => ({ default: module.WalletPage })),
);
const ConvertPage = lazy(() =>
  import('@/modules/tokens/pages/ConvertPage').then((module) => ({ default: module.ConvertPage })),
);
const WithdrawPage = lazy(() =>
  import('@/modules/tokens/pages/WithdrawPage').then((module) => ({ default: module.WithdrawPage })),
);
const MediaPage = lazy(() =>
  import('@/modules/media/pages/MediaPage').then((module) => ({ default: module.MediaPage })),
);
const UsersPage = lazy(() =>
  import('@/modules/admin/pages/UsersPage').then((module) => ({ default: module.UsersPage })),
);

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  // Behind nginx or the Vite proxy /docs is served by the API before the SPA
  // loads. A static host like Vercel has no such proxy, so this route hands the
  // request to the API host instead of treating it as a protected app screen.
  {
    path: '/docs',
    loader: () => {
      const target = apiUrl('/docs');
      return target === '/docs' ? null : redirect(target);
    },
    element: <NotFoundPage />,
  },
  { path: '/welcome', element: <AccountTypePage /> },
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { path: 'content', element: <ContentListPage /> },
      { path: 'content/:id', element: <ContentDetailPage /> },
      { path: 'runs', element: <RunsPage /> },
      { path: 'wallet', element: <WalletPage /> },
      { path: 'wallet/convert', element: <ConvertPage /> },
      { path: 'wallet/withdraw', element: <WithdrawPage /> },
      { path: 'media', element: <RequireAdmin><MediaPage /></RequireAdmin> },
      {
        path: 'users',
        element: (
          <RequireAdmin>
            <UsersPage />
          </RequireAdmin>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
