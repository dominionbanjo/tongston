import { Toaster as Sonner, type ToasterProps } from 'sonner';

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-right"
      gap={8}
      toastOptions={{
        classNames: {
          toast: 'rounded-md border border-border bg-card text-foreground shadow-pop',
          title: 'text-body font-semibold',
          description: 'text-label text-muted-foreground',
          actionButton: 'bg-primary text-primary-foreground',
          cancelButton: 'bg-muted text-muted-foreground',
          error: 'border-destructive/30 text-destructive',
          success: 'border-success/30',
        },
      }}
      {...props}
    />
  );
}
