import type { AuthenticatedUser } from '../auth/types';
import { AppError } from '../errors';

/**
 * Ownership rule for user scoped resources: an admin may act on anything, a
 * normal user only on their own records. Checked in the service as well as the
 * route, so a future route cannot forget it by accident.
 */
export function assertOwnerOrAdmin(
  user: AuthenticatedUser | undefined,
  ownerId: unknown,
  message = 'You can only access resources you own.',
): void {
  if (!user) {
    throw AppError.unauthenticated();
  }
  if (user.role === 'admin') {
    return;
  }
  if (String(ownerId) !== user.id) {
    throw AppError.forbidden(message);
  }
}
