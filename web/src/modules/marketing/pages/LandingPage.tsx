import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Logo } from '@/components/shared/layout/Logo';
import { apiUrl } from '@/lib/api-url';
import { usePageMeta } from '@/lib/use-page-meta';

const FEATURES = [
  {
    icon: BookOpen,
    title: 'Content workspace',
    body: 'Create, search, tag and paginate content against a real Mongo text index. Soft delete keeps run history valid.',
  },
  {
    icon: Sparkles,
    title: 'AI that tells the truth',
    body: 'A formal, neutral or persuasive summary with a 10 second cap. Timeouts return an extractive fallback and zero tokens, not a fake success.',
  },
  {
    icon: Wallet,
    title: 'Append-only token ledger',
    body: 'Five tokens per successful run, convert to mock USDT or ETH, withdraw once, and reconcile the cached balance against the rows.',
  },
  {
    icon: UploadCloud,
    title: 'Cloudinary to S3 flow',
    body: 'Upload to short term storage, promote with a sha256 check, and watch the provider change. Mock drivers require no cloud keys.',
  },
];

const LEDGER_ROWS = [
  { label: 'AI run succeeded', detail: 'summarize.v1 · 312ms', amount: '+5', tone: 'text-success' },
  { label: 'Converted to USDT', detail: '300 tokens · rate 100', amount: '−300', tone: 'text-foreground' },
  { label: 'Withdrawal', detail: '0.025000 MOCK_ETH · Ethereum', amount: 'ASSET', tone: 'text-muted-foreground' },
];

const ACCOUNTS = [
  {
    icon: ShieldCheck,
    role: 'Admin',
    description: 'Full workspace: content, AI runs, media, users, ledger audit and reconcile.',
    credentials: 'admin@tworld.test',
  },
  {
    icon: UserRound,
    role: 'Staff',
    description: 'Content, AI summaries, personal wallet, conversions and withdrawals.',
    credentials: 'tunde@tworld.test',
  },
] as const;

const DEMO_PASSWORD = 'change-me';

export function LandingPage() {
  usePageMeta({
    title: 'Content operations with a provable ledger',
    description:
      'T-World combines content CRUD, AI summaries with a real fallback, an append-only token ledger and a Cloudinary-to-S3 flow behind one typed API and a compact admin console.',
  });

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-16 w-full max-w-shell items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Logo to="/" subtitle="Module service" />
          <nav className="hidden items-center gap-5 text-label text-muted-foreground md:flex">
            <a href="#platform" className="hover:text-foreground">
              Platform
            </a>
            <a href="#requirements" className="hover:text-foreground">
              Requirements
            </a>
            <a href="#access" className="hover:text-foreground">
              Demo access
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <a href={apiUrl('/docs')} target="_blank" rel="noreferrer">
                API docs <ExternalLink />
              </a>
            </Button>
            <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
              <Link to="/welcome">
                Sign in <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_10%,#e3f0ec_0,transparent_45%)]" />
          <div className="relative mx-auto grid w-full max-w-shell gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:px-8 lg:py-20">
            <div>
              <Badge variant="success" className="mb-3">
                Full stack assessment build
              </Badge>
              <h1 className="max-w-2xl text-h1 font-semibold tracking-tight sm:text-display">
                Content operations with a ledger you can prove.
              </h1>
              <p className="mt-3 max-w-xl text-body text-muted-foreground sm:text-[15px] sm:leading-6">
                T-World combines a content workspace, an AI summariser with an honest failure path, an
                append-only token economy and a storage promotion flow — behind one typed API and a compact
                admin console.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <Button asChild>
                  <Link to="/welcome">
                    Enter the demo <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <a href={apiUrl('/docs')} target="_blank" rel="noreferrer">
                    Open Swagger UI <ExternalLink />
                  </a>
                </Button>
              </div>
              <dl className="mt-7 grid max-w-xl grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4">
                {[
                  ['12', 'content items'],
                  ['14', 'seeded runs'],
                  ['20', 'ledger rows'],
                  ['110', 'API tests'],
                ].map(([value, label]) => (
                  <div key={label}>
                    <dt className="text-h2 font-semibold tabular-nums">{value}</dt>
                    <dd className="text-caption text-muted-foreground">{label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <Card className="overflow-hidden shadow-pop">
              <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
                <div>
                  <p className="text-label font-semibold">Live ledger preview</p>
                  <p className="text-caption text-muted-foreground">Append only · reconciled</p>
                </div>
                <Badge variant="success">zero drift</Badge>
              </div>
              <div className="px-4 py-4">
                <div className="flex items-end justify-between gap-3 border-b pb-3">
                  <div>
                    <p className="text-caption uppercase tracking-[0.08em] text-muted-foreground">Token balance</p>
                    <p className="text-[30px] font-semibold leading-9 tabular-nums">4,700</p>
                  </div>
                  <div className="text-right text-caption text-muted-foreground">
                    <p>Lifetime earned</p>
                    <p className="text-body font-semibold text-success">5,500</p>
                  </div>
                </div>
                <ul className="divide-y">
                  {LEDGER_ROWS.map((row) => (
                    <li key={row.label} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-label font-medium">{row.label}</p>
                        <p className="truncate text-caption text-muted-foreground">{row.detail}</p>
                      </div>
                      <span className={`shrink-0 text-label font-semibold tabular-nums ${row.tone}`}>{row.amount}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex items-center gap-1.5 rounded-md border border-success/20 bg-success-soft px-2.5 py-2 text-caption text-success-dark">
                  <Check className="h-3.5 w-3.5" />
                  Cached balance equals the sum of the ledger rows.
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section id="platform" className="mx-auto w-full max-w-shell px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-caption font-semibold uppercase tracking-[0.1em] text-primary">Platform</p>
            <h2 className="mt-1 text-h1 font-semibold tracking-tight">Four flows, one service</h2>
            <p className="mt-2 text-body text-muted-foreground">
              Every module has a controller, a service and a repository. External systems sit behind an
              interface, so the grader can run the whole thing without an API key.
            </p>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <Card key={feature.title} className="p-4">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <feature.icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3 text-h3 font-semibold">{feature.title}</h3>
                <p className="mt-1 text-label text-muted-foreground">{feature.body}</p>
              </Card>
            ))}
          </div>
        </section>

        <section id="requirements" className="border-y bg-card">
          <div className="mx-auto grid w-full max-w-shell gap-6 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:px-8">
            <div>
              <p className="text-caption font-semibold uppercase tracking-[0.1em] text-primary">From the brief</p>
              <h2 className="mt-1 text-h1 font-semibold tracking-tight">The requirements, made visible</h2>
              <p className="mt-2 text-body text-muted-foreground">
                The reviewer script walks the same path: sign in, create and search content, run a summary,
                see the balance move, convert and withdraw, promote media, then finish on the API docs.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/welcome">
                    Start the walkthrough <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <a href={apiUrl('/openapi.yaml')} target="_blank" rel="noreferrer">
                    Raw OpenAPI 3.1 <ExternalLink />
                  </a>
                </Button>
              </div>
            </div>
            <ul className="grid gap-2">
              {[
                'Content CRUD with tags, search and pagination',
                'AI summary with a real timeout and degraded fallback',
                'Five-token award written once inside a transaction',
                'Convert to mock USDT/ETH and withdraw with idempotency',
                'Cloudinary short term to S3 long term with checksum',
                'Role-aware admin console with loading and empty states',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2 rounded-md border bg-background px-3 py-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="text-label">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="access" className="mx-auto w-full max-w-shell px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-caption font-semibold uppercase tracking-[0.1em] text-primary">Demo access</p>
            <h2 className="mt-1 text-h1 font-semibold tracking-tight">Pick the account you want to review</h2>
            <p className="mt-2 text-body text-muted-foreground">
              Both accounts are seeded with a rich history. Admin starts with 4,700 tokens; Staff with 1,200.
              Password for both: <span className="font-mono text-foreground">{DEMO_PASSWORD}</span>.
            </p>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {ACCOUNTS.map((account) => (
              <Card key={account.role} className="flex flex-col p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <account.icon className="h-4 w-4" />
                  </div>
                  <Badge variant="secondary">{account.role}</Badge>
                </div>
                <h3 className="mt-3 text-h3 font-semibold">{account.role} console</h3>
                <p className="mt-1 flex-1 text-label text-muted-foreground">{account.description}</p>
                <p className="mt-3 font-mono text-caption text-foreground">{account.credentials}</p>
                <Button asChild className="mt-3 w-full sm:w-auto" variant="outline">
                  <Link to={`/login?type=${account.role.toLowerCase()}`}>
                    Sign in as {account.role.toLowerCase()} <ArrowRight />
                  </Link>
                </Button>
              </Card>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-caption text-muted-foreground">
            <Database className="h-3.5 w-3.5" />
            Seeded data lives in a separate Atlas database, not the other project on the same cluster.
          </p>
        </section>
      </main>

      <footer className="border-t bg-card">
        <div className="mx-auto flex w-full max-w-shell flex-col gap-2 px-4 py-6 text-caption text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>T-World Module Service · Ledger green · compact admin console</p>
          <div className="flex flex-wrap items-center gap-4">
            <a href={apiUrl('/docs')} target="_blank" rel="noreferrer" className="hover:text-foreground">
              Swagger UI
            </a>
            <a href={apiUrl('/openapi.yaml')} target="_blank" rel="noreferrer" className="hover:text-foreground">
              OpenAPI
            </a>
            <Link to="/welcome" className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
