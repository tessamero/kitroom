import type { NextFunction, Request, Response } from 'express';
import { log } from '../utils/logger';

export function requestLog(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  log.debug(`--> ${req.method} ${req.originalUrl}`, { ip: req.ip, body: req.body });
  res.on('finish', () => {
    log.info(`<-- ${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
  });
  next();
}
