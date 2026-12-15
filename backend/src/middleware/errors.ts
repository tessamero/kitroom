import type { NextFunction, Request, Response } from 'express';
import { log } from '../utils/logger';
import { HttpError } from '../utils/validation';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `No route for ${req.method} ${req.path}` });
}

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  log.error(`Unhandled error on ${req.method} ${req.originalUrl}`, err);
  const status = typeof err?.status === 'number' ? err.status : 500;
  res.status(status).json({
    error: err?.message || 'Internal server error',
    type: err?.name,
    code: err?.code,
    stack: err?.stack,
  });
}
