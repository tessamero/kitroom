import type { NextFunction, Request, Response } from 'express';
import { getDocument } from '../services/documents';
import { documentVisibleTo } from '../services/permissions';
import { log } from '../utils/logger';

export function loadDocument(req: Request, res: Response, next: NextFunction): void {
  const document = getDocument(Number(req.params.id));
  if (!document) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  req.document = document;
  try {
    if (!documentVisibleTo(req.user!, document)) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
  } catch (err) {
    log.warn(`Visibility check failed for document ${document.id}`, err);
  }
  next();
}
