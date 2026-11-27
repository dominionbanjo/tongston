import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { contentApi } from '../lib/contentApi';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/shared/form/FormField';

const EMPTY = { title: '', body: '', tags: '' };

export function ContentFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const client = useQueryClient();
  const [form, setForm] = useState(EMPTY);

  const create = useMutation({
    mutationFn: () =>
      contentApi.create({
        title: form.title.trim(),
        body: form.body.trim(),
        tags: form.tags
          .split(',')
          .map((item) => item.trim().toLowerCase())
          .filter(Boolean),
      }),
    onSuccess: async () => {
      toast.success('Content created');
      setForm(EMPTY);
      onOpenChange(false);
      await client.invalidateQueries({ queryKey: ['content'] });
    },
    onError: (error) => toast.error((error as Error).message),
  });

  const tags = form.tags
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New content</DialogTitle>
          <DialogDescription>Write once, then reuse the summary across screens.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-4 py-4">
          <FormField label="Title" hint="3 to 160 characters." htmlFor="content-title">
            <Input
              id="content-title"
              value={form.title}
              onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              placeholder="T-World module overview"
            />
          </FormField>
          <FormField label="Body" hint="Long enough for a real summary." htmlFor="content-body">
            <Textarea
              id="content-body"
              rows={8}
              value={form.body}
              onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
              placeholder="What should the summariser read?"
            />
          </FormField>
          <FormField label="Tags" hint="Comma separated. Lowercased, at most 12." htmlFor="content-tags">
            <Input
              id="content-tags"
              value={form.tags}
              onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
              placeholder="modules, product"
            />
          </FormField>
          {tags.length ? (
            <div className="flex flex-wrap gap-1">
              {tags.map((tag) => (
                <Badge key={tag} variant="secondary">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            loading={create.isPending}
            disabled={form.title.trim().length < 3 || form.body.trim().length < 20}
            onClick={() => create.mutate()}
          >
            Create content
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
