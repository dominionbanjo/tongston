import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthProvider';
import { usePageMeta } from '@/lib/use-page-meta';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Pagination } from '@/components/shared/navigation/Pagination';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { ErrorState } from '@/components/shared/data-display/EmptyData';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ContentTable } from '../components/ContentTable';
import { ContentFormDialog } from '../components/ContentFormDialog';
import { contentApi } from '../lib/contentApi';

const TAGS = ['modules', 'product', 'engineering', 'research'];

export function ContentListPage() {
  const { isAdmin } = useAuth();
  usePageMeta({
    title: 'Content',
    description: 'Search, filter and create content, then open an item to run an AI summary and inspect its run history.',
  });
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('all');
  const [creating, setCreating] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const content = useQuery({
    queryKey: ['content', { page, q: deferredQuery, tag }],
    queryFn: () =>
      contentApi.list({
        page,
        limit: 10,
        q: deferredQuery || undefined,
        tag: tag === 'all' ? undefined : tag,
      }),
    placeholderData: (previous) => previous,
  });

  const meta = content.data?.meta;
  const items = content.data?.items ?? [];
  const filtered = Boolean(query || tag !== 'all');

  return (
    <>
      <PageHeader
        title="Content"
        description="Write once, then reuse the summary across onboarding, release notes and support answers."
        actions={
          isAdmin ? (
            <Button onClick={() => setCreating(true)}>
              <Plus /> New content
            </Button>
          ) : null
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search content"
              placeholder="Search title and body…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Select
            value={tag}
            onValueChange={(value) => {
              setTag(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter by tag" className="w-full sm:w-[170px]">
              <SelectValue placeholder="All tags" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tags</SelectItem>
              {TAGS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="shrink-0 text-caption text-muted-foreground">
            {meta ? `${meta.total ?? 0} items · text index` : 'Loading…'}
          </span>
        </div>

        {content.isError ? (
          <ErrorState
            title="Content could not load"
            description="The list request failed. Retry, or check that the API is running."
            onRetry={() => void content.refetch()}
          />
        ) : (
          <ContentTable items={items} loading={content.isPending} />
        )}

        {!content.isPending && items.length === 0 ? (
          <EmptyData
            title="No content matches"
            description={filtered ? 'Clear the search or tag filter to see the seeded items.' : 'Create the first content item to start a summary.'}
            action={
              filtered ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery('');
                    setTag('all');
                  }}
                >
                  Clear filters
                </Button>
              ) : isAdmin ? (
                <Button onClick={() => setCreating(true)}>
                  <Plus /> New content
                </Button>
              ) : undefined
            }
          />
        ) : null}

        {meta ? (
          <Pagination page={meta.page ?? 1} totalPages={meta.totalPages ?? 1} total={meta.total ?? 0} onPage={setPage} />
        ) : null}
      </Card>

      <p className="mt-3 text-caption text-muted-foreground">
        Search uses the Mongo text index (title weighted 5×). Tag filtering is an exact match. Soft deleted rows
        never appear.
      </p>

      <ContentFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
