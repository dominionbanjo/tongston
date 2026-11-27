import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { UserRow } from '@/types/api';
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
import { FormField } from '@/components/shared/form/FormField';
import { adminApi } from '../lib/adminApi';

function newIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `grant-${Date.now()}`;
}

export function GrantTokensDialog({
  user,
  onClose,
}: {
  user: UserRow | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [amount, setAmount] = useState('50');
  const [note, setNote] = useState('Demo grant');
  const [idempotencyKey] = useState(newIdempotencyKey);
  const parsed = Number(amount);
  const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 1_000_000;

  const grant = useMutation({
    mutationFn: () => adminApi.grant(user!.id, parsed, note || undefined, idempotencyKey),
    onSuccess: async (data) => {
      toast.success(`Granted ${parsed} tokens; balance is now ${data.balance}`);
      await client.invalidateQueries({ queryKey: ['users'] });
      await client.invalidateQueries({ queryKey: ['admin-ledger'] });
      onClose();
    },
    onError: (error) => toast.error((error as Error).message),
  });

  return (
    <Dialog open={Boolean(user)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Grant tokens</DialogTitle>
          <DialogDescription>
            Manual grants are labelled MANUAL in the ledger and are for demos and tests.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 px-4 py-4">
          <div className="rounded-md border bg-muted/30 px-3 py-2 text-label">
            <p className="font-medium">{user?.name}</p>
            <p className="text-muted-foreground">
              {user?.email} · balance {user?.tokenBalance}
            </p>
          </div>
          <FormField label="Amount" htmlFor="grant-amount" hint="Whole tokens, at most 1,000,000." error={valid ? undefined : 'Enter a whole number of at least 1.'}>
            <Input
              id="grant-amount"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value.replace(/[^0-9]/g, ''))}
            />
          </FormField>
          <FormField label="Note" htmlFor="grant-note" hint="Shown in the ledger metadata.">
            <Input id="grant-note" value={note} onChange={(event) => setNote(event.target.value)} />
          </FormField>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={grant.isPending} disabled={!valid} onClick={() => grant.mutate()}>
            Grant tokens
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
