import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { contentApi } from '../lib/contentApi';
import { aiApi } from '@/modules/ai/lib/aiApi';
import { mediaApi } from '@/modules/media/lib/mediaApi';
import { useAuth } from '@/modules/auth/AuthProvider';
import { queryKeys } from '@/lib/query-client';
import { formatRelative } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { RunTable } from '@/modules/ai/components/RunTable';
import { AiPanel } from '@/modules/ai/components/AiPanel';
import { MediaTable } from '@/modules/media/components/MediaTable';
import { ConfirmDialog } from '@/components/shared/modals/ConfirmDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState, EmptyData } from '@/components/shared/data-display/EmptyData';
import { ApiError } from '@/lib/api-client';

export function ContentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { isAdmin } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const content = useQuery({
    queryKey: queryKeys.contentDetail(id),
    queryFn: () => contentApi.get(id),
    enabled: Boolean(id),
  });

  usePageMeta({
    title: content.data?.title ?? 'Content detail',
    description:
      'Read the content body, run an AI summary with tone and length controls, and inspect every run against the item.',
  });
  const runs = useQuery({
    queryKey: queryKeys.runs({ contentId: id }),
    queryFn: () => aiApi.runs({ contentId: id, limit: 20 }),
    enabled: Boolean(id),
  });
  const media = useQuery({
    queryKey: queryKeys.media({ contentId: id }),
    queryFn: () => mediaApi.list({ contentId: id, limit: 20 }),
    enabled: Boolean(id),
  });

  const remove = useMutation({
    mutationFn: () => contentApi.remove(id),
    onSuccess: async () => {
      toast.success('Content soft deleted');
      await client.invalidateQueries({ queryKey: ['content'] });
      navigate('/content', { replace: true });
    },
    onError: (error) => toast.error((error as Error).message),
  });

  if (content.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Card>
          <CardContent className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (content.isError || !content.data) {
    return (
      <ErrorState
        title="Content could not load"
        description={content.error instanceof ApiError ? content.error.message : 'The item may have been deleted.'}
        onRetry={() => void content.refetch()}
      />
    );
  }

  const item = content.data;
  const paragraphs = item.body.split(/\n{2,}/).filter(Boolean);

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: 'Content', to: '/content' }, { label: item.title }]}
        title={item.title}
        actions={
          isAdmin ? (
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant="success">Published</Badge>
        {item.tags.map((tag) => (
          <Badge key={tag} variant="outline">
            #{tag}
          </Badge>
        ))}
        <span className="text-caption text-muted-foreground">
          Created by {item.createdBy?.name ?? 'unknown'} · {formatRelative(item.createdAt)}
        </span>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="runs">AI runs{runs.data?.meta.total !== undefined ? ` (${runs.data.meta.total})` : ''}</TabsTrigger>
          <TabsTrigger value="media">Media{media.data?.meta.total !== undefined ? ` (${media.data.meta.total})` : ''}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 pt-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <Card>
              <CardContent className="space-y-3">
                <h2 className="text-label font-semibold uppercase tracking-[0.06em] text-muted-foreground">Body</h2>
                <div className="space-y-3 text-[13.5px] leading-6 text-foreground/90">
                  {paragraphs.map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
                </div>
                <dl className="grid grid-cols-1 gap-3 border-t pt-3 text-label sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Content id</dt>
                    <dd className="hash mt-0.5 truncate">{item.id}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Author</dt>
                    <dd className="truncate">{item.createdBy?.email ?? '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Updated</dt>
                    <dd>{formatRelative(item.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Tags</dt>
                    <dd>{item.tags.join(', ') || '—'}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <AiPanel contentId={item.id} latestRun={item.latestRun} />
          </div>
        </TabsContent>

        <TabsContent value="runs">
          <Card className="mt-4 overflow-hidden">
            {runs.isError ? (
              <ErrorState description="The run history request failed." onRetry={() => void runs.refetch()} />
            ) : (
              <RunTable runs={runs.data?.items ?? []} loading={runs.isPending} />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="media">
          <Card className="mt-4 overflow-hidden">
            {media.isError ? (
              <ErrorState description="The media request failed." onRetry={() => void media.refetch()} />
            ) : media.isPending ? (
              <MediaTable assets={[]} loading />
            ) : (media.data?.items.length ?? 0) === 0 ? (
              <EmptyData
                title="No media attached"
                description="Upload a PNG, PDF or text file from the Media screen and link it to this content item."
              />
            ) : (
              <MediaTable assets={media.data?.items ?? []} />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this content?"
        description="The item is soft deleted: it disappears from lists but run history keeps a valid reference. This cannot be undone from the UI."
        confirmLabel="Delete content"
        destructive
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
