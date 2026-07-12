import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export function authenticateInternalAgent(req: Request, _res: Response, next: NextFunction) {
  const configuredKey = env.AGENT_SERVICE_API_KEY ?? env.AI_SERVICE_API_KEY;
  const providedKey = req.header('x-agent-service-key');

  if (!configuredKey) {
    throw new AppError(503, 'INTERNAL_ERROR', 'AGENT_SERVICE_API_KEY or AI_SERVICE_API_KEY is not configured');
  }

  if (!providedKey || providedKey !== configuredKey) {
    throw new AppError(401, 'AUTHENTICATION_ERROR', 'Invalid internal agent service key');
  }

  next();
}
