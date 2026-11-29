import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UploadCloud } from 'lucide-react';
import { PageHeader } from '@/components/shared/navigation/PageHeader';
import { Pagination } from '@/components/shared/navigation/Pagination';
import { ErrorState } from '@/components/shared/data-display/EmptyData';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormField } from '@/components/shared/form/FormField';
import { cn } from '@/lib/utils';
import { formatBytes } from '@/lib/format';
import { usePageMeta } from '@/lib/use-page-meta';
import { useAuth } from '@/modules/auth/AuthProvider';
import { contentApi } from '@/modules/content/lib/contentApi';
import { MediaTable } from '../components/MediaTable';
import { mediaApi } from '../lib/mediaApi';

const STATUSES = ['SHORT_TERM', 'PROMOTING', 'LONG_TERM', 'FAILED'];

export function MediaPage() {
  usePageMeta({
    title: 'Media',
    description: 'Upload short term assets, then promote them to long term storage with a checksum verification.',
  });
  const { isAdmin } = useAuth();
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [contentId, setContentId] = useState('none');
  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const media = useQuery({
    queryKey: ['media', { page, status }],
    queryFn: () => mediaApi.list({ page, limit: 12, status: status === 'all' ? undefined : status }),
    placeholderData: (previous) => previous,
  });

  const contents = useQuery({
    queryKey: ['content', { picker: true }],
    queryFn: () => contentApi.list({ page: 1, limit: 100 }),
  });

  const contentOptions = useMemo(
    () => (contents.data?.items ?? []).map((item) => ({ id: item.id, title: item.title })),
    [contents.data?.items],
  );

  const upload = useMutation({
    mutationFn: (file: File) => mediaApi.upload(file, contentId === 'none' ? undefined : contentId),
    onSuccess: async (asset) => {
      toast.success(`Uploaded ${asset.publicId.split('/').pop()}`);
      await client.invalidateQueries({ queryKey: ['media'] });
    },
    onError: (error) => toast.error((error as Error).message),
  });

  const promote = useMutation({
    mutationFn: (id: string) => mediaApi.promote(id),
    onMutate: (id) => setPromotingId(id),
    onSuccess: async (asset) => {
      toast.success(
        asset.status === 'LONG_TERM'
          ? `Promoted to ${asset.provider}`
          : 'Promotion accepted; the job will finish shortly.',
      );
      await client.invalidateQueries({ queryKey: ['media'] });
    },
    onError: (error) => toast.error((error as Error).message),
    onSettled: () => setPromotingId(null),
  });

  const onFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) upload.mutate(file);
  };

  const meta = media.data?.meta;

  return (
    <>
      <PageHeader
        title="Media"
        description="Uploads land in short term storage first. Promote copies the bytes through a sha256 check into long term storage."
      />

      <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Upload asset</CardTitle>
            <CardDescription>PNG, JPEG, WebP, GIF, PDF or plain text, at most 10 MB.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField label="Link to content (optional)" htmlFor="media-content">
              <Select value={contentId} onValueChange={setContentId}>
                <SelectTrigger id="media-content">
                  <SelectValue placeholder="No content link" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No content link</SelectItem>
                  {contentOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                onFiles(event.dataTransfer.files);
              }}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-8 text-center transition-colors',
                dragOver ? 'border-primary bg-accent/60' : 'border-border bg-muted/30 hover:bg-muted/50',
              )}
            >
              <UploadCloud className="mb-2 h-6 w-6 text-muted-foreground" />
              <p className="text-label font-medium">Drop a file or click to browse</p>
              <p className="mt-0.5 text-caption text-muted-foreground">
                {upload.isPending ? 'Uploading…' : 'One file per request'}
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/plain,text/markdown"
              onChange={(event) => {
                onFiles(event.target.files);
                event.target.value = '';
              }}
            />

            {upload.isPending ? <p className="text-caption text-muted-foreground">Hashing and writing the short term copy…</p> : null}
            <p className="text-caption text-muted-foreground">
              Mock drivers write real bytes to <span className="hash">.data/</span> and serve them from{' '}
              <span className="hash">/mock-media</span>, so upload and promote work with no cloud keys.
            </p>
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Select
                value={status}
                onValueChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Filter by status" className="w-[170px]">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {STATUSES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-caption text-muted-foreground">
                {meta ? `${meta.total ?? 0} assets` : 'Loading…'}
              </span>
            </div>
            <span className="text-caption text-muted-foreground">
              {media.data?.items.length
                ? `${formatBytes(media.data.items.reduce((sum, asset) => sum + asset.bytes, 0))} on this page`
                : null}
            </span>
          </div>

          {media.isError ? (
            <ErrorState
              title="Media could not load"
              description="The asset list request failed."
              onRetry={() => void media.refetch()}
            />
          ) : (
            <MediaTable
              assets={media.data?.items ?? []}
              loading={media.isPending}
              onPromote={isAdmin ? (asset) => promote.mutate(asset.id) : undefined}
              promotingId={promotingId}
            />
          )}

          {meta ? (
            <Pagination
              page={meta.page ?? 1}
              totalPages={meta.totalPages ?? 1}
              total={meta.total ?? 0}
              onPage={setPage}
              label="assets"
            />
          ) : null}
        </Card>
      </div>

      {!isAdmin ? (
        <p className="mt-3 text-caption text-muted-foreground">
          Upload is open to every signed-in user. Only an admin can promote an asset.
        </p>
      ) : null}
    </>
  );
}
