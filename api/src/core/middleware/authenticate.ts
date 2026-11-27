import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../auth/tokens';
import type { AuthenticatedUser } from '../auth/types';
import { AppError } from '../errors';
import { UserModel } from '../../modules/users/model';

/**
 * Verifies the bearer access token and loads the user from the database.
 * The role always comes from the database, never from token claims, so a role
 * change takes effect on the very next request.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.header('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (!token || scheme?.toLowerCase() !== 'bearer') {
      throw AppError.unauthenticated('Send a bearer access token in the Authorization header.');
    }

    const payload = verifyAccessToken(token);
    const user = await UserModel.findById(payload.sub).select('email name role tokenBalance').lean();
    if (!user) {
      throw AppError.unauthenticated('The account for this session no longer exists.');
    }

    const authenticated: AuthenticatedUser = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role as AuthenticatedUser['role'],
      tokenBalance: user.tokenBalance ?? 0,
    };
    req.user = authenticated;
    next();
  } catch (error) {
    next(error);
  }
}
