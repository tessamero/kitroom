import type { NextFunction, Request, Response } from 'express';
import { canManageOrg } from '../services/permissions';
import { findUserById, toAuthUser } from '../services/users';
import { readToken } from '../utils/tokens';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : String(req.query.access_token || '');
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const claims = readToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Session is invalid or has expired' });
    return;
  }
  const user = findUserById(Number(claims.sub));
  if (!user || user.status !== 'active') {
    res.status(401).json({ error: 'Account is not available' });
    return;
  }
  req.user = toAuthUser(user);
  req.tokenId = claims.jti;
  next();
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action' });
      return;
    }
    next();
  };
}

export function requireManager(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || !canManageOrg(req.user)) {
    res.status(403).json({ error: 'You do not have permission to perform this action' });
    return;
  }
  next();
}
