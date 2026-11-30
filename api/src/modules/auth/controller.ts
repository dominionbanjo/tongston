import type { Request, Response } from 'express';
import { sendData } from '../../core/http/respond';
import * as authService from './service';
import type { FirebaseInput, LoginInput, RefreshInput, RegisterInput } from './schemas';

export async function register(req: Request, res: Response): Promise<void> {
  const result = await authService.register(req.body as RegisterInput);
  sendData(req, res, result, 201);
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body as LoginInput);
  sendData(req, res, result);
}

export async function firebase(req: Request, res: Response): Promise<void> {
  const result = await authService.firebaseLogin((req.body as FirebaseInput).idToken);
  sendData(req, res, result);
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const result = await authService.refresh(req.body as RefreshInput);
  sendData(req, res, result);
}

export async function me(req: Request, res: Response): Promise<void> {
  const user = await authService.me(req.user!.id);
  sendData(req, res, user);
}
