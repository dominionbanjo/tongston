import { Link } from 'react-router-dom';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { Button } from '@/components/ui/button';
import { usePageMeta } from '@/lib/use-page-meta';

export function NotFoundPage() {
  usePageMeta({
    title: 'Page not found',
    description: 'That route does not exist. Return to content or the account chooser.',
    noIndex: true,
  });

  return (
    <EmptyData
      title="Page not found"
      description="That route does not exist. The content list is a safe place to start."
      action={
        <Button asChild>
          <Link to="/content">Back to content</Link>
        </Button>
      }
    />
  );
}
