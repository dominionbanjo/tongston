import { Link } from 'react-router-dom';
import { EmptyData } from '@/components/shared/data-display/EmptyData';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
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
